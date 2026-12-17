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
import * as plugin from 'dsh-craftwise'

async function host() {
  const ctx = new Context()
  for (const service of [SessionDataService, Projections, Prompt, Skills]) await ctx.plugin(service, {})
  return ctx
}

test('project overrides inherit by directory, not scope history; reload invalidates both registries', async () => {
  const ctx = await host()
  const root = {}, child = {}, other = {}
  bindScopeParent(child, root)
  const a = resolve('a'), b = resolve('b'), nested = resolve(a,'sub')
  const core = async scope => (await ctx.systemPrompt.assemble({scope})).sections.filter(s => s.name === 'craftwise:core')
  const fiber = ctx.plugin(plugin, {
    modules: {product:false, quality:false},
    projects: {[a]:{product:true, frontend:false}, [nested]:{frontend:true}},
  })
  await fiber
  for (const scope of [root, child, other]) {
    const sections = await core(scope)
    assert.equal(sections.length, 1)
    assert.ok(sections[0].text.includes('Craftwise') && sections[0].text.length < 480)
    assert.match(sections[0].text, /按当前问题主动加载技能正文；任务变化重判，复用有效知识/)
    assert.match(sections[0].text, /主动发现用户工具，优先适用高级能力/)
    assert.match(sections[0].text, /反思重要得失，复用已证经验，按授权沉淀与演进技能/)
    const cases = [
      [a,true,false], [b,false,true], [resolve('ab'),false,true],
      [resolve(a,'ordinary'),true,false], [nested,true,true],
      [resolve(nested,'deep'),true,true], [undefined,false,true], [a,true,false],
    ]
    for (const [cwd, product, frontend] of cases) {
      const options = {scope,cwd}
      const list = await ctx.skills.list(options)
      // Nested partial overrides inherit other flags; unrelated paths do not.
      assert.equal(list.some(s => s.name === 'craftwise-quality'), false)
      assert.equal(await ctx.skills.get('craftwise-quality', options), undefined)
      assert.ok(list.some(s => s.name === 'craftwise-security'))
      for (const [key, expected] of [['product',product],['frontend',frontend]]) {
        assert.equal(list.some(s => s.name === `craftwise-${key}`), expected)
        assert.equal(Boolean(await ctx.skills.get(`craftwise-${key}`,options)),expected)
      }
    }
    const remote = {scope,cwd:nested,host:'remote'}
    assert.equal(await ctx.skills.get('craftwise-product',remote),undefined)
    assert.ok(await ctx.skills.get('craftwise-frontend',remote))
  }
  await fiber.dispose()
  assert.deepEqual(await core(child),[])
  assert.deepEqual(await ctx.skills.list({scope:child,cwd:a}),[])
  await ctx.plugin(plugin,{})
  assert.equal((await core(child)).length,1)
  assert.ok(await ctx.skills.get('craftwise-frontend',{scope:child,cwd:a}))
})

test('design and frontend are independently discoverable and loadable', async () => {
  const ctx = await host()
  const a = resolve('design-only'), b = resolve('implementation-only')
  await ctx.plugin(plugin, {
    modules: {design:false},
    projects: {[a]:{design:true, frontend:false}, [b]:{frontend:true}},
  })
  for (const [cwd, design, frontend] of [
    [a,true,false], [resolve(a,'nested'),true,false], [b,false,true],
    [undefined,false,true], [a,true,false],
  ]) {
    const options = {cwd}
    const list = await ctx.skills.list(options)
    for (const [key, expected] of [['design',design], ['frontend',frontend]]) {
      const name = `craftwise-${key}`
      assert.equal(list.some(skill => skill.name === name), expected)
      assert.equal(Boolean(await ctx.skills.get(name, options)), expected)
    }
  }
})

test('execution is independently enabled and obeys directory overrides', async () => {
  const ctx = await host()
  const a = resolve('execution-enabled'), b = resolve(a,'disabled')
  await ctx.plugin(plugin, {modules:{execution:false}, projects:{[a]:{execution:true}, [b]:{execution:false}}})
  for (const [options, expected] of [
    [{cwd:a},true], [{cwd:resolve(a,'nested')},true], [{cwd:b},false],
    [{cwd:a,host:'remote'},false], [{},false],
  ]) {
    const list = await ctx.skills.list(options)
    assert.equal(list.some(s => s.name === 'craftwise-execution'),expected)
    assert.equal(Boolean(await ctx.skills.get('craftwise-execution',options)),expected)
    assert.ok(await ctx.skills.get('craftwise-collaboration',options))
  }
})

