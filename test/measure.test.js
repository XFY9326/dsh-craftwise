import test from 'node:test'
import assert from 'node:assert/strict'
import { summarize } from '../scripts/measure.js'

const event = (type, data = {}) => ({type, data})
const sample = [
  {type:'session', version:4}, event('model/selection', {model:'deepseek-flash'}), event('turn/start'),
  event('step/start'),
  event('assistant/message', {step:1, message:{content:[{type:'reasoning'}, {type:'reasoning'}]},
    usage:{inputTokens:10, cacheReadTokens:20, outputTokens:5, totalTokens:35, reasoningTokens:3}}),
  event('tool/call', {step:1, callId:'a', name:'skill', arguments:'{"name":"craftwise-product"}'}),
  event('tool/call', {step:1, callId:'b', name:'read', arguments:'private'}),
  event('tool/result', {message:{toolCallId:'b', isError:true}}),
  event('tool/result', {message:{toolCallId:'a', isError:false}}), event('step/end'),
  event('step/start'), event('assistant/message', {step:2, message:{content:[{type:'text'}]},
    usage:{inputTokens:5, cacheReadTokens:40, outputTokens:7, totalTokens:52}}), event('step/end'),
  event('turn/end', {reason:{kind:'completed'}}),
]

test('join parallel calls by ID, count reasoning steps once and preserve unknown usage', () => {
  const report = summarize(sample)
  assert.deepEqual(report.calls, [
    {step:1, tool:'skill', skill:'craftwise-product', failed:false},
    {step:1, tool:'read', skill:undefined, failed:true},
  ])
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
    '{"name":null}', '{"name":42}', '{"name":""}', '{"name":" "}',
    'null', '[]', '"private"', undefined,
  ]) {
    const trace = sample.map(e => {
      if (e.type === 'tool/call' && e.data.callId === 'a') {
        return event(e.type, {...e.data, arguments:args})
      }
      if (e.type === 'tool/result' && e.data.message.toolCallId === 'a') {
        return event(e.type, {message:{...e.data.message, isError:true}})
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
