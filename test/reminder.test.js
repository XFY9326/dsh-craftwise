import assert from 'node:assert/strict'
import test from 'node:test'
import { resolve } from 'node:path'
import { readdir } from 'node:fs/promises'
import { Context } from '@deepseek-ai/cordis'
import { scopeTarget } from '@deepseek-ai/dsh-scope'
import { ArraySessionData, SessionDataService } from '@deepseek-ai/dsh-session-data'
import Projections from '@deepseek-ai/dsh-session-projection'
import Prompt from '@deepseek-ai/dsh-system-prompt'
import Skills from '@deepseek-ai/dsh-skill'
import Tools from '@deepseek-ai/dsh-tools'
import * as Native from '@deepseek-ai/dsh-tool-registry-native'
import * as NativeSkill from '@deepseek-ai/dsh-tool-skill'
import Agents from '@deepseek-ai/dsh-agent'
import { AgentLoop } from '@deepseek-ai/dsh-agent-loop'
import Sessions from '@deepseek-ai/dsh-session-store'
import Llm, { LlmAdapter, createUserMessage } from '@deepseek-ai/dsh-llm'
import * as plugin from '@xfy9326/dsh-craftwise'

test('skill reminder interval defaults to 40 and accepts nonnegative integers', () => {
  assert.equal(plugin.Config({}).skillReminderInterval.get(), 40)
  for (const value of [0, 1, 40])
    assert.equal(plugin.Config({ skillReminderInterval: value }).skillReminderInterval.get(), value)
  for (const value of [-1, 0.5, '2']) assert.throws(() => plugin.Config({ skillReminderInterval: value }))
})

const fixtureMessage = kind => ({
  id: `fixture-${kind}`,
  role: 'user',
  source: { kind },
  content: [{ type: 'text', text: 'fixture' }]
})
const reminders = decision => decision.messages.filter(message => message.source.kind === 'craftwise-skill-reminder')

async function reminderHost({ interval = 2, modules = {}, projects = {} } = {}) {
  const ctx = new Context()
  for (const service of [SessionDataService, Projections, Prompt, Skills, Tools, Native]) await ctx.plugin(service, {})
  const tool = {
    name: 'skill',
    description: 'Fixture skill tool',
    parameters: { type: 'object', properties: {} },
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
    async execute() {
      return 'loaded'
    }
  }
  const toolFiber = await ctx.plugin({
    name: 'fixture-skill-tool',
    inject: ['tools'],
    apply(child) {
      child.tools.register(tool)
    }
  })
  const refs = { interval, modules, projects }
  await ctx.plugin({
    name: 'fixture-working-directory',
    apply(child) {
      child.provide('workingDirectory', { get: session => session.cwd, host: session => session.host })
    }
  })
  const fiber = await ctx.plugin({
    name: 'reminder-fixture',
    inject: ['skills', 'systemPrompt'],
    apply(child) {
      plugin.apply(child, {
        skillReminderInterval: { get: () => refs.interval },
        modules: { get: () => refs.modules },
        projects: { get: () => refs.projects }
      })
    }
  })
  const agent = (id, cwd = resolve('reminder-project')) => ({
    id,
    session: {
      id,
      cwd,
      readonlyView() {
        return this
      },
      snapshotEvents() {
        return []
      }
    }
  })
  let seq = 0
  const positions = new Map()
  const start = (a, position = (positions.get(a.id) ?? 0) + 1) => {
    positions.set(a.id, position)
    ctx.emit(scopeTarget(a, a), 'agent/assistant-stream', {
      agent: a,
      frame: { type: 'start', turn: 1, step: position, attemptId: `attempt-${seq++}`, revision: seq }
    })
  }
  const commit = (a, message) =>
    ctx.emit('session/event', a.session, { type: 'user/message', data: message, surfaceOp: 'append', seq: 0 })
  const step = (a, messages = [fixtureMessage('runtime-context')], next = undefined) =>
    ctx.waterfall(
      scopeTarget(a, a),
      'agent/pre-step',
      { agent: a, messages, signal: new AbortController().signal },
      next ?? (() => Promise.resolve({ kind: 'enter', messages }))
    )
  return { ctx, fiber, toolFiber, refs, agent, start, commit, step }
}

