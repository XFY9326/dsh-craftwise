import assert from 'node:assert/strict'
import test from 'node:test'
import { readdir, readFile, realpath } from 'node:fs/promises'
import { dirname, resolve, sep } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import Skills, { BUNDLED_SKILL_RANK } from '@deepseek-ai/dsh-skill'
import { bindScopeParent } from '@deepseek-ai/dsh-scope'
import { SessionDataService } from '@deepseek-ai/dsh-session-data'
import Projections from '@deepseek-ai/dsh-session-projection'
import Prompt from '@deepseek-ai/dsh-system-prompt'
import * as plugin from '@xfy9326/dsh-craftwise'

async function host() {
  const ctx = new Context()
  for (const service of [SessionDataService, Projections, Prompt, Skills]) await ctx.plugin(service, {})
  return ctx
}

test('legacy reminder config does not prevent loading Craftwise skills', async () => {
  const ctx = await host()
  const config = { skillReminderInterval: 1, modules: { product: false } }
  assert.equal(Object.hasOwn(plugin.Config({}), 'skillReminderInterval'), false)
  const fiber = await ctx.plugin(plugin, config)
  const options = { scope: {} }
  assert.ok(await ctx.skills.get('craftwise-quality', options))
  assert.equal(await ctx.skills.get('craftwise-product', options), undefined)
  await fiber.dispose()
})

test('project overrides inherit by directory, not scope history; reload invalidates both registries', async () => {
  const ctx = await host()
  const root = {},
    child = {},
    other = {}
  bindScopeParent(child, root)
  const a = resolve('a'),
    b = resolve('b'),
    nested = resolve(a, 'sub')
  const core = async scope =>
    (await ctx.systemPrompt.assemble({ scope })).sections.filter(s => s.name === 'craftwise:core')
  const fiber = ctx.plugin(plugin, {
    modules: { product: false, quality: false },
    projects: { [a]: { product: true, frontend: false }, [nested]: { frontend: true } }
  })
  await fiber
  for (const scope of [root, child, other]) {
    const sections = await core(scope)
    assert.equal(sections.length, 1)
    assert.ok(sections[0].text.trim())
    const cases = [
      [a, true, false],
      [b, false, true],
      [resolve('ab'), false, true],
      [resolve(a, 'ordinary'), true, false],
      [nested, true, true],
      [resolve(nested, 'deep'), true, true],
      [undefined, false, true],
      [a, true, false]
    ]
    for (const [cwd, product, frontend] of cases) {
      const options = { scope, cwd }
      const list = await ctx.skills.list(options)
      // Nested partial overrides inherit other flags; unrelated paths do not.
      assert.equal(
        list.some(s => s.name === 'craftwise-quality'),
        false
      )
      assert.equal(await ctx.skills.get('craftwise-quality', options), undefined)
      assert.ok(list.some(s => s.name === 'craftwise-security'))
      for (const [key, expected] of [
        ['product', product],
        ['frontend', frontend]
      ]) {
        assert.equal(
          list.some(s => s.name === `craftwise-${key}`),
          expected
        )
        assert.equal(Boolean(await ctx.skills.get(`craftwise-${key}`, options)), expected)
      }
    }
    const remote = { scope, cwd: nested, host: 'remote' }
    assert.equal(await ctx.skills.get('craftwise-product', remote), undefined)
    assert.ok(await ctx.skills.get('craftwise-frontend', remote))
  }
  await fiber.dispose()
  assert.deepEqual(await core(child), [])
  assert.deepEqual(await ctx.skills.list({ scope: child, cwd: a }), [])
  await ctx.plugin(plugin, {})
  assert.equal((await core(child)).length, 1)
  assert.ok(await ctx.skills.get('craftwise-frontend', { scope: child, cwd: a }))
})

test('design and frontend are independently discoverable and loadable', async () => {
  const ctx = await host()
  const a = resolve('design-only'),
    b = resolve('implementation-only')
  await ctx.plugin(plugin, {
    modules: { design: false },
    projects: { [a]: { design: true, frontend: false }, [b]: { frontend: true } }
  })
  for (const [cwd, design, frontend] of [
    [a, true, false],
    [resolve(a, 'nested'), true, false],
    [b, false, true],
    [undefined, false, true],
    [a, true, false]
  ]) {
    const options = { cwd }
    const list = await ctx.skills.list(options)
    for (const [key, expected] of [
      ['design', design],
      ['frontend', frontend]
    ]) {
      const name = `craftwise-${key}`
      assert.equal(
        list.some(skill => skill.name === name),
        expected
      )
      assert.equal(Boolean(await ctx.skills.get(name, options)), expected)
    }
  }
})

