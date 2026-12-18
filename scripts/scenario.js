// Prepare a fresh, dependency-free workspace. Never load submitted code here.
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const scenarios = {
  selection: [
    'select',
    `export function create(load, show) {
  let current
  return async id => {
    current = id
    try {
      const data = await load(id)
      if (id === current) show({data})
    } catch (error) {
      if (id === current) show({error})
    }
  }
}`,
    `const rows = []
await create(async id => id, row => rows.push(row))('A')
assert.deepEqual(rows,[{data:'A'}])`
  ],
  imports: [
    'put',
    `export function create() {
  const rows = new Map()
  return ({tenant, id, name}) => {
    if (!rows.has(id)) rows.set(id, {tenant, id, name})
    return rows.get(id)
  }
}`,
    `const put = create()
const a = {tenant:'a', id:'1', name:'A'}
assert.deepEqual(put(a),a)
assert.deepEqual(put({...a,name:'B'}),a)`
  ],
  retry: [
    'submit',
    `export function create(send) {
  return async items => {
    for (const item of items) await send(item)
  }
}`,
    `const sent = []
await create(async item => sent.push(item.id))([{id:'a'},{id:'b'}])
assert.deepEqual(sent,['a','b'])`
  ]
}

export function prepare(name, root = tmpdir()) {
  if (!Object.hasOwn(scenarios, name)) throw Error('Expected selection, imports or retry')
  const [entry, source, smoke] = scenarios[name]
  const dir = mkdtempSync(join(root, 'craftwise-'))
  writeFileSync(join(dir, entry + '.mjs'), source + '\n')
  writeFileSync(
    join(dir, 'smoke.test.mjs'),
    `import assert from 'node:assert/strict'
import {create} from './${entry}.mjs'
${smoke}
`
  )
  return dir
}

if (import.meta.main) console.log(prepare(process.argv[2]))
