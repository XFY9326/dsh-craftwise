// Pair only explicitly selected, completed DSH sessions. Never export answer text.
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { readSession, summarize } from './measure.js'

const sides = ['baseline', 'candidate']
const nonempty = s => typeof s === 'string' && s.trim().length > 0
const count = n => Number.isSafeInteger(n) && n >= 0
const sum = values => {
  if (!values.length || !values.every(count)) return null
  const n = values.reduce((a, b) => a + b, 0)
  return count(n) ? n : null
}

export function plan(cases) {
  if (!Array.isArray(cases) || !cases.length) throw Error('Expected a nonempty case bank')
  const ids = new Set()
  const pairs = cases.map(({ id, prompt, criteria }, i) => {
    if (
      !nonempty(id) ||
      ids.has(id) ||
      !nonempty(prompt) ||
      !Array.isArray(criteria) ||
      !criteria.length ||
      !criteria.every(nonempty) ||
      new Set(criteria).size !== criteria.length
    ) {
      throw Error(`Invalid case ${i + 1}`)
    }
    ids.add(id)
    return {
      id,
      prompt,
      criteria,
      first: sides[i % 2],
      baseline: { file: '', score: '' },
      candidate: { file: '', score: '' }
    }
  })
  return { mode: '', baseline: '', candidate: '', pairs }
}

// First request only: later tool output and user text cannot establish activation.
export function exposure(events) {
  const header = events[0]
  if (header?.type !== 'session' || header.version !== 4 || header.isSeeded !== false) {
    throw Error('Expected an independent DSH v4 session')
  }
  const request = events.findIndex(e => e.type === 'request/header')
  const initial = request < 0 ? [] : events.slice(1, request)
  const systems = initial.filter(e => e.type === 'system/message' && e.data?.message?.source?.kind === 'system-prompt')
  const catalogs = initial.filter(e => e.type === 'user/message' && e.data?.source?.kind === 'skill-catalog')
  const message = systems.length === 1 ? systems[0].data.message : null
  const sections = message?.source.sections
  const catalog = catalogs.length === 1 ? catalogs[0].data.source : null
  let core = null,
    skills = null
  if (Array.isArray(sections) && sections.length && sections.every(s => nonempty(s?.name))) {
    const matches = sections.filter(s => s.name === 'craftwise:core')
    if (!matches.length) core = false
    else if (
      matches.length === 1 &&
      matches[0].state === 'active' &&
      count(matches[0].contentIndex) &&
      nonempty(message.content?.[matches[0].contentIndex]?.text)
    )
      core = true
  }
  if (catalog?.form === 'catalog' && Array.isArray(catalog.entries) && catalog.entries.every(s => nonempty(s?.name))) {
    const names = catalog.entries
      .map(s => s.name)
      .filter(name => name === 'using-craftwise' || /^craftwise-[a-z0-9-]+$/.test(name))
      .sort()
    // Duplicate names cannot establish which provider was visible.
    if (new Set(names).size === names.length) skills = names
  }
  return { core, skills }
}

function measure(events, seen) {
  const stats = summarize(events)
  const id = events[0].id
  if (!nonempty(id) || seen.has(id)) throw Error('Missing or reused session id')
  seen.add(id)
  const time = type => events.find(e => e.type === type).time
  const start = time('turn/start'),
    end = time('turn/end')
  const { calls, ...usage } = stats
  delete usage.label
  const successfulSkills = calls.filter(c => c.skill && c.failed === false).map(c => c.skill)
  return {
    ...usage,
    exposure: exposure(events),
    durationMs: count(start) && count(end) && end >= start ? end - start : null,
    tools: calls.length,
    skillCalls: calls.filter(c => c.tool === 'skill').length,
    successfulSkillLoads: successfulSkills.length,
    // A failed call and a later successful call are different routing signals.
    firstSkillStep: calls.find(c => c.skill && c.failed === false)?.step ?? null,
    failures: calls.filter(c => c.failed === true).length,
    unknownResults: calls.filter(c => c.failed === null).length,
    repeatedSkillLoads: successfulSkills.length - new Set(successfulSkills).size,
    skills: calls.filter(c => c.skill).map(({ skill, failed }) => ({ skill, failed }))
  }
}

function totals(rows) {
  const keys = [
    'total',
    'input',
    'cacheRead',
    'cacheWrite',
    'output',
    'reasoning',
    'firstPrompt',
    'durationMs',
    'steps',
    'tools',
    'skillCalls',
    'successfulSkillLoads',
    'failures',
    'unknownResults',
    'repeatedSkillLoads'
  ]
  return Object.fromEntries(keys.map(key => [key, sum(rows.map(r => r[key]))]))
}

