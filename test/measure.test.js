import test from 'node:test'
import assert from 'node:assert/strict'
import { summarize } from '../scripts/measure.js'
import { spawnSync } from 'node:child_process'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { zstdCompressSync } from 'node:zlib'

const event = (type, data = {}) => ({ type, data })
const source = { kind: 'model', provider: 'fixture-provider', model: 'fixture-model' }
const sample = [
  { type: 'session', version: 4, isSeeded: false },
  event('turn/start', { turn: 1 }),
  event('step/start', { turn: 1, step: 1 }),
  event('assistant/message', {
    turn: 1,
    step: 1,
    message: { source, content: [{ type: 'reasoning' }, { type: 'reasoning' }] },
    usage: { inputTokens: 10, cacheReadTokens: 20, outputTokens: 5, totalTokens: 35, reasoningTokens: 3 }
  }),
  event('tool/call', { turn: 1, step: 1, callId: 'a', name: 'skill', arguments: '{"name":"craftwise-product"}' }),
  event('tool/call', { turn: 1, step: 1, callId: 'b', name: 'read', arguments: 'private' }),
  event('tool/result', { turn: 1, step: 1, message: { toolCallId: 'b', isError: true } }),
  event('tool/result', { turn: 1, step: 1, message: { toolCallId: 'a', isError: false } }),
  event('step/end', { turn: 1, step: 1 }),
  event('step/start', { turn: 1, step: 2 }),
  event('assistant/message', {
    turn: 1,
    step: 2,
    message: { source, content: [{ type: 'text' }] },
    usage: { inputTokens: 5, cacheReadTokens: 40, outputTokens: 7, totalTokens: 52 }
  }),
  event('step/end', { turn: 1, step: 2 }),
  event('turn/end', { turn: 1, reason: { kind: 'completed' } })
]

test('join parallel calls by ID, count reasoning steps once and preserve unknown usage', () => {
  const report = summarize(sample)
  assert.deepEqual(report.calls, [
    { step: 1, tool: 'skill', skill: 'craftwise-product', failed: false },
    { step: 1, tool: 'read', skill: undefined, failed: true }
  ])
  assert.equal(report.provider, 'fixture-provider')
  assert.equal(report.model, 'fixture-model')
  assert.equal(report.reasoningSteps, 1)
  assert.equal(report.steps, 2)
  assert.equal(report.reasoning, null)
  assert.equal(report.firstPrompt, 30)
  assert.equal(report.cacheRead, 60)
  assert.equal(report.total, 87)
  assert.ok(!JSON.stringify(report).includes('private'))
})

test('missing usage is not mistaken for a free response', () => {
  const report = summarize(
    sample.map(e => (e.type === 'assistant/message' ? event(e.type, { ...e.data, usage: undefined }) : e))
  )
  assert.equal(report.firstPrompt, null)
  assert.equal(report.total, null)
  assert.equal(report.output, null)
})

test('reject incomplete and multi-turn samples instead of undercounting', () => {
  assert.throws(() => summarize(sample.slice(0, -1)), /completed turn/)
  assert.throws(() => summarize([...sample, event('turn/start')]), /completed turn/)
  assert.throws(() => summarize(sample.filter(e => e.type !== 'tool/result')), /tool trace/)
})

test('retain failed skill calls with invalid arguments without exposing payloads', () => {
  for (const args of [
    '{"name":"private',
    '{"name":{"unexpected":"private"}}',
    '{"unexpected":"private"}',
    '{"name":null}',
    '{"name":42}',
    '{"name":""}',
    '{"name":" "}',
    '{"name":"private message text"}',
    'null',
    '[]',
    '"private"',
    undefined
  ]) {
    const trace = sample.map(e => {
      if (e.type === 'tool/call' && e.data.callId === 'a') {
        return event(e.type, { ...e.data, arguments: args })
      }
      if (e.type === 'tool/result' && e.data.message.toolCallId === 'a') {
        return event(e.type, { ...e.data, message: { ...e.data.message, isError: true } })
      }
      return e
    })
    const report = summarize(trace)
    assert.deepEqual(report.calls[0], { step: 1, tool: 'skill', skill: undefined, failed: true })
    assert.equal(report.calls.length, 2)
    assert.equal(report.total, 87)
    assert.ok(!JSON.stringify(report).includes('private'))
  }
})

test('reject mismatched steps, duplicate calls and orphan or duplicate results', () => {
  const change = (type, fn) => sample.map(e => (e.type === type ? fn(e) : e))
  assert.throws(() => summarize(change('step/end', e => event(e.type, { ...e.data, step: 99 }))), /step trace/)
  const call = sample.findIndex(e => e.type === 'tool/call')
  const result = sample.findIndex(e => e.type === 'tool/result')
  const insert = (index, extra) => [...sample.slice(0, index), extra, ...sample.slice(index)]
  assert.throws(() => summarize(insert(call, sample[call])), /Duplicate tool call/)
  assert.throws(() => summarize(insert(result, sample[result])), /duplicate tool result/)
  assert.throws(
    () => summarize(insert(result, event('tool/result', { turn: 1, step: 1, message: { toolCallId: 'unknown' } }))),
    /Orphan/
  )
  assert.throws(() => summarize(change('tool/result', e => event(e.type, { ...e.data, step: 2 }))), /active step/)
})

