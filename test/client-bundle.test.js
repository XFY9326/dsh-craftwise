import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

test('client bundle registers one lazy web plugin with React from the host', async () => {
  const code = await readFile('dist/client.js', 'utf8')
  let registration
  vm.runInNewContext(code, {
    window: {
      __ModuleLoader__: {
        load(value) {
          registration = value
        }
      }
    }
  })
  assert.equal(registration?.id, 'dsh-craftwise')
  assert.equal(typeof registration.factory, 'function')
  const requested = []
  const react = {
    createElement() {},
    useState() {},
    useEffect() {}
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

test('settings page registers its section with the form and mirror', async () => {
  const code = await readFile('dist/client.js', 'utf8')
  let registration
  vm.runInNewContext(code, {
    window: {
      __ModuleLoader__: {
        load(value) {
          registration = value
        }
      }
    }
  })
  const react = { createElement() {}, useState() {}, useEffect() {} }
  const plugin = registration.factory(id => {
    if (id === 'react') return react
    throw new Error(`Unexpected browser module: ${id}`)
  })
  let registered
  const form = { mutate: async () => true }
  const mirror = {
    getSnapshot: () => ({ status: 'idle', error: null }),
    subscribe: () => () => {},
    ensure: async () => {}
  }
  const ctx = {
    locale: { register: () => () => {}, bind: () => key => key },
    configForms: {
      get: () => form,
      describe: () => mirror,
      whileServed: (namespaces, register) => register(new Set(namespaces))
    },
    slots: {
      inject: (_name, callback) => callback(),
      register: (options, component) => {
        registered = { options, component }
        return () => {}
      }
    },
    effect: dispose => {
      dispose()
    }
  }
  plugin.apply(ctx)
  assert.equal(typeof registered.component, 'function')
  assert.equal(registered.options.name, 'settings.section')
  assert.equal(registered.options.id, 'craftwise')
  assert.equal(registered.options.order, 30)
  const props = registered.options.inject()
  assert.equal(props.form, form)
  assert.equal(props.mirror, mirror)
  assert.deepEqual(Object.keys(props).sort(), ['form', 'mirror'])
})