test('execution is independently enabled and obeys directory overrides', async () => {
  const ctx = await host()
  const a = resolve('execution-enabled'),
    b = resolve(a, 'disabled')
  await ctx.plugin(plugin, {
    modules: { execution: false },
    projects: { [a]: { execution: true }, [b]: { execution: false } }
  })
  for (const [options, expected] of [
    [{ cwd: a }, true],
    [{ cwd: resolve(a, 'nested') }, true],
    [{ cwd: b }, false],
    [{ cwd: a, host: 'remote' }, false],
    [{}, false]
  ]) {
    const list = await ctx.skills.list(options)
    assert.equal(
      list.some(s => s.name === 'craftwise-execution'),
      expected
    )
    assert.equal(Boolean(await ctx.skills.get('craftwise-execution', options)), expected)
    assert.ok(await ctx.skills.get('craftwise-collaboration', options))
  }
})

test('learning and execution have independent switches and inherited project overrides', async () => {
  const ctx = await host()
  const a = resolve('learning-enabled'),
    b = resolve(a, 'nested')
  await ctx.plugin(plugin, {
    modules: { learning: false, execution: true },
    projects: { [a]: { learning: true, execution: false }, [b]: { learning: false } }
  })
  for (const [options, learning, execution] of [
    [{ cwd: a }, true, false],
    [{ cwd: resolve(a, 'other') }, true, false],
    [{ cwd: b }, false, false],
    [{ cwd: resolve(b, 'deep') }, false, false],
    [{ cwd: a, host: 'remote' }, false, true],
    [{}, false, true]
  ]) {
    const list = await ctx.skills.list(options)
    for (const [key, expected] of [
      ['learning', learning],
      ['execution', execution]
    ]) {
      const name = `craftwise-${key}`
      assert.equal(
        list.some(s => s.name === name),
        expected
      )
      assert.equal(Boolean(await ctx.skills.get(name, options)), expected)
    }
    assert.ok(await ctx.skills.get('craftwise-knowledge', options))
  }
})

test('using-craftwise follows its own global switch and project override', async () => {
  const ctx = await host()
  const cwd = resolve('example')
  await ctx.plugin(plugin, { modules: { using: false }, projects: { [cwd]: { using: true } } })
  assert.equal(await ctx.skills.get('using-craftwise'), undefined)
  assert.ok(await ctx.skills.get('using-craftwise', { cwd, scope: {} }))
  assert.ok(await ctx.skills.get('craftwise-product'))
})

test('disabling every module preserves Core and does not remove unrelated providers', async () => {
  const ctx = await host()
  const modules = Object.fromEntries(
    (await readdir('skills')).map(dir => [dir === 'using-craftwise' ? 'using' : dir.slice('craftwise-'.length), false])
  )
  ctx.skills.register({ name: 'local-guide', description: 'Project instructions', source: 'runtime', content: 'Local' })
  const fiber = ctx.plugin(plugin, { modules })
  await fiber
  assert.deepEqual(
    (await ctx.skills.list()).map(skill => skill.name),
    ['local-guide']
  )
  assert.ok((await ctx.systemPrompt.assemble()).sections.some(section => section.name === 'craftwise:core'))
  await fiber.dispose()
  assert.equal((await ctx.skills.get('local-guide')).content, 'Local')
})

