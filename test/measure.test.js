import test from 'node:test'
import assert from 'node:assert/strict'
import { summarize } from '../scripts/measure.js'

const event = (type, data = {}) => ({type, data})
const source = {kind:'model', provider:'fixture-provider', model:'fixture-model'}
const sample = [
  {type:'session', version:4, isSeeded:false}, event('turn/start', {turn:1}),
  event('step/start', {turn:1, step:1}),
  event('assistant/message', {turn:1, step:1, message:{source, content:[{type:'reasoning'}, {type:'reasoning'}]},
    usage:{inputTokens:10, cacheReadTokens:20, outputTokens:5, totalTokens:35, reasoningTokens:3}}),
  event('tool/call', {turn:1, step:1, callId:'a', name:'skill', arguments:'{"name":"craftwise-product"}'}),
  event('tool/call', {turn:1, step:1, callId:'b', name:'read', arguments:'private'}),
  event('tool/result', {turn:1, step:1, message:{toolCallId:'b', isError:true}}),
  event('tool/result', {turn:1, step:1, message:{toolCallId:'a', isError:false}}), event('step/end', {turn:1, step:1}),
  event('step/start', {turn:1, step:2}), event('assistant/message', {turn:1, step:2, message:{source, content:[{type:'text'}]},
    usage:{inputTokens:5, cacheReadTokens:40, outputTokens:7, totalTokens:52}}), event('step/end', {turn:1, step:2}),
  event('turn/end', {turn:1, reason:{kind:'completed'}}),
]

test('join parallel calls by ID, count reasoning steps once and preserve unknown usage', () => {
  const report = summarize(sample)
  assert.deepEqual(report.calls, [
    {step:1, tool:'skill', skill:'craftwise-product', failed:false},
    {step:1, tool:'read', skill:undefined, failed:true},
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
  const report = summarize(sample.map(e => e.type === 'assistant/message'
    ? event(e.type, {...e.data, usage:undefined}) : e))
  assert.equal(report.firstPrompt, null)
  assert.equal(report.total, null)
  assert.equal(report.output, null)
})

test('reject incomplete and multi-turn samples instead of undercounting', () => {
  assert.throws(() => summarize(sample.slice(0,-1)), /completed turn/)
  assert.throws(() => summarize([...sample, event('turn/start')]), /completed turn/)
  assert.throws(() => summarize(sample.filter(e => e.type !== 'tool/result')), /tool trace/)
})

test('retain failed skill calls with invalid arguments without exposing payloads', () => {
  for (const args of [
    '{"name":"private',
    '{"name":{"unexpected":"private"}}',
    '{"unexpected":"private"}',
    '{"name":null}', '{"name":42}', '{"name":""}', '{"name":" "}', '{"name":"private message text"}',
    'null', '[]', '"private"', undefined,
  ]) {
    const trace = sample.map(e => {
      if (e.type === 'tool/call' && e.data.callId === 'a') {
        return event(e.type, {...e.data, arguments:args})
      }
      if (e.type === 'tool/result' && e.data.message.toolCallId === 'a') {
        return event(e.type, {...e.data, message:{...e.data.message, isError:true}})
      }
      return e
    })
    const report = summarize(trace)
    assert.deepEqual(report.calls[0], {step:1, tool:'skill', skill:undefined, failed:true})
    assert.equal(report.calls.length, 2)
    assert.equal(report.total, 87)
    assert.ok(!JSON.stringify(report).includes('private'))
  }
})

test('reject mismatched steps, duplicate calls and orphan or duplicate results', () => {
  const change = (type, fn) => sample.map(e => e.type === type ? fn(e) : e)
  assert.throws(() => summarize(change('step/end', e => event(e.type, {...e.data, step:99}))), /step trace/)
  const call = sample.findIndex(e => e.type === 'tool/call')
  const result = sample.findIndex(e => e.type === 'tool/result')
  const insert = (index, extra) => [...sample.slice(0,index), extra, ...sample.slice(index)]
  assert.throws(() => summarize(insert(call, sample[call])), /Duplicate tool call/)
  assert.throws(() => summarize(insert(result, sample[result])), /duplicate tool result/)
  assert.throws(() => summarize(insert(result, event('tool/result', {turn:1, step:1, message:{toolCallId:'unknown'}}))), /Orphan/)
  assert.throws(() => summarize(change('tool/result', e => event(e.type, {...e.data, step:2}))), /active step/)
})

test('retain unknown tool status and allow IDs reused in different steps', () => {
  const trace = sample.map(e => e.type === 'tool/result'
    ? event(e.type, {...e.data, message:{toolCallId:e.data.message.toolCallId}}) : e)
  const end = trace.findIndex(e => e.type === 'step/end' && e.data.step === 2)
  trace.splice(end, 0,
    event('tool/call', {turn:1, step:2, callId:'a', name:'read', arguments:'private'}),
    event('tool/result', {turn:1, step:2, message:{toolCallId:'a', isError:false}}))
  assert.deepEqual(summarize(trace).calls.map(c => c.failed), [null, null, false])
})

test('use the actual route, not a selected model, and reject mixed routes', () => {
  const trace = [sample[0], event('model/selection', {provider:'other', model:'other'}), ...sample.slice(1)]
  assert.equal(summarize(trace).model, 'fixture-model')
  const mixed = sample.map(e => e.type === 'assistant/message' && e.data.step === 2
    ? event(e.type, {...e.data, message:{...e.data.message, source:{...source, model:'other'}}}) : e)
  assert.throws(() => summarize(mixed), /model route/)
})

test('reject incomplete attempt accounting rather than silently undercounting retries', () => {
  const index = sample.findIndex(e => e.type === 'assistant/message')
  const trace = [...sample.slice(0,index),
    event('assistant/attempt', {turn:1, step:1, stream:[]}),
    event('llm/retry', {turn:1, step:1}),
    event('llm/retry-started', {turn:1, step:1}),
    ...sample.slice(index)]
  assert.throws(() => summarize(trace), /retry|attempt/i)
  assert.throws(() => summarize(sample.map(e => e.type === 'assistant/message'
    ? event(e.type, {...e.data, interrupted:true}) : e)), /interrupted/i)
  assert.throws(() => summarize(sample.filter(e => e.type !== 'assistant/message' || e.data.step !== 2)), /step trace/)
})

test('impossible usage and unsafe sums are not reported as exact measurements', () => {
  const withUsage = fn => sample.map(e => e.type === 'assistant/message'
    ? event(e.type, {...e.data, usage:fn(e.data.usage, e.data.step)}) : e)
  const invalid = summarize(withUsage((usage, step) => step === 1 ? {...usage, totalTokens:4, reasoningTokens:6} : usage))
  assert.equal(invalid.firstPrompt, null)
  assert.equal(invalid.total, null)
  assert.equal(invalid.reasoning, null)
  const negative = summarize(withUsage(usage => ({...usage, outputTokens:-1})))
  assert.equal(negative.firstPrompt, null)
  assert.equal(negative.output, null)
  const overflow = summarize(withUsage(() => ({inputTokens:Number.MAX_SAFE_INTEGER})))
  assert.equal(overflow.input, null)
})