test('Cordis pre-step reminders respect interval, user resets, isolation and empty terminal decisions', async () => {
  const h = await reminderHost()
  const a = h.agent('agent-a'),
    b = h.agent('agent-b')
  assert.equal(reminders(await h.step(a)).length, 0)
  h.start(a)
  assert.equal(reminders(await h.step(a)).length, 0)
  h.start(a)
  assert.equal(reminders(await h.step(b)).length, 0)
  assert.equal(reminders(await h.step(a, [])).length, 0)
  let decision = await h.step(a)
  assert.equal(reminders(decision).length, 1)
  h.commit(a, reminders(decision)[0])
  h.start(a)
  const user = fixtureMessage('user')
  assert.equal(reminders(await h.step(a, [user])).length, 0)
  h.commit(a, user)
  assert.equal(reminders(await h.step(a)).length, 0)
  h.start(a)
  assert.equal(reminders(await h.step(a)).length, 0)
  h.start(a)
  assert.equal(reminders(await h.step(a)).length, 1)
  await h.fiber.dispose()
})

test('Cordis pre-step observes native catalog, config changes and tool removal', async () => {
  const h = await reminderHost({ interval: 1 })
  const a = h.agent('agent-a')
  await h.step(a)
  h.start(a)
  const catalog = { ...fixtureMessage('skill-catalog'), source: { kind: 'skill-catalog', form: 'catalog' } }
  assert.equal(reminders(await h.step(a, [catalog])).length, 0)
  h.commit(a, catalog)
  h.start(a)
  h.refs.interval = 0
  assert.equal(reminders(await h.step(a)).length, 0)
  h.refs.interval = 1
  const decision = await h.step(a)
  assert.equal(reminders(decision).length, 1)
  h.commit(a, reminders(decision)[0])
  h.start(a)
  await h.toolFiber.dispose()
  assert.equal(reminders(await h.step(a)).length, 0)
  await h.fiber.dispose()
  assert.equal(reminders(await h.step(a)).length, 0)
})

test('project switches follow current local directory and ignore local overrides on a remote host', async () => {
  const allDisabled = Object.fromEntries(
    (await readdir('skills')).map(name => [
      name === 'using-craftwise' ? 'using' : name.slice('craftwise-'.length),
      false
    ])
  )
  const root = resolve('enabled-project')
  const h = await reminderHost({ interval: 1, modules: allDisabled, projects: { [root]: { quality: true } } })
  const a = h.agent('directory', resolve('disabled-project'))
  await h.step(a)
  h.start(a)
  assert.equal(reminders(await h.step(a)).length, 0)
  a.session.cwd = resolve(root, 'child')
  assert.equal(reminders(await h.step(a)).length, 1)
  a.session.host = { id: 'remote', cwd: root }
  assert.equal(reminders(await h.step(a)).length, 0)
  a.session.host = undefined
  h.refs.projects = { [root]: { quality: false } }
  assert.equal(reminders(await h.step(a)).length, 0)
  await h.fiber.dispose()
})

test('native catalog injected by another waterfall listener prevents duplicate reminders', async () => {
  const h = await reminderHost({ interval: 1 })
  const a = h.agent('native-catalog')
  await h.step(a)
  h.start(a)
  const native = await h.ctx.plugin({
    name: 'native-catalog-fixture',
    apply(child) {
      child.on('agent/pre-step', async (_payload, next) => {
        const result = await next()
        return {
          ...result,
          messages: [
            ...result.messages,
            { ...fixtureMessage('skill-catalog'), source: { kind: 'skill-catalog', form: 'catalog' } }
          ]
        }
      })
    }
  })
  const result = await h.step(a)
  assert.equal(reminders(result).length, 0)
  assert.equal(result.messages.filter(message => message.source.kind === 'skill-catalog').length, 1)
  await native.dispose()
  assert.equal(reminders(await h.step(a)).length, 1)
  await h.fiber.dispose()
})

