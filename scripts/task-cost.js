// Offline worksheet for human-verified, exclusive counters. No session discovery.
import { readFileSync } from 'node:fs'

const count = n => Number.isSafeInteger(n) && n >= 0
const named = s => typeof s === 'string' && s.trim() === s && s.length > 0

export function taskCost({ complete, sessions }) {
  if (typeof complete !== 'boolean' || !Array.isArray(sessions) || !sessions.length)
    throw Error('Expected coverage flag and sessions')
  const ids = new Set()
  let start = Infinity,
    end = 0,
    failed = 0
  for (const [i, s] of sessions.entries()) {
    if (!named(s.id) || ids.has(s.id) || (i === 0 ? s.parent !== null : !ids.has(s.parent)))
      throw Error('Expected one root, unique IDs and parents before children')
    ids.add(s.id)
    if (!['completed', 'failed', 'interrupted'].includes(s.status)) throw Error('Missing outcome')
    if (s.status !== 'completed') failed++
    if (!count(s.startMs) || !count(s.endMs) || s.endMs < s.startMs) throw Error('Invalid time range')
    start = Math.min(start, s.startMs)
    end = Math.max(end, s.endMs)
  }
  function sum(get) {
    if (!complete) return null
    let total = 0
    for (const s of sessions) {
      const value = get(s)
      if (!count(value) || !count(total + value)) return null
      total += value
    }
    return total
  }
  return {
    sessions: ids.size,
    unfinished: failed,
    total: sum(s => s.exclusiveTokens),
    wallMs: complete ? end - start : null,
    durationMs: sum(s => s.endMs - s.startMs)
  }
}

if (import.meta.main) {
  try {
    console.log(JSON.stringify(taskCost(JSON.parse(readFileSync(process.argv[2], 'utf8')))))
  } catch {
    console.error('Invalid task ledger. Check coverage, IDs, outcomes and times.')
    process.exitCode = 1
  }
}
