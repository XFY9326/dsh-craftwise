import { domains, type ModuleId } from './modules.js'

export type SwitchState = 'inherit' | 'on' | 'off'

export interface ConfigSnapshot {
  status: 'loading' | 'ready' | 'unavailable'
  value?: unknown
  base?: unknown
  user?: unknown
  revision?: number
  writable: boolean
}

export type SettingsChange =
  | { op: 'set'; path: string[]; value: boolean }
  | { op: 'unset'; path: string[] }

export interface ProjectDraft {
  cwd: string
  flags: Record<ModuleId, SwitchState>
  added: boolean
}

export interface SettingsDraft {
  modules: Record<ModuleId, boolean>
  projects: ProjectDraft[]
}

type Layer = Record<string, unknown>

function record(value: unknown): Layer {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Layer : {}
}

function flags(value: unknown): Partial<Record<ModuleId, boolean>> {
  const source = record(value)
  const result: Partial<Record<ModuleId, boolean>> = {}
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

function projectMaps(snapshot: ConfigSnapshot) {
  const value = record(snapshot.value)
  const user = record(snapshot.user)
  const base = record(snapshot.base)
  return {
    value: record(value.projects),
    user: record(user.projects),
    base: record(base.projects),
  }
}

/** The value a new draft reads: effective global switches, current-layer project overrides. */
export function sourceState(snapshot: ConfigSnapshot): SettingsDraft {
  const value = record(snapshot.value)
  const globalFlags = flags(value.modules)
  const modules = Object.fromEntries(domains.map(id => [id, globalFlags[id] ?? true])) as Record<ModuleId, boolean>
  const maps = projectMaps(snapshot)
  const paths = new Set<string>()
  for (const layer of [maps.value, maps.user, maps.base]) {
    for (const cwd of Object.keys(layer)) {
      if (Object.values(flags(layer[cwd])).some(enabled => enabled !== undefined)) paths.add(cwd)
    }
  }
  const projects = [...paths].sort().map(cwd => ({
    cwd,
    flags: switches(maps.user[cwd]),
    added: false,
  }))
  return { modules, projects }
}

export function createDraft(snapshot: ConfigSnapshot): SettingsDraft {
  const state = sourceState(snapshot)
  return {
    modules: { ...state.modules },
    projects: state.projects.map(project => ({ ...project, flags: { ...project.flags } })),
  }
}

export function hasUserProject(snapshot: ConfigSnapshot, cwd: string): boolean {
  const projects = projectMaps(snapshot).user
  return Object.hasOwn(projects, cwd)
}

export function addProject(draft: SettingsDraft, snapshot: ConfigSnapshot, cwd: string): SettingsDraft {
  const existing = sourceState(snapshot).projects.find(project => project.cwd === cwd)
  return {
    ...draft,
    projects: [
      ...draft.projects,
      { cwd, flags: existing ? { ...existing.flags } : switches(undefined), added: true },
    ],
  }
}

export function setProjectFlag(draft: SettingsDraft, cwd: string, id: ModuleId, state: SwitchState): SettingsDraft {
  return {
    ...draft,
    projects: draft.projects.map(project => project.cwd === cwd
      ? { ...project, flags: { ...project.flags, [id]: state } }
      : project),
  }
}

export function removeProject(draft: SettingsDraft, cwd: string): SettingsDraft {
  return { ...draft, projects: draft.projects.filter(project => project.cwd !== cwd) }
}

export function setGlobalFlag(draft: SettingsDraft, id: ModuleId, enabled: boolean): SettingsDraft {
  return { ...draft, modules: { ...draft.modules, [id]: enabled } }
}

/** Write only what changed; inherited project entries and untouched layers are never restated. */
export function buildChanges(draft: SettingsDraft, snapshot: ConfigSnapshot): SettingsChange[] {
  const initial = sourceState(snapshot)
  const maps = projectMaps(snapshot)
  const changes: SettingsChange[] = []
  for (const id of domains) {
    if (draft.modules[id] !== initial.modules[id]) {
      changes.push({ op: 'set', path: ['modules', id], value: draft.modules[id] })
    }
  }
  const current = new Map(draft.projects.map(project => [project.cwd, project]))
  for (const project of draft.projects) {
    const before = switches(maps.user[project.cwd])
    const allInherit = domains.every(id => project.flags[id] === 'inherit')
    if (allInherit && hasUserProject(snapshot, project.cwd)) {
      changes.push({ op: 'unset', path: ['projects', project.cwd] })
      continue
    }
    for (const id of domains) {
      if (project.flags[id] === before[id]) continue
      if (project.flags[id] === 'inherit') {
        changes.push({ op: 'unset', path: ['projects', project.cwd, id] })
      } else {
        changes.push({ op: 'set', path: ['projects', project.cwd, id], value: project.flags[id] === 'on' })
      }
    }
  }
  for (const project of initial.projects) {
    if (!current.has(project.cwd) && hasUserProject(snapshot, project.cwd)) {
      changes.push({ op: 'unset', path: ['projects', project.cwd] })
    }
  }
  return changes
}
