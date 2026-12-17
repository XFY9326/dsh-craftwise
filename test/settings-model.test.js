import assert from 'node:assert/strict'
import test from 'node:test'
import { domains } from '../dist/modules.js'
import {
  addProject,
  buildChanges,
  createDraft,
  removeProject,
  setGlobalFlag,
  setProjectFlag
} from '../dist/settings-model.js'

function snapshot(overrides = {}) {
  return {
    status: 'ready',
    writable: true,
    revision: 1,
    value: {
      modules: { product: false },
      projects: {
        '/work/a': { product: true, frontend: false },
        '/work/lower': { design: true }
      }
    },
    // The Host's lower/user views must not replace the effective value the
    // plugin runs with. They stay here to keep that boundary explicit.
    base: { projects: { '/work/lower': { design: false } } },
    user: { modules: { product: true }, projects: { '/work/a': { security: false } } },
    ...overrides
  }
}

test('draft reads effective global values and effective project flags', () => {
  const source = snapshot()
  const draft = createDraft(source)
  assert.equal(draft.modules.product, false)
  assert.equal(draft.modules.design, true)
  assert.deepEqual(
    draft.projects.map(project => project.cwd),
    ['/work/a', '/work/lower']
  )
  assert.deepEqual(draft.projects[0].flags, {
    ...Object.fromEntries(domains.map(id => [id, 'inherit'])),
    product: 'on',
    frontend: 'off'
  })
  assert.equal(draft.projects[1].flags.design, 'on')
  assert.equal(draft.projects[1].flags.product, 'inherit')
})

test('unchanged drafts write nothing and reverting a change removes it', () => {
  const source = snapshot()
  let draft = createDraft(source)
  assert.deepEqual(buildChanges(draft, source), [])
  draft = setGlobalFlag(draft, 'product', true)
  assert.deepEqual(buildChanges(draft, source), [{ op: 'set', path: ['modules', 'product'], value: true }])
  draft = setGlobalFlag(draft, 'product', false)
  assert.deepEqual(buildChanges(draft, source), [])
  draft = setGlobalFlag(draft, 'design', true)
  assert.deepEqual(buildChanges(draft, source), [])
})

test('project changes write one complete map and omit inherited flags', () => {
  const source = snapshot()
  let draft = createDraft(source)
  draft = setProjectFlag(draft, '/work/a', 'frontend', 'inherit')
  assert.deepEqual(buildChanges(draft, source), [
    {
      op: 'set',
      path: ['projects'],
      value: {
        '/work/a': { product: true },
        '/work/lower': { design: true }
      }
    }
  ])

  for (const id of domains) draft = setProjectFlag(draft, '/work/a', id, 'inherit')
  assert.deepEqual(buildChanges(draft, source), [
    {
      op: 'set',
      path: ['projects'],
      value: { '/work/lower': { design: true } }
    }
  ])
})

test('removals omit the project without relying on a Host unset', () => {
  const source = snapshot()
  const removed = removeProject(createDraft(source), '/work/a')
  const changes = buildChanges(removed, source)
  assert.deepEqual(changes, [
    {
      op: 'set',
      path: ['projects'],
      value: { '/work/lower': { design: true } }
    }
  ])
  for (const change of changes) {
    assert.equal(change.op, 'set')
    assert.deepEqual(change.path, ['projects'])
  }
  assert.deepEqual(buildChanges(removeProject(createDraft(source), '/work/lower'), source), [
    {
      op: 'set',
      path: ['projects'],
      value: { '/work/a': { product: true, frontend: false } }
    }
  ])
})

test('new projects do not write empty maps and removals restore no stale flags', () => {
  const source = snapshot()
  let draft = addProject(createDraft(source), source, '/work/new')
  assert.ok(domains.every(id => draft.projects.find(project => project.cwd === '/work/new').flags[id] === 'inherit'))
  assert.deepEqual(buildChanges(draft, source), [])
  draft = setProjectFlag(draft, '/work/new', 'security', 'off')
  assert.deepEqual(buildChanges(draft, source), [
    {
      op: 'set',
      path: ['projects'],
      value: {
        '/work/a': { product: true, frontend: false },
        '/work/lower': { design: true },
        '/work/new': { security: false }
      }
    }
  ])
  draft = removeProject(draft, '/work/new')
  assert.deepEqual(buildChanges(draft, source), [])
})

test('re-adding a removed project restores its effective flags', () => {
  const source = snapshot()
  let draft = removeProject(createDraft(source), '/work/a')
  draft = addProject(draft, source, '/work/a')
  assert.deepEqual(draft.projects.find(project => project.cwd === '/work/a').flags.product, 'on')
  assert.equal(draft.projects.find(project => project.cwd === '/work/a').flags.frontend, 'off')
  assert.deepEqual(buildChanges(draft, source), [])
})
