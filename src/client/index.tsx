/** Craftwise settings: global skill switches and explicit project overrides. */

import type * as ReactModule from 'react'
import icon from '../../icon.svg'
import { domains, skillName, type ModuleId } from '../modules'
import { parseProjectDirectory, normalizeDirectory } from '../paths'
import { addProject, buildChanges, createDraft, removeProject, setGlobalFlag, setProjectFlag } from '../settings-model'
import type { ConfigSnapshot, SettingsChange, SettingsDraft, SwitchState } from '../settings-model'
import { availableWorkspaceOptions, workspaceOptionLabel, type WorkspaceOption } from '../workspace-options'
import { en, zh } from './locales'

declare function require(id: string): unknown
const React = require('react') as typeof ReactModule

const NS = 'craftwise.settings'
const ENTRY = 'dsh-craftwise'
const SECTION = 'craftwise'

function CraftwiseIcon({ size }: { size: number }) {
  return <img src={icon} width={size} height={size} alt="" aria-hidden="true" />
}

interface ConfigForm {
  mutate(ops: readonly SettingsChange[], expectedRevision?: number): Promise<boolean>
}

interface NamespaceView {
  ns: string
  value: unknown
  revision: number
}

interface SettingsDescribeView {
  namespaces: readonly NamespaceView[]
  writable: boolean
}

interface MirrorSnapshot {
  status: 'idle' | 'loading' | 'ready'
  view?: SettingsDescribeView
  error: string | null
}

interface SettingsDescribeFace {
  getSnapshot(): MirrorSnapshot
  subscribe(listener: () => void): () => void
  ensure(): Promise<void>
}

interface WorkspaceSnapshot {
  items: readonly WorkspaceOption[]
  phase: 'pending' | 'ready'
}

type UseWorkspaces = <S>(selector: (snapshot: WorkspaceSnapshot) => S) => S

interface ClientContext {
  locale: {
    register(ns: string, dictionaries: Record<string, Record<string, string>>): () => void
    bind(ns: string): (key: string) => string
  }
  slots: {
    inject(name: string, register: () => () => void): () => void
    register(options: Record<string, unknown>, component: unknown): () => void
  }
  configForms: {
    get(ns: string): ConfigForm
    describe(): SettingsDescribeFace
    whileServed(namespaces: readonly string[], register: (served: ReadonlySet<string>) => () => void): () => void
  }
  effect(dispose: () => void, label?: string): void
}

interface CraftwiseSettingsProps {
  t: (key: string) => string
  form: ConfigForm
  mirror: SettingsDescribeFace
  useWorkspaces?: UseWorkspaces
}

