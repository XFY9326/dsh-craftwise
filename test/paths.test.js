import assert from 'node:assert/strict'
import test from 'node:test'
import { isAbsoluteDirectory, normalizeDirectory, parseProjectDirectory } from '../dist/paths.js'

test('absolute directory detection accepts local POSIX and Windows forms only', () => {
  for (const path of ['/work/a', 'C:\\work\\a', 'C:/work/a', '\\\\server\\share\\a']) {
    assert.equal(isAbsoluteDirectory(path), true, path)
  }
  for (const path of ['', 'work/a', './work/a', 'C:relative']) {
    assert.equal(isAbsoluteDirectory(path), false, path)
  }
})

test('directory normalization gives equivalent forms one comparison key', () => {
  const cases = [
    ['/work/a/', '/work/a'],
    ['/work//a/./b/../c', '/work/a/c'],
    ['/', '/'],
    ['C:\\work\\a\\', 'C:\\work\\a'],
    ['C:/work/./a/../b/', 'C:\\work\\b'],
    ['C:\\', 'C:\\'],
    ['\\\\server\\share\\a\\', '\\\\server\\share\\a'],
    ['\\\\server\\share\\..\\a', '\\\\server\\share\\a'],
    ['relative/path/', 'relative/path/']
  ]
  for (const [input, expected] of cases) assert.equal(normalizeDirectory(input), expected, input)
  assert.equal(normalizeDirectory('/work/a'), normalizeDirectory('/work/a/'))
})

test('manual entry preserves directory identity just like workspace selection', () => {
  assert.equal(parseProjectDirectory(' /work/app'), undefined)
  assert.equal(parseProjectDirectory('/work/./app '), '/work/app ')
  assert.notEqual(parseProjectDirectory('/work/app '), parseProjectDirectory('/work/app'))
})
