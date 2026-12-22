import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compare, exposure, plan } from '../scripts/compare.js'

const cases = JSON.parse(readFileSync(new URL('./evaluation/cases.json', import.meta.url), 'utf8'))
const trace = (id, model = 'fixture') => [
  { type: 'session', id, version: 4, isSeeded: false },
  { type: 'turn/start', time: 100, data: { turn: 1 } },
  { type: 'step/start', data: { turn: 1, step: 1 } },
  {
    type: 'assistant/message',
    data: {
      turn: 1,
      step: 1,
      message: { source: { kind: 'model', provider: 'local', model }, content: [{ type: 'text', text: 'PRIVATE' }] },
      usage: { totalTokens: 10, inputTokens: 7, outputTokens: 3 }
    }
  },
  { type: 'step/end', data: { turn: 1, step: 1 } },
  { type: 'turn/end', time: 145, data: { turn: 1, reason: { kind: 'completed' } } }
]
function fixture() {
  const run = plan([{ id: 'task', prompt: 'PRIVATE', criteria: ['a', 'b'] }])
  Object.assign(run, { mode: 'content', baseline: 'old', candidate: 'new' })
  run.pairs[0].baseline = { file: 'a', score: '10' }
  run.pairs[0].candidate = { file: 'b', score: '11' }
  return run
}

test('bank generates alternating assignments; duplicate or incomplete entries fail', () => {
  const { pairs } = plan(cases)
  assert.deepEqual(
    pairs.slice(0, 2).map(p => p.first),
    ['baseline', 'candidate']
  )
  assert.throws(() => plan([cases[0], cases[0]]), /Invalid case/)
  assert.throws(() => plan([{ ...cases[0], criteria: [] }]), /Invalid case/)
})

test('quality exclusions keep usage, without leaking prompts, files or answers', () => {
  const run = fixture()
  run.pairs.push({
    ...run.pairs[0],
    id: 'excluded',
    exclude: 'PRIVATE',
    baseline: { file: 'PRIVATE-1' },
    candidate: { file: 'PRIVATE-2' }
  })
  const result = compare(run, trace)
  assert.deepEqual(result.excluded, ['excluded'])
  assert.equal(result.items, 2)
  assert.equal(result.wins, 1)
  assert.equal(result.deltaPointsPct, 50)
  assert.equal(result.baseline.total, 20)
  assert.equal(result.candidate.durationMs, 90)
  assert.equal(result.candidate.cacheRead, null)
  assert.equal(result.rows[1].delta, null)
  assert.ok(!JSON.stringify(result).includes('PRIVATE'))
})

test('unsupported samples, repeated sessions, missing scores and model switches fail closed', () => {
  const run = fixture()
  assert.throws(() => compare(run, () => trace('same')), /reused/)
  assert.throws(() => compare(run, id => trace(id, id)), /route mismatch/)
  assert.throws(() => compare(run, id => trace(id).slice(0, -1)), /completed/)
  assert.throws(
    () =>
      compare(run, () => {
        throw Error('PRIVATE')
      }),
    /unreadable session/
  )
  run.pairs[0].candidate.score = '1'
  assert.throws(() => compare(run, trace), /binary/)
})

test('unknown use and invalid clocks cannot turn into free samples', () => {
  const run = fixture()
  run.pairs[0].exclude = 'bad rubric'
  const report = compare(run, id => {
    const events = trace(id)
    if (id === 'b') {
      delete events[3].data.usage
      events.at(-1).time = 10
    }
    return events
  })
  assert.equal(report.candidate.durationMs, null)
  assert.equal(report.deltaTotalPct, null)
  assert.equal(report.deltaPointsPct, null)
  assert.equal(report.scored, 0)
})

