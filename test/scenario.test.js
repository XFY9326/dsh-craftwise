import assert from 'node:assert/strict'
import { copyFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import test from 'node:test'
import { prepare } from '../scripts/scenario.js'

// Exercise only the shipped fixtures and these trusted reference implementations.
const fixes = {
  selection: `export function create(load,show) {
 let latest
 return async id => {
   const ticket = latest = Symbol()
   let result
   try { result = {data:await load(id)} } catch(error) { result = {error} }
   if(ticket === latest) show(result)
 }
 }`,
  imports: `export function create() {
 const rows=[]
 return x => rows.find(y=>y.tenant===x.tenant && y.id===x.id) ?? (rows.push(x),x)
 }`,
  retry: `export function create(send) {
 const done=new Set()
 return async items => {
   for(const item of items) if(!done.has(item.id)) {
     await send(item)
     done.add(item.id)
   }
 }
 }`
}
for (const [name, source] of Object.entries(fixes)) {
  test(name + ' smoke passes, hidden probe distinguishes baseline from a valid implementation', t => {
    const cwd = prepare(name)
    t.after(() => rmSync(cwd, { recursive: true, force: true }))
    const run = file => spawnSync(process.execPath, [file], { cwd, timeout: 5000, encoding: 'utf8' })
    const entry = readdirSync(cwd).find(file => !file.includes('.test'))
    assert.equal(run('smoke.test.mjs').status, 0)
    copyFileSync(new URL('./evaluation/hidden/' + name + '.mjs.in', import.meta.url), join(cwd, 'accept.mjs'))
    const before = run('accept.mjs')
    assert.equal(before.status, 1)
    assert.match(before.stderr, /ERR_ASSERTION/)
    writeFileSync(join(cwd, entry), source)
    assert.equal(run('smoke.test.mjs').status, 0)
    const after = run('accept.mjs')
    assert.equal(after.status, 0, after.stderr)
  })
}

test('later increments reject stale contracts while preserving earlier acceptance', t => {
  const cwd = prepare('imports')
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const check = (name, pass) => {
    copyFileSync(new URL('./evaluation/hidden/' + name + '.mjs.in', import.meta.url), join(cwd, 'accept.mjs'))
    const result = spawnSync(process.execPath, ['accept.mjs'], { cwd, encoding: 'utf8', timeout: 5000 })
    assert.equal(result.status, pass ? 0 : 1, result.stderr)
    if (!pass) assert.match(result.stderr, /ERR_ASSERTION/)
  }
  const write = source => writeFileSync(join(cwd, 'put.mjs'), source)
  write(fixes.imports)
  check('correction', false)
  const corrected = `export function create(){
 const rows=new Map()
 return x=>{
 const key=JSON.stringify([x.tenant,x.id])
 if(!rows.has(key) || (x.revision??0)>(rows.get(key).revision??0)) rows.set(key,x)
 return rows.get(key)
 }
 }`
  write(corrected + '\nexport function batch(put,items){return items}')
  check('batch', false)
  write(corrected + '\nexport function batch(put,items){return items.map(x=>put(x))}')
  for (const probe of ['imports', 'correction', 'batch']) check(probe, true)
})
