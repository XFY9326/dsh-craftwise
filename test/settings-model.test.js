import assert from 'node:assert/strict'
import test from 'node:test'
import { domains } from '../dist/modules.js'
import {
  addProject, buildChanges, createDraft, hasUserProject, removeProject,
  setGlobalFlag, setProjectFlag,
} from '../dist/settings-model.js'

const allInherit = () => Object.fromEntries(domains.map(id => [id, 'inherit']))

function snapshot(overrides = {}) {
  return {
    status: 'ready',
    writable: true,
    revision: 1,
    value: {
      modules: { product: false },
      projects: {
        '/work/a': { product: true, frontend: false },
        '/work/lower': { design: true },
      },
    },
    base: { projects: { '/work/lower': { design: true } } },
    user: { projects: { '/work/a': { product: true, frontend: false } } },
    ...overrides,
  }
}

test('draft reads global effective values and only the current project layer', () => {
  const source = snapshot()
  const draft = createDraft(source)
  assert.equal(draft.modules.product, false)
  assert.equal(draft.modules.design, true)
  const a = draft.projects.find(project => project.cwd === '/work/a')
  const lower = draft.projects.find(project => project.cwd === '/work/lower')
  assert.equal(a.flags.product, 'on')
  assert.equal(a.flags.frontend, 'off')
  assert.equal(a.flags.design, 'inherit')
  // Lower-layer values are visible as directories, not copied into this layer.
  assert.equal(lower.flags.design, 'inherit')
  assert.equal(hasUserProject(source, '/work/a'), true)
  assert.equal(hasUserProject(source, '/work/lower'), false)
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

test('project changes address only explicit leaves and lower projects stay inherited', () => {
  const source = snapshot()
  let draft = createDraft(source)
  draft = setProjectFlag(draft, '/work/a', 'frontend', 'inherit')
  draft = setProjectFlag(draft, '/work/lower', 'design', 'on')
  assert.deepEqual(buildChanges(draft, source), [
    { op: 'unset', path: ['projects', '/work/a', 'frontend'] },
    { op: 'set', path: ['projects', '/work/lower', 'design'], value: true },
  ])

  for (const id of domains) draft = setProjectFlag(draft, '/work/a', id, 'inherit')
  assert.deepEqual(buildChanges(draft, source), [
    { op: 'unset', path: ['projects', '/work/a'] },
    { op: 'set', path: ['projects', '/work/lower', 'design'], value: true },
  ])
})

test('new projects do not write empty maps; removals never claim to remove lower config', () => {
  const source = snapshot()
  let draft = addProject(createDraft(source), source, '/work/new')
  assert.deepEqual(buildChanges(draft, source), [])
  draft = setProjectFlag(draft, '/work/new', 'security', 'off')
  assert.deepEqual(buildChanges(draft, source), [
    { op: 'set', path: ['projects', '/work/new', 'security'], value: false },
  ])
  draft = removeProject(draft, '/work/new')
  assert.deepEqual(buildChanges(draft, source), [])

  draft = removeProject(createDraft(source), '/work/lower')
  assert.deepEqual(buildChanges(draft, source), [])
  draft = removeProject(createDraft(source), '/work/a')
  assert.deepEqual(buildChanges(draft, source), [{ op: 'unset', path: ['projects', '/work/a'] }])
})

test('re-adding a removed current project restores its prior layer values', () => {
  const source = snapshot()
  let draft = removeProject(createDraft(source), '/work/a')
  draft = addProject(draft, source, '/work/a')
  assert.equal(draft.projects.find(project => project.cwd === '/work/a').flags.product, 'on')
  assert.deepEqual(buildChanges(draft, source), [])
})