const CSS = `
.craftwise-settings {
  display: flex;
  flex-direction: column;
  gap: 24px;
  max-width: 720px;
  color: var(--dsw-alias-label-primary);
}
.craftwise-header {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.craftwise-title {
  margin: 0;
  font-size: 16px;
  font-weight: 500;
  line-height: 24px;
}
.craftwise-description {
  margin: 0;
  color: var(--dsw-alias-label-tertiary);
  font-size: 14px;
  line-height: 22px;
}
.craftwise-hint,
.craftwise-note,
.craftwise-project-note,
.craftwise-status {
  margin: 0;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  line-height: 18px;
}
.craftwise-group {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.craftwise-group-title {
  margin: 0;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  font-weight: 500;
  line-height: 18px;
}
.craftwise-card {
  box-sizing: border-box;
  padding: 0 16px;
  border: 0.5px solid var(--dsw-alias-settings-card-stroke);
  border-radius: var(--dsw-radius-xl);
  background: var(--dsw-alias-settings-card-fill);
}
.craftwise-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 16px 0;
}
.craftwise-row + .craftwise-row {
  border-top: 0.5px solid var(--dsw-alias-border-l2);
}
.craftwise-row-text,
.craftwise-project-head-text,
.craftwise-switch-wrap {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.craftwise-row-name {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 14px;
  line-height: 22px;
}
.craftwise-skill {
  color: var(--dsw-alias-label-tertiary);
  font-family: var(--dsw-font-markdown-code-font-family, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 11px;
  line-height: 18px;
}
.craftwise-row-hint {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}
.craftwise-switch {
  box-sizing: border-box;
  position: relative;
  flex: 0 0 auto;
  width: 36px;
  height: 20px;
  padding: 2px;
  border: 0;
  border-radius: 999px;
  corner-shape: round;
  background: var(--dsw-alias-border-l3);
  cursor: pointer;
}
.craftwise-switch[aria-checked='true'] {
  background: var(--dsw-alias-brand-primary);
}
.craftwise-switch:disabled {
  cursor: default;
  opacity: 0.5;
}
.craftwise-switch:focus-visible,
.craftwise-button:focus-visible {
  outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
.craftwise-thumb {
  display: block;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  corner-shape: round;
  background: var(--dsw-alias-label-primary-foreground);
  transition: transform 120ms ease;
}
.craftwise-switch[aria-checked='false'] .craftwise-thumb {
  background: var(--dsw-alias-switch-thumb);
}
.craftwise-switch[aria-checked='true'] .craftwise-thumb {
  transform: translateX(16px);
}
.craftwise-projects {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.craftwise-project-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 0;
  border-bottom: 0.5px solid var(--dsw-alias-border-l2);
}
.craftwise-project-path {
  white-space: break-spaces;
  overflow-wrap: anywhere;
  font-family: var(--dsw-font-markdown-code-font-family, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 12px;
  line-height: 18px;
}
.craftwise-flags {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 4px 16px;
  padding: 10px 0 14px;
}
.craftwise-flag {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 36px;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
.craftwise-flag > span {
  font-weight: 500;
}
.craftwise-select {
  box-sizing: border-box;
  flex: 0 0 auto;
  height: 32px;
  min-width: 96px;
  max-width: 100%;
  padding: 0 32px 0 10px;
  border: 0.5px solid var(--dsw-alias-border-l4);
  border-radius: var(--dsw-radius-md);
  appearance: none;
  background-color: var(--dsw-alias-bg-layer-1);
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none'%3E%3Cpath d='M3 4.5L6 7.5L9 4.5' stroke='%2381858C' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 10px center;
  background-size: 12px 12px;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 14px;
  font-weight: 400;
  line-height: 22px;
  cursor: pointer;
}
.craftwise-select:focus {
  outline: none;
  border-color: var(--dsw-alias-state-business-primary);
}
.craftwise-select:disabled {
  cursor: default;
  opacity: 0.6;
}
.craftwise-select option {
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-layer-3);
}
.craftwise-picker {
  box-sizing: border-box;
  flex: 1 1 240px;
  min-width: 200px;
  height: 32px;
}
.craftwise-add {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.craftwise-input {
  box-sizing: border-box;
  flex: 1 1 220px;
  min-width: 180px;
  height: 32px;
  padding: 0 10px;
  border: 0.5px solid var(--dsw-alias-border-l4);
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 14px;
  line-height: 22px;
}
.craftwise-input::placeholder {
  color: var(--dsw-alias-label-tertiary);
}
.craftwise-input:focus {
  outline: none;
  border-color: var(--dsw-alias-state-business-primary);
}
.craftwise-input:disabled {
  cursor: default;
  opacity: 0.6;
}
.craftwise-button {
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 36px;
  padding: 0 14px;
  border: none;
  border-radius: var(--dsw-radius-md);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 14px;
  line-height: 22px;
  cursor: pointer;
}
.craftwise-button:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}
.craftwise-button-primary {
  background: var(--dsw-alias-button-primary-fill);
  color: var(--dsw-alias-label-primary-foreground);
}
.craftwise-button-outline {
  border: 0.5px solid transparent;
  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsh-button-outline-color, var(--dsw-alias-border-l3));
}
@media (hover: hover) {
  .craftwise-button-primary:hover:not(:disabled) {
    background: var(--dsw-alias-button-primary-hover);
  }
  .craftwise-button-outline:hover:not(:disabled),
  .craftwise-button-ghost:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover);
  }
}
.craftwise-button-ghost:active:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-active);
}
.craftwise-button-small {
  height: 28px;
  padding: 0 10px;
  border-radius: var(--dsw-radius-sm);
  font-size: 12px;
  line-height: 18px;
}
.craftwise-alert,
.craftwise-warning {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
}
.craftwise-alert {
  color: var(--dsw-alias-state-error-primary);
}
.craftwise-warning {
  color: var(--dsw-alias-label-tertiary);
}
.craftwise-conflict {
  color: var(--dsw-alias-state-warn-label);
}
.craftwise-footer {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.craftwise-status {
  flex: 1;
  min-width: 0;
}
.craftwise-actions {
  display: flex;
  gap: 8px;
}
@media (max-width: 520px) {
  .craftwise-row {
    align-items: flex-start;
  }
  .craftwise-flags {
    grid-template-columns: 1fr;
  }
}
`