export function compare(run, load = readSession) {
  const { mode, baseline, candidate, pairs } = run
  if (
    !['plugin', 'content', 'module'].includes(mode) ||
    !nonempty(baseline) ||
    !nonempty(candidate) ||
    baseline === candidate
  )
    throw Error('Set mode and distinct baseline/candidate labels')
  plan(pairs) // Revalidate the frozen bank, including duplicate pair ids.
  const seen = new Set()
  let route
  const rows = pairs.map(pair => {
    if (pair.exclude !== undefined && !nonempty(pair.exclude)) throw Error(`${pair.id}: expected exclusion reason`)
    const row = { id: pair.id, items: pair.criteria.length, excluded: nonempty(pair.exclude) }
    for (const side of sides) {
      const { file, score } = pair[side] ?? {}
      if (!nonempty(file)) throw Error(`${pair.id}/${side}: missing file`)
      if (!row.excluded && (!nonempty(score) || score.length !== row.items || /[^01]/.test(score))) {
        throw Error(`${pair.id}/${side}: expected one binary digit per criterion`)
      }
      let events
      try {
        events = load(file)
      } catch {
        throw Error(`${pair.id}/${side}: unreadable session or invalid data`)
      }
      let usage
      try {
        usage = measure(events, seen)
      } catch (error) {
        const reason = error instanceof TypeError ? 'invalid trace' : error.message
        throw Error(`${pair.id}/${side}: ${reason}`, { cause: error })
      }
      route ??= usage
      if (route.provider !== usage.provider || route.model !== usage.model)
        throw Error(`${pair.id}/${side}: model route mismatch`)
      row[side] = row.excluded
        ? { ...usage, score: null, points: null }
        : { ...usage, score, points: score.split('1').length - 1 }
    }
    const a = row.baseline.exposure,
      b = row.candidate.exposure
    if (mode === 'plugin' && (a.core !== false || a.skills?.length !== 0 || b.core !== true || b.skills === null)) {
      throw Error(`${pair.id}: expected verified plugin off/on snapshots`)
    }
    if (
      mode === 'module' &&
      (a.core !== true ||
        b.core !== true ||
        !a.skills ||
        !b.skills ||
        JSON.stringify(a.skills) === JSON.stringify(b.skills))
    ) {
      throw Error(`${pair.id}: expected active Core and different skill catalogs`)
    }
    row.delta = row.excluded ? null : row.candidate.points - row.baseline.points
    return row
  })
  const scored = rows.filter(r => !r.excluded)
  const excluded = rows.filter(r => r.excluded).map(r => r.id)
  const group = side => ({
    label: run[side],
    ...totals(rows.map(r => r[side])),
    points: sum(scored.map(r => r[side].points)),
    full: scored.filter(r => r[side].points === r.items).length
  })
  const a = group('baseline'),
    b = group('candidate')
  const items = sum(scored.map(r => r.items))
  return {
    mode,
    pairs: rows.length,
    scored: scored.length,
    excluded,
    items,
    baseline: a,
    candidate: b,
    wins: scored.filter(r => r.delta > 0).length,
    ties: scored.filter(r => r.delta === 0).length,
    losses: scored.filter(r => r.delta < 0).length,
    deltaPointsPct: items ? (100 * (b.points - a.points)) / items : null,
    deltaTotalPct: a.total && b.total !== null ? (100 * (b.total - a.total)) / a.total : null,
    rows
  }
}

if (import.meta.main) {
  try {
    const [, , action, path] = process.argv
    if (!['init', 'run', 'inspect'].includes(action) || !path || process.argv.length !== 4) {
      throw Error('Usage: npm run -s compare -- init <cases.json> | run <plan.json> | inspect <session.v4.jsonl.zstd>')
    }
    let output
    if (action === 'inspect') {
      const events = readSession(path)
      output = {
        ...exposure(events),
        responses: events.filter(e => e.type === 'assistant/message').length,
        completed: events.filter(e => e.type === 'turn/end' && e.data?.reason?.kind === 'completed').length
      }
    } else {
      const input = JSON.parse(readFileSync(path, 'utf8'))
      output = action === 'init' ? plan(input) : compare(input, file => readSession(resolve(dirname(path), file)))
    }
    console.log(JSON.stringify(output, null, 2))
  } catch (error) {
    console.error(error instanceof SyntaxError ? 'Invalid JSON' : (error.code ?? error.message))
    process.exitCode = 1
  }
}