test('only started model steps count; retries and rejected or unstarted proposals do not', async () => {
  const h = await reminderHost({ interval: 2 })
  const a = h.agent('retry')
  await h.step(a)
  h.start(a, 1)
  h.start(a, 1)
  assert.equal(reminders(await h.step(a)).length, 0)
  assert.deepEqual(await h.step(a, [], () => Promise.resolve({ kind: 'reject' })), { kind: 'reject' })
  assert.equal(reminders(await h.step(a)).length, 0)
  h.start(a, 2)
  assert.equal(reminders(await h.step(a)).length, 1)
  await h.fiber.dispose()
})

test('real AgentLoop retries one step without advancing the reminder or extending turns', async () => {
  const ctx = new Context()
  class MemoryData extends SessionDataService {
    async createData(header) {
      return new ArraySessionData({ header, inheritedEventCount: 0, events: [] }, this)
    }
  }
  for (const service of [MemoryData, Projections, Prompt, Skills, Sessions, Agents, Llm, Tools, Native, AgentLoop])
    await ctx.plugin(service, {})
  const calls = []
  class Adapter extends LlmAdapter {
    providerInfo(provider) {
      return { id: provider, name: provider }
    }
    async *stream(options) {
      calls.push(options)
      if (calls.length === 2) {
        yield { type: 'finish', reason: { kind: 'error', failure: { code: 'RATE_LIMIT', message: 'retry fixture' } } }
        return
      }
      yield { type: 'block-start', index: 0, blockType: 'text' }
      yield { type: 'text-delta', index: 0, text: 'done' }
      yield { type: 'block-end', index: 0, block: { type: 'text', text: 'done' } }
      yield { type: 'finish', reason: { kind: 'stop' } }
    }
  }
  ctx.llm.registerAdapter(['fixture'], new Adapter())
  await ctx.plugin({
    name: 'loop-fixtures',
    apply(child) {
      child.provide('workingDirectory', {
        get: () => resolve('reminder-project'),
        ensure: async () => resolve('reminder-project'),
        host: () => undefined
      })
    }
  })
  // DSH 0.4.0-alpha.1 asks for a decision on every request finish, not only errors.
  ctx.on('agent/request-finish', async ({ reason }, next) => (reason.kind === 'error' ? { kind: 'retry' } : next()))
  ctx.on('agent/request-error', async () => ({ kind: 'retry' }))
  await ctx.plugin(NativeSkill, {})
  const fiber = await ctx.plugin(plugin, { skillReminderInterval: 3 })
  const handle = await ctx.agents.create({
    sessionId: 'reminder-loop',
    agentOptions: { provider: 'fixture', model: 'fixture' }
  })
  handle.agent.followup(createUserMessage({ content: [{ type: 'text', text: 'hello' }], source: { kind: 'user' } }))
  await handle.agent.whenIdle()
  assert.equal(calls.length, 1)
  handle.agent.followup(
    createUserMessage({ content: [{ type: 'text', text: 'continue' }], source: { kind: 'fixture' } })
  )
  await handle.agent.whenIdle()
  assert.equal(calls.length, 3)
  handle.agent.followup(
    createUserMessage({ content: [{ type: 'text', text: 'continue again' }], source: { kind: 'fixture' } })
  )
  await handle.agent.whenIdle()
  assert.equal(calls.length, 4)
  let events = handle.agent.session.snapshotEvents()
  assert.equal(
    events.filter(event => event.type === 'user/message' && event.data.source.kind === 'craftwise-skill-reminder')
      .length,
    0
  )
  handle.agent.followup(
    createUserMessage({ content: [{ type: 'text', text: 'continue once more' }], source: { kind: 'fixture' } })
  )
  await handle.agent.whenIdle()
  assert.equal(calls.length, 5)
  events = handle.agent.session.snapshotEvents()
  assert.equal(events.filter(event => event.type === 'step/start').length, 4)
  assert.equal(events.filter(event => event.type === 'assistant/attempt').length, 1)
  assert.equal(
    events.filter(event => event.type === 'user/message' && event.data.source.kind === 'skill-catalog').length,
    1
  )
  assert.equal(
    events.filter(event => event.type === 'user/message' && event.data.source.kind === 'craftwise-skill-reminder')
      .length,
    1
  )
  await handle.dispose()
  await fiber.dispose()
})
