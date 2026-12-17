import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

test('client bundle registers one lazy web plugin with React from the host', async () => {
  const code = await readFile('dist/client.js', 'utf8')
  let registration
  vm.runInNewContext(code, {
    window: { __ModuleLoader__: { load(value) { registration = value } } },
  })
  assert.equal(registration?.id, 'dsh-craftwise')
  assert.equal(typeof registration.factory, 'function')
  const requested = []
  const react = {
    createElement() {}, useState() {}, useEffect() {},
  }
  const plugin = registration.factory(id => {
    requested.push(id)
    if (id === 'react') return react
    throw new Error(`Unexpected browser module: ${id}`)
  })
  assert.deepEqual(requested, ['react'])
  assert.deepEqual([...plugin.inject], ['slots', 'locale', 'configForms'])
  assert.equal(typeof plugin.apply, 'function')
})