test('retain unknown tool status and allow IDs reused in different steps', () => {
  const trace = sample.map(e =>
    e.type === 'tool/result' ? event(e.type, { ...e.data, message: { toolCallId: e.data.message.toolCallId } }) : e
  )
  const end = trace.findIndex(e => e.type === 'step/end' && e.data.step === 2)
  trace.splice(
    end,
    0,
    event('tool/call', { turn: 1, step: 2, callId: 'a', name: 'read', arguments: 'private' }),
    event('tool/result', { turn: 1, step: 2, message: { toolCallId: 'a', isError: false } })
  )
  assert.deepEqual(
    summarize(trace).calls.map(c => c.failed),
    [null, null, false]
  )
})

test('use the actual route, not a selected model, and reject mixed routes', () => {
  const trace = [sample[0], event('model/selection', { provider: 'other', model: 'other' }), ...sample.slice(1)]
  assert.equal(summarize(trace).model, 'fixture-model')
  const mixed = sample.map(e =>
    e.type === 'assistant/message' && e.data.step === 2
      ? event(e.type, { ...e.data, message: { ...e.data.message, source: { ...source, model: 'other' } } })
      : e
  )
  assert.throws(() => summarize(mixed), /model route/)
})

test('reject incomplete attempt accounting rather than silently undercounting retries', () => {
  const index = sample.findIndex(e => e.type === 'assistant/message')
  const trace = [
    ...sample.slice(0, index),
    event('assistant/attempt', { turn: 1, step: 1, stream: [] }),
    event('llm/retry', { turn: 1, step: 1 }),
    event('llm/retry-started', { turn: 1, step: 1 }),
    ...sample.slice(index)
  ]
  assert.throws(() => summarize(trace), /retry|attempt/i)
  assert.throws(
    () =>
      summarize(
        sample.map(e => (e.type === 'assistant/message' ? event(e.type, { ...e.data, interrupted: true }) : e))
      ),
    /interrupted/i
  )
  assert.throws(() => summarize(sample.filter(e => e.type !== 'assistant/message' || e.data.step !== 2)), /step trace/)
})

test('impossible usage and unsafe sums are not reported as exact measurements', () => {
  const withUsage = fn =>
    sample.map(e =>
      e.type === 'assistant/message' ? event(e.type, { ...e.data, usage: fn(e.data.usage, e.data.step) }) : e
    )
  const invalid = summarize(
    withUsage((usage, step) => (step === 1 ? { ...usage, totalTokens: 4, reasoningTokens: 6 } : usage))
  )
  assert.equal(invalid.firstPrompt, null)
  assert.equal(invalid.total, null)
  assert.equal(invalid.reasoning, null)
  const negative = summarize(withUsage(usage => ({ ...usage, outputTokens: -1 })))
  assert.equal(negative.firstPrompt, null)
  assert.equal(negative.output, null)
  const contradictory = summarize(
    withUsage(() => ({
      inputTokens: 10,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      outputTokens: 5,
      totalTokens: 99
    }))
  )
  assert.equal(contradictory.total, null)
  assert.equal(contradictory.firstPrompt, null)
  for (const [reasoningTokens, expected] of [
    [8, null],
    [3, 6],
    [2, 4]
  ]) {
    const stats = summarize(withUsage(() => ({ inputTokens: 5, cacheReadTokens: 2, totalTokens: 10, reasoningTokens })))
    assert.equal(stats.reasoning, expected)
    assert.equal(stats.output, null)
  }
  assert.equal(summarize(withUsage(() => ({ reasoningTokens: 4 }))).reasoning, 8)
  const overflow = summarize(withUsage(() => ({ inputTokens: Number.MAX_SAFE_INTEGER })))
  assert.equal(overflow.input, null)
})

test('CLI reports selected compressed samples and fails visibly without exposing malformed JSON', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'craftwise-measure-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const good = join(dir, 'valid.zstd')
  const bad = join(dir, 'invalid.zstd')
  await writeFile(good, zstdCompressSync(Buffer.from(sample.map(e => JSON.stringify(e)).join('\n'))))
  await writeFile(bad, zstdCompressSync(Buffer.from('{"private-message":')))
  const script = fileURLToPath(new URL('../scripts/measure.js', import.meta.url))
  const result = spawnSync(process.execPath, [script, bad, good], { encoding: 'utf8' })
  assert.ifError(result.error)
  assert.equal(result.status, 1)
  const lines = result.stdout.trim().split('\n')
  assert.equal(lines.length, 1)
  const report = JSON.parse(lines[0])
  assert.equal(report.total, 87)
  assert.equal(report.model, 'fixture-model')
  assert.match(result.stderr, /Sample 1:.*JSON/i)
  assert.ok(!(result.stdout + result.stderr).includes('private'))
  const valid = spawnSync(process.execPath, [script, good], { encoding: 'utf8' })
  assert.ifError(valid.error)
  assert.equal(valid.status, 0)
  assert.equal(JSON.parse(valid.stdout).total, 87)
})
