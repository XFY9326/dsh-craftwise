import test from 'node:test'
import assert from 'node:assert/strict'
import { taskCost } from '../scripts/task-cost.js'

const root = { id: 'r', parent: null, startMs: 0, endMs: 10, exclusiveTokens: 12, status: 'completed' }
const child = { id: 'c', parent: 'r', startMs: 4, endMs: 11, exclusiveTokens: 5, status: 'interrupted' }
test('parallel cost includes interrupted work once and distinguishes wall time', () => {
  assert.deepEqual(taskCost({ complete: true, sessions: [root, child] }), {
    sessions: 2,
    unfinished: 1,
    total: 17,
    wallMs: 11,
    durationMs: 17
  })
})
test('unconfirmed, unsafe or incomplete totals stay unknown', () => {
  for (const exclusiveTokens of [undefined, null, -1, Number.MAX_SAFE_INTEGER]) {
    assert.equal(taskCost({ complete: true, sessions: [root, { ...child, exclusiveTokens }] }).total, null)
  }
  const partial = taskCost({ complete: false, sessions: [root] })
  assert.equal(partial.total, null)
  assert.equal(partial.wallMs, null)
})
test('ambiguous ownership and invalid ranges fail closed', () => {
  for (const item of [root, { ...child, parent: null }, { ...child, parent: 'unknown' }, { ...child, endMs: 1 }])
    assert.throws(() => taskCost({ complete: true, sessions: [root, item] }))
})