function moduleLabel(t: (key: string) => string, id: ModuleId): string {
  return t(`m_${id}_name`)
}

function moduleHint(t: (key: string) => string, id: ModuleId): string {
  return t(`m_${id}_hint`)
}

// The Host validates project paths with a schema transform the browser cannot
// rehydrate. Read the shared settings mirror directly and use the config form
// only for its ordered, revision-fenced writes.
function readSnapshot(mirror: SettingsDescribeFace): ConfigSnapshot {
  const state = mirror.getSnapshot()
  if (state.status !== 'ready' || state.view === undefined) return { status: 'loading', writable: false }
  const view = state.view.namespaces.find(candidate => candidate.ns === ENTRY)
  if (view === undefined) return { status: 'unavailable', writable: state.view.writable }
  return {
    status: 'ready',
    value: view.value,
    revision: view.revision,
    writable: state.view.writable
  }
}

function WorkspacePickerSelect({
  t,
  useWorkspaces,
  disabled,
  projects,
  onPick
}: {
  t: (key: string) => string
  useWorkspaces: UseWorkspaces
  disabled: boolean
  projects: readonly string[]
  onPick: (cwd: string) => void
}) {
  // oxlint-disable-next-line react/hooks -- DSH slot hooks are bound framework props.
  const snapshot = useWorkspaces(value => value)
  const ready = snapshot.phase === 'ready'
  const options = ready ? availableWorkspaceOptions(projects, snapshot.items) : []
  const placeholder = !ready ? t('projectsLoading') : options.length === 0 ? t('noAvailableProjects') : t('pickProject')
  return (
    <select
      className="craftwise-select craftwise-picker"
      aria-label={t('pickProject')}
      disabled={disabled || !ready || options.length === 0}
      value=""
      onChange={event => {
        if (event.target.value !== '') onPick(event.target.value)
      }}
    >
      <option value="" disabled>
        {placeholder}
      </option>
      {options.map(workspace => (
        <option key={workspace.path} value={workspace.path}>
          {workspaceOptionLabel(workspace)}
        </option>
      ))}
    </select>
  )
}

