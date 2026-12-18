// Offline only: process explicitly selected DSH v4 evaluation sessions, never scan a profile.
import { readFileSync } from 'node:fs'
import { zstdDecompressSync } from 'node:zlib'

export function summarize([header, ...events]) {
  if (header?.type !== 'session' || header.version !== 4 || header.isSeeded !== false) {
    throw new Error('Expected an independent DSH v4 session')
  }
  const data = type => events.filter(e => e.type === type).map(e => e.data)
  const turns = data('turn/end')
  if (data('turn/start').length !== 1 || turns.length !== 1 || turns[0].reason?.kind !== 'completed') {
    throw new Error('Expected one completed turn')
  }
  // This small evaluator does not implement the host's attempt-level token meter.
  // A retry or interrupted response can carry usage outside assistant/message.
  if (
    events.some(
      e =>
        ['assistant/attempt', 'llm/retry', 'llm/retry-started'].includes(e.type) ||
        (e.type === 'assistant/message' && e.data.interrupted)
    )
  ) {
    throw new Error('Unsupported retry or interrupted response; usage may be incomplete')
  }
  const turn = data('turn/start')[0].turn
  const steps = data('step/start')
  const messages = data('assistant/message')
  if (!Number.isSafeInteger(turn) || turn !== turns[0].turn || !steps.length || !messages.length) {
    throw new Error('Incomplete step trace')
  }
  // Preset-driven sessions need not persist model/selection. Attribute the
  // responses to their actual model routes, not the selected preference.
  const routes = messages.map(m => m.message?.source)
  const model = routes[0]
  if (
    !routes.every(
      route =>
        route?.kind === 'model' &&
        typeof route.provider === 'string' &&
        route.provider.trim() &&
        typeof route.model === 'string' &&
        route.model.trim() &&
        route.provider === model?.provider &&
        route.model === model?.model
    )
  ) {
    throw new Error('Expected one actual model route')
  }
  let activeTurn = false
  let activeStep = null
  let responded = false
  const seenSteps = new Set()
  const pending = new Set()
  const settled = new Map()
  const keyOf = (step, id) => JSON.stringify([step, id])
  for (const { type, data: entry } of events) {
    if (type === 'turn/start') activeTurn = true
    else if (type === 'turn/end') {
      if (!activeTurn || activeStep !== null) throw new Error('Incomplete step trace')
      activeTurn = false
    } else if (type === 'step/start') {
      if (
        !activeTurn ||
        entry.turn !== turn ||
        activeStep !== null ||
        !Number.isSafeInteger(entry.step) ||
        seenSteps.has(entry.step)
      ) {
        throw new Error('Invalid step trace')
      }
      activeStep = entry.step
      responded = false
      seenSteps.add(entry.step)
    } else if (type === 'step/end') {
      if (!activeTurn || activeStep === null || entry.turn !== turn || entry.step !== activeStep)
        throw new Error('Invalid step trace')
      if (pending.size) throw new Error('Incomplete tool trace')
      if (!responded) throw new Error('Incomplete step trace: missing assistant response')
      activeStep = null
    } else if (['assistant/message', 'tool/call', 'tool/result'].includes(type)) {
      if (!activeTurn || activeStep === null || entry.turn !== turn || entry.step !== activeStep)
        throw new Error('Event outside active step')
      if (type === 'assistant/message') {
        if (responded || !Array.isArray(entry.message?.content)) throw new Error('Invalid assistant response trace')
        responded = true
        continue
      }
      if (!responded) throw new Error('Tool event before assistant response')
      const id = type === 'tool/call' ? entry.callId : entry.message?.toolCallId
      if (typeof id !== 'string' || !id) throw new Error('Invalid tool trace')
      const key = keyOf(entry.step, id)
      if (type === 'tool/call') {
        if (typeof entry.name !== 'string' || !entry.name.trim()) throw new Error('Invalid tool name')
        if (pending.has(key) || settled.has(key)) throw new Error('Duplicate tool call')
        pending.add(key)
      } else {
        if (!pending.delete(key)) throw new Error('Orphan or duplicate tool result')
        settled.set(key, entry.message)
      }
    }
  }
  if (activeTurn || activeStep !== null || pending.size) throw new Error('Incomplete step trace')
  const calls = data('tool/call').map(call => {
    const result = settled.get(keyOf(call.step, call.callId))
    if (!result) throw new Error('Incomplete tool trace')
    let skill
    if (call.name === 'skill' && typeof call.arguments === 'string') {
      try {
        const name = JSON.parse(call.arguments)?.name
        // DSH Skill Registry accepts kebab-case names; malformed values can
        // contain arbitrary argument text and are not skill metadata.
        if (typeof name === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) skill = name
      } catch {
        // Failed calls may carry invalid JSON. Retain the call, never its raw arguments.
      }
    }
    return {
      step: call.step,
      tool: call.name,
      skill,
      failed: typeof result.isError === 'boolean' ? result.isError : null
    }
  })
  // Preserve missing or impossible counters instead of inventing a value.
  // DSH reports uncached input, cache buckets, and output separately.
  const count = value => Number.isSafeInteger(value) && value >= 0
  const bucket = (usage, key) => {
    const value = usage?.[key]
    if (!count(value)) return null
    if (key === 'reasoningTokens') {
      if (count(usage.outputTokens) && value > usage.outputTokens) return null
      // Missing buckets can only reduce the remaining output budget.
      if (count(usage.totalTokens)) {
        let remaining = usage.totalTokens
        for (const n of [usage.inputTokens, usage.cacheReadTokens, usage.cacheWriteTokens]) {
          if (count(n)) remaining -= n
        }
        if (value > remaining) return null
      }
    }
    if (key === 'totalTokens') {
      const parts = ['inputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'outputTokens'].map(k => usage[k])
      const known = parts.filter(count).reduce((a, b) => a + b, 0)
      if (!count(known) || value < known || (parts.every(count) && value !== known)) return null
    }
    return value
  }
  const sum = key => {
    const values = messages.map(m => bucket(m.usage, key))
    if (values.includes(null)) return null
    const total = values.reduce((a, b) => a + b, 0)
    return count(total) ? total : null
  }
  const first = messages[0].usage
  const firstTotal = bucket(first, 'totalTokens')
  const firstOutput = bucket(first, 'outputTokens')
  return {
    label: data('subagent/descriptor')[0]?.label,
    provider: model.provider,
    model: model.model,
    firstPrompt: firstTotal !== null && firstOutput !== null ? firstTotal - firstOutput : null,
    steps: steps.length,
    responses: messages.length,
    reasoningSteps: new Set(
      messages.filter(m => m.message.content.some(block => block.type === 'reasoning')).map(m => m.step)
    ).size,
    input: sum('inputTokens'),
    cacheRead: sum('cacheReadTokens'),
    cacheWrite: sum('cacheWriteTokens'),
    output: sum('outputTokens'),
    reasoning: sum('reasoningTokens'),
    total: sum('totalTokens'),
    calls
  }
}

export function readSession(path) {
  const text = zstdDecompressSync(readFileSync(path), {
    maxOutputLength: 32 * 1024 * 1024,
    rejectGarbageAfterEnd: true
  })
  return text.toString().trim().split('\n').map(JSON.parse)
}

if (import.meta.main) {
  if (!process.argv[2]) throw new Error('Usage: npm run measure -- <session.v4.jsonl.zstd> ...')
  for (const [index, path] of process.argv.slice(2).entries()) {
    try {
      console.log(JSON.stringify(summarize(readSession(path))))
    } catch (error) {
      // Malformed JSON errors can quote private message text.
      console.error(
        `Sample ${index + 1}: ${error instanceof SyntaxError ? 'Invalid JSON' : (error.code ?? error.message)}`
      )
      process.exitCode = 1
    }
  }
}