test('learning and execution have independent switches and inherited project overrides', async () => {
  const ctx = await host()
  const a = resolve('learning-enabled'), b = resolve(a,'nested')
  await ctx.plugin(plugin, {
    modules:{learning:false,execution:true},
    projects:{[a]:{learning:true,execution:false},[b]:{learning:false}},
  })
  for (const [options, learning, execution] of [
    [{cwd:a},true,false], [{cwd:resolve(a,'other')},true,false],
    [{cwd:b},false,false], [{cwd:resolve(b,'deep')},false,false],
    [{cwd:a,host:'remote'},false,true], [{},false,true],
  ]) {
    const list = await ctx.skills.list(options)
    for (const [key,expected] of [['learning',learning],['execution',execution]]) {
      const name = `craftwise-${key}`
      assert.equal(list.some(s => s.name === name),expected)
      assert.equal(Boolean(await ctx.skills.get(name,options)),expected)
    }
    assert.ok(await ctx.skills.get('craftwise-knowledge',options))
  }
})

test('disabling every module preserves Core and does not remove unrelated providers', async () => {
  const ctx = await host()
  const modules = Object.fromEntries((await readdir('skills')).map(dir => [dir.slice('craftwise-'.length), false]))
  ctx.skills.register({ name: 'local-guide', description: 'Project instructions', source: 'runtime', content: 'Local' })
  const fiber = ctx.plugin(plugin, { modules })
  await fiber
  assert.deepEqual((await ctx.skills.list()).map(skill => skill.name), ['local-guide'])
  assert.ok((await ctx.systemPrompt.assemble()).sections.some(section => section.name === 'craftwise:core'))
  await fiber.dispose()
  assert.equal((await ctx.skills.get('local-guide')).content, 'Local')
})

test('catalog is compact and every bundled skill resolves its own body and local references offline',async t => {
  const ctx = await host()
  await ctx.plugin(plugin,{})
  const list = await ctx.skills.list()
  assert.deepEqual(list.map(s=>s.name),(await readdir('skills')).sort())
  const size = list.reduce((n,s)=>n+s.description.length,0)
  t.diagnostic(`Descriptions: ${size} characters`)
  // Routing quality is evaluated in real sessions; character count is diagnostic only.
  for (const item of list) assert.match(item.description, /时使用[：:]/)
  for(const item of list) {
    assert.ok(!('content' in item))
    const skill = await ctx.skills.get(item.name)
    const base = await realpath(`skills/${item.name}`)
    assert.equal(await realpath(skill.resourceBase.path),base)
    const file = await readFile(resolve(base,'SKILL.md'),'utf8')
    assert.equal(skill.content,file.split(/^---\r?$/m).slice(2).join('---').trim())
    assert.match(skill.content,/^# /)
    const visited = new Set()
    async function checkReferences(path, content) {
      if (visited.has(path)) return
      visited.add(path)
      for (const [, link] of content.matchAll(/\]\((?!https?:|#)([^)]+)\)/g)) {
        const target = await realpath(resolve(dirname(path), link.split('#')[0]))
        assert.ok(target.startsWith(base+sep), `Reference escapes skill: ${link}`)
        if (target.endsWith('.md')) await checkReferences(target, await readFile(target,'utf8'))
      }
    }
    await checkReferences(resolve(base,'SKILL.md'),skill.content)
  }
  assert.equal(BUNDLED_SKILL_RANK,600)
})

test('reject invalid module names, ambiguous paths and non-boolean values', () => {
  for (const modules of [{quality:'off'}, {quality:null}, {'craftwise-frontend':false}]) {
    assert.throws(() => plugin.Config({modules}))
    assert.throws(() => plugin.Config({projects:{[resolve('.')]:modules}}))
  }
  for(const config of [{projects:{relative:{}}},{projects:{[resolve('.')]:{},[resolve('.')+'/.']:{}}}]) {
    assert.throws(()=>plugin.apply(new Context(),plugin.Config(config)),/Craftwise/)
  }
})
