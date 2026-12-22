import { randomUUID } from 'node:crypto'
import type { Context } from '@deepseek-ai/cordis'

interface Agent {
  readonly id: string
  readonly session: object
}
interface Location {
  readonly cwd?: string
  readonly host?: string
}
interface Message {
  readonly id: string
  readonly role: 'user'
  readonly source: { readonly kind: string; readonly form?: string }
  readonly content: readonly { readonly type: 'text'; readonly text: string }[]
}
type Decision = { kind: 'reject' } | { kind: 'enter'; messages: Message[]; startsRequestSeries?: true }
interface ReminderContext {
  on(
    event: 'agent/pre-step',
    listener: (payload: { agent: Agent; signal: AbortSignal }, next: () => Promise<Decision>) => Promise<Decision>,
    options: { prepend: true }
  ): () => void
  on(
    event: 'session/event',
    listener: (session: { id: string }, event: { type: string; data?: unknown; surfaceOp?: unknown }) => void
  ): () => void
  on(
    event: 'agent/assistant-stream',
    listener: (payload: { agent: Agent; frame: { type: string; turn?: number; step?: number } }) => void
  ): () => void
  on(event: 'agent/disposed', listener: (payload: { agent: Agent }) => void): () => void
  get(name: 'tools'): { get(name: string, scope: Agent): unknown } | undefined
  get(name: 'workingDirectory'):
    | {
        get(session: object): string
        host(session: object): { id: string; cwd: string } | undefined
      }
    | undefined
}

const reminder = '主动判断当前工作是否需要加载相关可用 Skill；已加载且仍适用的直接复用，无需重复读取。'

/** Count model steps once, not pre-step proposals or model retry calls. */
export function registerSkillReminder(
  ctx: Context,
  interval: { get(): number },
  enabled: (location: Location) => boolean
): void {
  const host = ctx as unknown as ReminderContext
  const steps = new Map<string, { count: number; turn?: number; step?: number }>()
  host.on('agent/assistant-stream', ({ agent, frame }) => {
    const state = steps.get(agent.id)
    if (!state || frame.type !== 'start' || frame.turn === undefined || frame.step === undefined) return
    if (state.turn !== frame.turn || state.step !== frame.step) {
      state.count++
      state.turn = frame.turn
      state.step = frame.step
    }
  })
  host.on('session/event', (session, event) => {
    const state = steps.get(session.id)
    if (state && event.type === 'user/message' && event.surfaceOp === 'append') {
      const source = (event.data as Message | undefined)?.source
      if (
        source &&
        (source.kind === 'user' ||
          source.kind === 'craftwise-skill-reminder' ||
          (source.kind === 'skill-catalog' && source.form === 'catalog'))
      )
        state.count = 0
    }
  })
  host.on('agent/disposed', ({ agent }) => {
    steps.delete(agent.id)
  })
  host.on(
    'agent/pre-step',
    async ({ agent, signal }, next) => {
      let state = steps.get(agent.id)
      if (!state) steps.set(agent.id, (state = { count: 0 }))
      const decision = await next()
      if (decision.kind === 'reject' || steps.get(agent.id) !== state) return decision
      const messages = decision.messages
      if (
        messages.some(
          message =>
            message.source.kind === 'user' ||
            (message.source.kind === 'skill-catalog' && message.source.form === 'catalog')
        )
      ) {
        return decision
      }
      const every = interval.get()
      // An empty decision may be the loop's end check. Never turn it into work.
      if (messages.length === 0 || every === 0 || state.count < every) return decision
      // PTC roots expose only their program entry here, not its bindings. Fail closed.
      try {
        const tools = host.get('tools')
        if (!tools || !tools.get('skill', agent)) return decision
        const directory = host.get('workingDirectory')
        if (!directory) return decision
        const remote = directory.host(agent.session)
        const location =
          remote === undefined ? { cwd: directory.get(agent.session) } : { cwd: remote.cwd, host: remote.id }
        if (!enabled(location)) return decision
      } catch {
        // A missing or unloaded registry cannot establish tool availability.
        return decision
      }
      signal.throwIfAborted()
      return {
        ...decision,
        messages: [
          ...messages,
          {
            id: randomUUID(),
            role: 'user',
            source: { kind: 'craftwise-skill-reminder' },
            content: [{ type: 'text', text: `<system-reminder>${reminder}</system-reminder>` }]
          }
        ]
      }
    },
    { prepend: true }
  )
}