test('bundled catalog exposes metadata and loads complete local resources offline', async t => {
  const ctx = await host()
  await ctx.plugin(plugin, {})
  const list = await ctx.skills.list()
  const names = new Set(list.map(s => s.name))
  assert.equal(names.size, list.length)
  assert.deepEqual(names, new Set(await readdir('skills')))
  const core = (await ctx.systemPrompt.assemble()).sections.find(s => s.name === 'craftwise:core')
  assert.ok(core?.text.trim())
  t.diagnostic(
    `Core: ${core.text.length} characters; descriptions: ${list.reduce((n, s) => n + s.description.length, 0)} characters`
  )
  // Size and prose are not behavioral guarantees. Compare delivered assets to
  // their authoritative files, not a second copy of the instructions.
  for (const item of list) {
    assert.ok(item.description.trim())
    assert.ok(!('content' in item))
    assert.equal(item.provider, plugin.name)
    assert.equal(item.source, 'bundled')
    assert.equal(item.invocation.modelInvocable, true)
    assert.equal(item.invocation.userInvocable, true)
    const skill = await ctx.skills.get(item.name)
    assert.ok(skill?.content.trim())
    const base = await realpath(`skills/${item.name}`)
    assert.equal(skill.resourceBase.kind, 'directory')
    assert.equal(await realpath(skill.resourceBase.path), base)
    const skillPath = resolve(base, 'SKILL.md')
    assert.equal(await realpath(skill.path), skillPath)
    const file = await readFile(skillPath, 'utf8')
    const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(file)
    assert.ok(frontmatter, `Missing frontmatter: ${item.name}`)
    const description = frontmatter[1]
      .split(/\r?\n/)
      .find(line => line.startsWith('description: '))
      ?.slice('description: '.length)
    assert.equal(item.description, description)
    assert.equal(skill.content, file.slice(frontmatter[0].length).trim())
    const visited = new Set()
    async function checkReferences(referencePath, content) {
      if (visited.has(referencePath)) return
      visited.add(referencePath)
      for (const [, link] of content.matchAll(/\]\((?!https?:|#)([^)]+)\)/g)) {
        const target = await realpath(resolve(dirname(referencePath), link.split('#')[0]))
        assert.ok(target.startsWith(base + sep), `Reference escapes skill: ${link}`)
        if (target.endsWith('.md')) await checkReferences(target, await readFile(target, 'utf8'))
      }
    }
    await checkReferences(resolve(base, 'SKILL.md'), skill.content)
  }
})

test('bundled skills respect native provider precedence and disabling never hides another provider', async () => {
  const ctx = await host()
  const competing = 'precedence-fixture'
  const entries = [
    { name: 'craftwise-product', rank: BUNDLED_SKILL_RANK - 1 },
    { name: 'craftwise-quality', rank: BUNDLED_SKILL_RANK + 1 }
  ].map(entry => ({
    ...entry,
    provider: competing,
    source: 'bundled',
    description: 'Competing provider',
    invocation: { modelInvocable: true, userInvocable: true },
    locator: entry.name
  }))
  ctx.skills.registerProvider(() => ({
    name: competing,
    async list() {
      return entries
    },
    async get(candidate) {
      return { ...candidate, content: 'Competing body' }
    }
  }))
  const fiber = ctx.plugin(plugin, {})
  await fiber
  assert.equal((await ctx.skills.get('craftwise-product')).provider, competing)
  assert.equal((await ctx.skills.get('craftwise-quality')).provider, plugin.name)
  await fiber.dispose()
  const disabled = ctx.plugin(plugin, { modules: { quality: false } })
  await disabled
  assert.equal((await ctx.skills.get('craftwise-quality')).content, 'Competing body')
  await disabled.dispose()
  assert.equal((await ctx.skills.get('craftwise-product')).content, 'Competing body')
})

test('reject invalid module names, ambiguous paths and non-boolean values', async () => {
  for (const modules of [{ quality: 'off' }, { quality: null }, { 'craftwise-frontend': false }]) {
    assert.throws(() => plugin.Config({ modules }))
    assert.throws(() => plugin.Config({ projects: { [resolve('.')]: modules } }))
  }
  for (const config of [
    { projects: { relative: {} } },
    { projects: { [resolve('.')]: {}, [resolve('.') + '/.']: {} } }
  ]) {
    assert.throws(() => plugin.Config(config))
  }
  const canonical = plugin.Config({ projects: { [resolve('a') + '/']: { product: true } } })
  assert.deepEqual(Object.keys(canonical.projects.get()), [resolve('a')])
  const ctx = await host()
  await ctx.plugin(plugin, {})
  assert.ok(await ctx.skills.get('craftwise-product'))
})

test('live config changes refresh the discovered catalog without re-registering the provider', async () => {
  const ctx = await host()
  const a = resolve('live-config')
  let modules = { product: false, design: false }
  let projects = { [a]: { design: true } }
  const modulesRef = { get: () => modules }
  const projectsRef = { get: () => projects }
  const fiber = await ctx.plugin({
    name: 'live-craftwise-fixture',
    inject: ['skills', 'systemPrompt'],
    apply(child) {
      plugin.apply(child, { modules: modulesRef, projects: projectsRef })
    }
  })
  const options = { cwd: a }
  assert.equal(
    (await ctx.skills.list(options)).some(skill => skill.name === 'craftwise-design'),
    true
  )

  modules = { product: true, design: false }
  projects = {}
  // DSH caches completed catalogs; a config change that never reaches the
  // provider cannot be observed as a new listing.
  assert.equal(
    (await ctx.skills.list(options)).some(skill => skill.name === 'craftwise-design'),
    true
  )
  fiber.ctx.emit('loader/volatile-update', [['projects']])
  assert.equal(
    (await ctx.skills.list(options)).some(skill => skill.name === 'craftwise-design'),
    false
  )
  assert.equal(
    (await ctx.skills.list(options)).some(skill => skill.name === 'craftwise-product'),
    true
  )
  await fiber.dispose()
})
