import assert from 'node:assert/strict'
import test from 'node:test'
import { readdir } from 'node:fs/promises'
import { Context } from '@deepseek-ai/cordis'
import Skills from '@deepseek-ai/dsh-skill'
import { SessionDataService } from '@deepseek-ai/dsh-session-data'
import Projections from '@deepseek-ai/dsh-session-projection'
import Prompt from '@deepseek-ai/dsh-system-prompt'
import * as plugin from '@xfy9326/dsh-craftwise'

async function host() {
  const ctx = new Context()
  for (const service of [SessionDataService, Projections, Prompt, Skills]) await ctx.plugin(service, {})
  return ctx
}

async function skillNames() {
  return (await readdir('skills')).sort()
}

test('minimal host sees only the Craftwise core plus bundled skill summaries', async () => {
  const ctx = await host()
  const expectedSkills = await skillNames()
  const before = new Set((await ctx.systemPrompt.assemble()).sections.map(section => section.name))
  const fiber = await ctx.plugin(plugin, {})
  const assembly = await ctx.systemPrompt.assemble()
  const added = assembly.sections.filter(section => !before.has(section.name))
  assert.deepEqual(
    added.map(section => section.name),
    ['craftwise:core']
  )
  assert.ok(added[0].text.trim())
  const list = await ctx.skills.list()
  assert.deepEqual(list.map(skill => skill.name).sort(), expectedSkills)
  assert.equal(new Set(list.map(skill => skill.name)).size, list.length)
  assert.ok(list.every(skill => !('content' in skill)))
  await fiber.dispose()
  const after = await ctx.systemPrompt.assemble()
  assert.equal(
    after.sections.some(section => section.name === 'craftwise:core'),
    false
  )
  assert.deepEqual(await ctx.skills.list(), [])
})

test('repeated load and unload leaves one model surface without duplicate registrations', async () => {
  const ctx = await host()
  const expectedSkills = await skillNames()
  for (let round = 0; round < 3; round++) {
    const fiber = await ctx.plugin(plugin, {})
    const assembly = await ctx.systemPrompt.assemble()
    assert.equal(assembly.sections.filter(section => section.name === 'craftwise:core').length, 1)
    const list = await ctx.skills.list()
    assert.deepEqual(list.map(skill => skill.name).sort(), expectedSkills)
    assert.equal(new Set(list.map(skill => skill.name)).size, expectedSkills.length)
    await fiber.dispose()
    assert.equal(
      (await ctx.systemPrompt.assemble()).sections.some(section => section.name === 'craftwise:core'),
      false
    )
    assert.deepEqual(await ctx.skills.list(), [])
  }
})
