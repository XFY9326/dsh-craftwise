import { normalizeDirectory } from './paths.js'

export interface WorkspaceOption {
  path: string
  title: string
}

/** Workspace rows not already present as project overrides, in Host order. */
export function availableWorkspaceOptions(
  projects: readonly string[],
  workspaces: readonly WorkspaceOption[]
): WorkspaceOption[] {
  return workspaces.filter(
    workspace => !projects.some(project => normalizeDirectory(project) === normalizeDirectory(workspace.path))
  )
}

export function workspaceOptionLabel(workspace: WorkspaceOption): string {
  return workspace.title && workspace.title !== workspace.path
    ? `${workspace.title} — ${workspace.path}`
    : workspace.path
}
