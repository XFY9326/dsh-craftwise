import assert from 'node:assert/strict'
import test from 'node:test'
import { readdir, readFile } from 'node:fs/promises'
import { join, posix } from 'node:path'

function linkedPaths(skillName, content) {
  const links = new Set()
  for (const [, raw] of content.matchAll(/\]\((?!https?:|#)([^)]+)\)/g)) {
    const target = raw.trim().split(/\s+/)[0].split('#')[0]
    if (target.length === 0) continue
    links.add(posix.normalize(posix.join(skillName, target)))
  }
  return links
}

function missingReferences(skillName, content, references) {
  const links = linkedPaths(skillName, content)
  return references.filter(path => !links.has(posix.join(skillName, path)))
}

async function collectReferences(skillName) {
  try {
    const entries = await readdir(join('skills', skillName, 'references'), { recursive: true })
    return entries
      .filter(path => path.endsWith('.md'))
      .map(path => posix.join('references', ...path.split(/[\\/]/).filter(Boolean)))
  } catch (error) {
    if (error.code === 'ENOENT') return []
    throw error
  }
}

test('reference checker reports documents not linked from SKILL.md', () => {
  const references = ['references/a.md', 'references/nested/b.md']
  const content = [
    '[A](references/a.md)',
    '[B](references/nested/b.md#part)',
    '[External](https://example.com/references/a.md)',
    '[Anchor](#section)'
  ].join('\n')
  assert.deepEqual(missingReferences('craftwise-sample', content, references), [])
  assert.deepEqual(
    missingReferences('craftwise-sample', '[A](references/a.md)\nSee references/nested/b.md in prose.', references),
    ['references/nested/b.md']
  )
})

test('every bundled reference document is linked from its SKILL.md', async () => {
  const skills = await readdir('skills', { withFileTypes: true })
  for (const skill of skills) {
    if (!skill.isDirectory()) continue
    const content = await readFile(join('skills', skill.name, 'SKILL.md'), 'utf8')
    const references = await collectReferences(skill.name)
    assert.deepEqual(
      missingReferences(skill.name, content, references),
      [],
      `Reference documents not linked from ${skill.name}/SKILL.md`
    )
  }
})
