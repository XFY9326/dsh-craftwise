import { domains, type ModuleId } from './modules.js'

export type SwitchState = 'inherit' | 'on' | 'off'

export interface ConfigSnapshot {
  status: 'loading' | 'ready' | 'unavailable'
  value?: unknown
  revision?: number
  writable: boolean
}

export type SettingsChange = { op: 'set'; path: string[]; value: boolean | number | StoredProjects }

interface ProjectDraft {
  cwd: string
  flags: Record<ModuleId, SwitchState>
  added: boolean
}

export interface SettingsDraft {
  skillReminderInterval: number
  modules: Record<ModuleId, boolean>
  projects: ProjectDraft[]
}

type Layer = Record<string, unknown>
type StoredFlags = Partial<Record<ModuleId, boolean>>
type StoredProjects = Record<string, StoredFlags>

function record(value: unknown): Layer {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Layer) : {}
}

function flags(value: unknown): Partial<Record<ModuleId, boolean>> {
  const source = record(value)
  const result: StoredFlags = {}
  for (const id of domains) {
    const enabled = source[id]
    if (typeof enabled === 'boolean') result[id] = enabled
  }
  return result
}

function switches(value: unknown): Record<ModuleId, SwitchState> {
  const source = flags(value)
  const result = Object.fromEntries(domains.map(id => [id, 'inherit'])) as Record<ModuleId, SwitchState>
  for (const id of domains) {
    if (source[id] !== undefined) result[id] = source[id] ? 'on' : 'off'
  }
  return result
}

function globalModules(value: Layer): Record<ModuleId, boolean> {
  const source = flags(value.modules)
  return Object.fromEntries(domains.map(id => [id, source[id] ?? true])) as Record<ModuleId, boolean>
}

function storedProjects(value: Layer): StoredProjects {
  const result: StoredProjects = {}
  for (const [cwd, raw] of Object.entries(record(value.projects))) {
    const projectFlags = flags(raw)
    if (Object.keys(projectFlags).length > 0) result[cwd] = projectFlags
  }
  return result
}

/** The value a new draft reads: the plugin's effective configuration. */
function sourceState(snapshot: ConfigSnapshot): SettingsDraft {
  const value = record(snapshot.value)
  const projects = Object.entries(storedProjects(value))
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([cwd, projectFlags]) => ({ cwd, flags: switches(projectFlags), added: false }))
  const interval = value.skillReminderInterval
  return {
    skillReminderInterval: typeof interval === 'number' ? interval : 40,
    modules: globalModules(value),
    projects
  }
}

export function createDraft(snapshot: ConfigSnapshot): SettingsDraft {
  const state = sourceState(snapshot)
  return {
    skillReminderInterval: state.skillReminderInterval,
    modules: { ...state.modules },
    projects: state.projects.map(project => ({ ...project, flags: { ...project.flags } }))
  }
}

export function addProject(draft: SettingsDraft, snapshot: ConfigSnapshot, cwd: string): SettingsDraft {
  const existing = sourceState(snapshot).projects.find(project => project.cwd === cwd)
  return {
    ...draft,
    projects: [...draft.projects, { cwd, flags: existing ? { ...existing.flags } : switches(undefined), added: true }]
  }
}

export function setProjectFlag(draft: SettingsDraft, cwd: string, id: ModuleId, state: SwitchState): SettingsDraft {
  return {
    ...draft,
    projects: draft.projects.map(project =>
      project.cwd === cwd ? { ...project, flags: { ...project.flags, [id]: state } } : project
    )
  }
}

export function removeProject(draft: SettingsDraft, cwd: string): SettingsDraft {
  return { ...draft, projects: draft.projects.filter(project => project.cwd !== cwd) }
}

export function setGlobalFlag(draft: SettingsDraft, id: ModuleId, enabled: boolean): SettingsDraft {
  return { ...draft, modules: { ...draft.modules, [id]: enabled } }
}

/**
 * Write only effective changes. Project flags are one map in the Host's
 * current layer, so its replacement carries every remaining explicit flag;
 * `unset` is avoided because the Host resolves it against the lower layer.
 */
export function buildChanges(draft: SettingsDraft, snapshot: ConfigSnapshot): SettingsChange[] {
  const value = record(snapshot.value)
  const initialModules = globalModules(value)
  const initialProjects = storedProjects(value)
  const changes: SettingsChange[] = []
  if (draft.skillReminderInterval !== sourceState(snapshot).skillReminderInterval) {
    changes.push({ op: 'set', path: ['skillReminderInterval'], value: draft.skillReminderInterval })
  }
  for (const id of domains) {
    if (draft.modules[id] !== initialModules[id]) {
      changes.push({ op: 'set', path: ['modules', id], value: draft.modules[id] })
    }
  }
  const projects: StoredProjects = {}
  for (const project of draft.projects) {
    const stored: StoredFlags = {}
    for (const id of domains) {
      if (project.flags[id] === 'on') stored[id] = true
      else if (project.flags[id] === 'off') stored[id] = false
    }
    if (Object.keys(stored).length > 0) projects[project.cwd] = stored
  }
  if (!sameProjects(projects, initialProjects)) changes.push({ op: 'set', path: ['projects'], value: projects })
  return changes
}

function sameProjects(left: StoredProjects, right: StoredProjects): boolean {
  const keys = Object.keys(left)
  return (
    keys.length === Object.keys(right).length &&
    keys.every(cwd => Object.hasOwn(right, cwd) && sameFlags(left[cwd], right[cwd]))
  )
}

function sameFlags(left: StoredFlags, right: StoredFlags): boolean {
  return domains.every(id => left[id] === right[id])
}
