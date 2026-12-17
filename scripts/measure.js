// Offline only: process explicitly selected DSH v4 evaluation sessions, never scan a profile.
import { readFileSync } from 'node:fs'
import { zstdDecompressSync } from 'node:zlib'

export function summarize([header, ...events]) {
  if (header?.type !== 'session' || header.version !== 4 || header.isSeeded) {
    throw new Error('Expected an independent DSH v4 session')
  }
  const data = type => events.filter(e => e.type === type).map(e => e.data)
  const models = data('model/selection')
  const turns = data('turn/end')
  if (models.length !== 1 || data('turn/start').length !== 1 || turns.length !== 1 || turns[0].reason.kind !== 'completed') {
    throw new Error('Expected one model and one completed turn')
  }
  const turn = data('turn/start')[0].turn
  const steps = data('step/start')
  const messages = data('assistant/message')
  if (!Number.isSafeInteger(turn) || turn !== turns[0].turn || !steps.length || !messages.length) {
    throw new Error('Incomplete step trace')
  }
  let activeTurn = false
  let activeStep = null
  const seenSteps = new Set()
  const pending = new Set()
  const settled = new Map()
  const keyOf = (step, id) => JSON.stringify([step, id])
  for (const {type, data: entry} of events) {
    if (type === 'turn/start') activeTurn = true
    else if (type === 'turn/end') {
      if (!activeTurn || activeStep !== null) throw new Error('Incomplete step trace')
      activeTurn = false
    } else if (type === 'step/start') {
      if (!activeTurn || entry.turn !== turn || activeStep !== null || !Number.isSafeInteger(entry.step) || seenSteps.has(entry.step)) {
        throw new Error('Invalid step trace')
      }
      activeStep = entry.step
      seenSteps.add(entry.step)
    } else if (type === 'step/end') {
      if (!activeTurn || activeStep === null || entry.turn !== turn || entry.step !== activeStep) throw new Error('Invalid step trace')
      if (pending.size) throw new Error('Incomplete tool trace')
      activeStep = null
    } else if (['assistant/message', 'tool/call', 'tool/result'].includes(type)) {
      if (!activeTurn || activeStep === null || entry.turn !== turn || entry.step !== activeStep) throw new Error('Event outside active step')
      if (type === 'assistant/message') continue
      const id = type === 'tool/call' ? entry.callId : entry.message?.toolCallId
      if (typeof id !== 'string' || !id) throw new Error('Invalid tool trace')
      const key = keyOf(entry.step, id)
      if (type === 'tool/call') {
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
        if (typeof name === 'string' && name.trim()) skill = name
      } catch {
        // Failed calls may carry invalid JSON. Retain the call, never its raw arguments.
      }
    }
    return {step: call.step, tool: call.name, skill, failed: typeof result.isError === 'boolean' ? result.isError : null}
  })
  // Preserve unknown counters. Reasoning is not an additional charge on top of output.
  const sum = key => messages.every(m => Number.isSafeInteger(m.usage?.[key]) && m.usage[key] >= 0)
    ? messages.reduce((total, m) => total + m.usage[key], 0) : null
  const first = messages[0].usage
  return {
    label: data('subagent/descriptor')[0]?.label,
    provider: models[0].provider, model: models[0].model,
    firstPrompt: Number.isSafeInteger(first?.totalTokens) && Number.isSafeInteger(first.outputTokens)
      ? first.totalTokens - first.outputTokens : null,
    steps: steps.length, responses: messages.length,
    reasoningSteps: new Set(messages.filter(m => m.message.content.some(block => block.type === 'reasoning')).map(m => m.step)).size,
    input: sum('inputTokens'), cacheRead: sum('cacheReadTokens'), cacheWrite: sum('cacheWriteTokens'),
    output: sum('outputTokens'), reasoning: sum('reasoningTokens'), total: sum('totalTokens'), calls,
  }
}

if (import.meta.main) {
  if (!process.argv[2]) throw new Error('Usage: npm run measure -- <session.v4.jsonl.zstd> ...')
  for (const [index, path] of process.argv.slice(2).entries()) {
    try {
      const text = zstdDecompressSync(readFileSync(path), {maxOutputLength: 32 * 1024 * 1024, rejectGarbageAfterEnd: true})
      console.log(JSON.stringify(summarize(text.toString().trim().split('\n').map(JSON.parse))))
    } catch (error) {
      // Malformed JSON errors can quote private message text.
      console.error(`Sample ${index + 1}: ${error instanceof SyntaxError ? 'Invalid JSON' : error.code ?? error.message}`)
      process.exitCode = 1
    }
  }
}
