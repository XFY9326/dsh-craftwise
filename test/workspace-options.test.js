import assert from 'node:assert/strict'
import test from 'node:test'
import { availableWorkspaceOptions, workspaceOptionLabel } from '../dist/workspace-options.js'

const workspaces = [
  { path: '/work/a', title: 'Alpha' },
  { path: '/work/b/', title: '' },
  { path: '/work/c', title: '/work/c' }
]

test('workspace picker excludes projects already listed and keeps Host order', () => {
  assert.deepEqual(availableWorkspaceOptions(['/work/a/'], workspaces), [
    { path: '/work/b/', title: '' },
    { path: '/work/c', title: '/work/c' }
  ])
  assert.deepEqual(availableWorkspaceOptions(['/work/a', '/work/b', '/work/c'], workspaces), [])
  assert.deepEqual(availableWorkspaceOptions([], workspaces), workspaces)
})

test('workspace picker labels keep the path visible when titles differ', () => {
  assert.equal(workspaceOptionLabel({ path: '/work/a', title: 'Alpha' }), 'Alpha — /work/a')
  assert.equal(workspaceOptionLabel({ path: '/work/b', title: '' }), '/work/b')
  assert.equal(workspaceOptionLabel({ path: '/work/c', title: '/work/c' }), '/work/c')
})