function CraftwiseSettings({ t, form, mirror, useWorkspaces }: CraftwiseSettingsProps) {
  const [snapshot, setSnapshot] = React.useState<ConfigSnapshot>(() => readSnapshot(mirror))
  const [state, setState] = React.useState<{ draft: SettingsDraft; source: ConfigSnapshot } | null>(null)
  const [path, setPath] = React.useState('')
  const [addError, setAddError] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [saved, setSaved] = React.useState(false)
  const [saving, setSaving] = React.useState(false)

  React.useEffect(() => {
    setSnapshot(readSnapshot(mirror))
    void mirror.ensure()
    return mirror.subscribe(() => setSnapshot(readSnapshot(mirror)))
  }, [mirror])

  React.useEffect(() => {
    if (state === null && snapshot.status === 'ready') {
      setState({ draft: createDraft(snapshot), source: snapshot })
    }
  }, [snapshot, state])

  if (snapshot.status === 'unavailable') {
    return (
      <p className="craftwise-note" role="status">
        {t('unavailable')}
      </p>
    )
  }
  if (state === null) {
    return (
      <p className="craftwise-note" role="status">
        {t('loading')}
      </p>
    )
  }

  const { draft, source } = state
  const disabled = saving || !snapshot.writable
  const changes = buildChanges(draft, source)
  const dirty = changes.length > 0
  const conflict =
    source.revision !== undefined && snapshot.revision !== undefined && source.revision !== snapshot.revision

  function edit(next: SettingsDraft) {
    setState(previous => (previous === null ? previous : { ...previous, draft: next }))
    setError(null)
    setSaved(false)
  }

  function add() {
    const cwd = parseProjectDirectory(path)
    if (cwd === undefined) {
      setAddError(t('pathInvalid'))
      return
    }
    if (draft.projects.some(project => project.cwd === cwd)) {
      setAddError(t('pathDuplicate'))
      return
    }
    edit(addProject(draft, source, cwd))
    setPath('')
    setAddError(null)
  }

  function addExisting(workspacePath: string) {
    const cwd = normalizeDirectory(workspacePath)
    if (disabled || draft.projects.some(project => project.cwd === cwd)) return
    edit(addProject(draft, source, cwd))
    setAddError(null)
  }

  async function save() {
    if (!dirty || disabled) return
    setSaving(true)
    setError(null)
    try {
      const accepted = await form.mutate(changes, source.revision)
      if (!accepted) {
        setError(t('saveFailed'))
        return
      }
      const latest = readSnapshot(mirror)
      if (latest.status === 'ready') {
        setState({ draft: createDraft(latest), source: latest })
      }
      setSaved(true)
    } catch {
      setError(t('saveFailed'))
    } finally {
      setSaving(false)
    }
  }

  function discard() {
    const latest = readSnapshot(mirror)
    if (latest.status === 'ready') {
      setState({ draft: createDraft(latest), source: latest })
    }
    setPath('')
    setAddError(null)
    setError(null)
    setSaved(false)
  }

  return (
    <>
      <style>{CSS}</style>
      <div className="craftwise-settings">
        <header className="craftwise-header">
          <h2 className="craftwise-title">{t('title')}</h2>
          <p className="craftwise-description">{t('description')}</p>
        </header>

        {!snapshot.writable && <p className="craftwise-warning">{t('readOnly')}</p>}
        {conflict && (
          <p className="craftwise-warning craftwise-conflict" role="status">
            {t('conflict')}
          </p>
        )}
        <section className="craftwise-group" aria-labelledby="craftwise-reminder-title">
          <h3 className="craftwise-group-title" id="craftwise-reminder-title">
            {t('reminderTitle')}
          </h3>
          <p className="craftwise-hint">{t('reminderHint')}</p>
          <input
            className="craftwise-select"
            aria-label={t('reminderTitle')}
            type="number"
            min="0"
            step="1"
            disabled={disabled}
            value={draft.skillReminderInterval}
            onChange={event => {
              const value = event.target.value === '' ? 0 : event.target.valueAsNumber
              if (Number.isSafeInteger(value) && value >= 0) edit({ ...draft, skillReminderInterval: value })
            }}
          />
        </section>
        <section className="craftwise-group" aria-labelledby="craftwise-global-title">
          <h3 className="craftwise-group-title" id="craftwise-global-title">
            {t('globalTitle')}
          </h3>
          <p className="craftwise-hint">{t('globalHint')}</p>
          <div className="craftwise-card">
            {domains.map(id => (
              <div className="craftwise-row" key={id}>
                <div className="craftwise-row-text">
                  <div className="craftwise-row-name">
                    <span>{moduleLabel(t, id)}</span>
                    <span className="craftwise-skill">{skillName(id)}</span>
                  </div>
                  <div className="craftwise-row-hint">{moduleHint(t, id)}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draft.modules[id]}
                  aria-label={`${moduleLabel(t, id)} · ${t('globalTitle')}`}
                  className="craftwise-switch"
                  disabled={disabled}
                  onClick={() => edit(setGlobalFlag(draft, id, !draft.modules[id]))}
                >
                  <span className="craftwise-thumb" />
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="craftwise-group" aria-labelledby="craftwise-projects-title">
          <h3 className="craftwise-group-title" id="craftwise-projects-title">
            {t('projectsTitle')}
          </h3>
          <p className="craftwise-hint">{t('projectsHint')}</p>
          {draft.projects.length === 0 && <p className="craftwise-note">{t('noProjects')}</p>}
          <div className="craftwise-projects">
            {draft.projects.map(project => {
              const allInherit = domains.every(id => project.flags[id] === 'inherit')
              return (
                <div className="craftwise-card" key={project.cwd}>
                  <div className="craftwise-project-head">
                    <div className="craftwise-project-head-text">
                      <div className="craftwise-project-path">{project.cwd}</div>
                      {project.added && allInherit && (
                        <div className="craftwise-project-note">{t('projectEmptyHint')}</div>
                      )}
                    </div>
                    <button
                      type="button"
                      className="craftwise-button craftwise-button-ghost craftwise-button-small"
                      disabled={disabled}
                      onClick={() => edit(removeProject(draft, project.cwd))}
                    >
                      {t('remove')}
                    </button>
                  </div>
                  <div className="craftwise-flags">
                    {domains.map(id => (
                      <label className="craftwise-flag" key={id}>
                        <span>{moduleLabel(t, id)}</span>
                        <select
                          className="craftwise-select"
                          aria-label={`${moduleLabel(t, id)} · ${project.cwd}`}
                          disabled={disabled}
                          value={project.flags[id]}
                          onChange={event =>
                            edit(setProjectFlag(draft, project.cwd, id, event.target.value as SwitchState))
                          }
                        >
                          <option value="inherit">{t('inherit')}</option>
                          <option value="on">{t('on')}</option>
                          <option value="off">{t('off')}</option>
                        </select>
                      </label>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
          <div className="craftwise-add">
            {useWorkspaces !== undefined && (
              <WorkspacePickerSelect
                t={t}
                useWorkspaces={useWorkspaces}
                disabled={disabled}
                projects={draft.projects.map(project => project.cwd)}
                onPick={addExisting}
              />
            )}
            <input
              className="craftwise-input"
              type="text"
              aria-label={t('addProject')}
              placeholder={t('pathPlaceholder')}
              value={path}
              disabled={disabled}
              onChange={event => {
                setPath(event.target.value)
                setAddError(null)
              }}
              onKeyDown={event => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  add()
                }
              }}
            />
            <button
              type="button"
              className="craftwise-button craftwise-button-outline"
              disabled={disabled}
              onClick={add}
            >
              {t('add')}
            </button>
          </div>
          {addError !== null && (
            <p className="craftwise-alert" role="alert">
              {addError}
            </p>
          )}
        </section>

        {error !== null && (
          <p className="craftwise-alert" role="alert">
            {error}
          </p>
        )}
        <div className="craftwise-footer">
          <p className="craftwise-status" aria-live="polite">
            {dirty ? t('unsaved') : saved ? t('saved') : ''}
          </p>
          <div className="craftwise-actions">
            <button
              type="button"
              className="craftwise-button craftwise-button-outline"
              disabled={saving || (!dirty && !conflict)}
              onClick={discard}
            >
              {t('discard')}
            </button>
            <button
              type="button"
              className="craftwise-button craftwise-button-primary"
              disabled={disabled || !dirty}
              onClick={() => {
                void save()
              }}
            >
              {saving ? t('saving') : t('save')}
            </button>
          </div>
        </div>

        <p className="craftwise-note">{t('coreNote')}</p>
      </div>
    </>
  )
}

export const inject = ['slots', 'locale', 'configForms']

export function apply(ctx: ClientContext): void {
  const t = ctx.locale.bind(NS)
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'craftwise: locale')
  ctx.effect(
    () =>
      ctx.configForms.whileServed([ENTRY], () => {
        const form = ctx.configForms.get(ENTRY)
        const mirror = ctx.configForms.describe()
        const disposeSection = ctx.slots.inject('settings.section', () =>
          ctx.slots.register(
            {
              name: 'settings.section',
              id: SECTION,
              order: 30,
              label: () => t('title'),
              locale: NS,
              inject: () => ({ form, mirror })
            },
            CraftwiseSettings
          )
        )
        const disposeIcon = ctx.slots.inject('settings.section.icon', () =>
          ctx.slots.register({ name: 'settings.section.icon', id: SECTION }, CraftwiseIcon)
        )
        return () => {
          disposeIcon()
          disposeSection()
        }
      }),
    'craftwise: settings page'
  )
}