function snapshot(id, core, skills) {
  const events = trace(id)
  const sections = [{ name: 'other', state: 'active', contentIndex: 0 }]
  if (core) sections.push({ name: 'craftwise:core', state: 'active', contentIndex: 1 })
  events.splice(
    3,
    0,
    {
      type: 'system/message',
      data: {
        message: {
          source: { kind: 'system-prompt', sections },
          content: [
            { type: 'text', text: 'other' },
            { type: 'text', text: 'arbitrary text' }
          ]
        }
      }
    },
    {
      type: 'user/message',
      data: { source: { kind: 'skill-catalog', form: 'catalog', entries: skills.map(name => ({ name })) } }
    },
    { type: 'request/header' }
  )
  return events
}

test('catalog exposure includes the Craftwise guide but not unrelated guides', () => {
  const events = snapshot('b', true, ['using-other', 'using-craftwise'])
  assert.deepEqual(exposure(events).skills, ['using-craftwise'])
})

test('plugin requires actual off/on evidence before the first request, not a label', () => {
  const run = fixture()
  run.mode = 'plugin'
  const load = id => snapshot(id, id === 'b', id === 'b' ? ['other', 'craftwise-quality'] : ['other'])
  const [row] = compare(run, load).rows
  assert.deepEqual(row.baseline.exposure, { core: false, skills: [] })
  assert.deepEqual(row.candidate.exposure, { core: true, skills: ['craftwise-quality'] })
  assert.throws(() => compare(run, trace), /off\/on/)
  assert.throws(() => compare(run, id => snapshot(id, true, [])), /off\/on/)
  const late = load('b')
  late.splice(3, 0, { type: 'request/header' })
  assert.deepEqual(exposure(late), { core: null, skills: null })
  const missing = load('b')
  missing[3].data.message.content.pop()
  assert.equal(exposure(missing).core, null)
})

test('module comparison needs both cores and a visible change, including the Core-only case', () => {
  const run = fixture()
  run.mode = 'module'
  assert.throws(() => compare(run, id => snapshot(id, true, [])), /different skill catalogs/)
  assert.equal(compare(run, id => snapshot(id, true, id === 'a' ? [] : ['craftwise-design'])).pairs, 1)
})

test('repeated successful skill loads are counted without treating failed or unknown loads as successes', () => {
  const report = compare(fixture(), id => {
    const events = trace(id)
    if (id === 'b') {
      const results = [false, true, null, false]
      events.splice(
        4,
        0,
        ...results.flatMap((isError, i) => [
          {
            type: 'tool/call',
            data: {
              turn: 1,
              step: 1,
              callId: String(i),
              name: 'skill',
              arguments: JSON.stringify({ name: 'craftwise-quality' })
            }
          },
          {
            type: 'tool/result',
            data: { turn: 1, step: 1, message: { toolCallId: String(i), isError } }
          }
        ])
      )
    }
    return events
  })
  assert.equal(report.baseline.repeatedSkillLoads, 0)
  assert.equal(report.candidate.repeatedSkillLoads, 1)
  assert.equal(report.candidate.skillCalls, 4)
  assert.equal(report.candidate.successfulSkillLoads, 2)
  assert.equal(report.rows[0].candidate.firstSkillStep, 1)
  assert.equal(report.rows[0].candidate.failures, 1)
  assert.equal(report.rows[0].candidate.unknownResults, 1)
})

test('duplicate Craftwise entries are ambiguous even if the array length changes', () => {
  const run = fixture()
  run.mode = 'module'
  const load = id => snapshot(id, true, Array(id === 'a' ? 1 : 2).fill('craftwise-quality'))
  assert.equal(exposure(load('b')).skills, null)
  assert.throws(() => compare(run, load), /different skill catalogs/)
})

test('routing probes and the original bank can be frozen together without collisions', () => {
  const probes = JSON.parse(readFileSync(new URL('./evaluation/routing.json', import.meta.url), 'utf8'))
  assert.equal(plan([...cases, ...probes]).pairs.length, cases.length + probes.length)
})
