'use client'

import { localRepo } from './localRepo'
import { httpRepo } from './httpRepo'
import type { Crud } from './repoTypes'
import type { Entity, Settings } from './types'

export { alive } from './repoTypes'
export type { Crud, NewOf } from './repoTypes'

/**
 * Repository layer.
 *
 * Components and hooks never touch a store directly — every read and write
 * goes through here, which is what makes swapping the backend a one-module
 * change rather than a rewrite.
 *
 * Two backends now live behind the same interface. Signed in, the server is
 * the record; signed out, the browser is. The mode is set once at startup from
 * the session, before any screen renders, and every method dispatches on it —
 * so no call site knows or cares which one it is talking to.
 */

export type BackendMode = 'local' | 'server'

let mode: BackendMode = 'local'
const modeListeners = new Set<(mode: BackendMode) => void>()

export function backendMode(): BackendMode {
  return mode
}

export function setBackendMode(next: BackendMode) {
  if (mode === next) return
  mode = next
  modeListeners.forEach((fn) => fn(next))
}

export function onBackendModeChange(fn: (mode: BackendMode) => void): () => void {
  modeListeners.add(fn)
  return () => modeListeners.delete(fn)
}

type Collections = {
  [K in keyof typeof localRepo as K extends 'settings' ? never : K]: (typeof localRepo)[K]
}

/** Forwards each method to whichever backend is active at call time. */
function dispatch<K extends keyof Collections>(name: K): Collections[K] {
  const pick = () => (mode === 'server' ? httpRepo : localRepo)[name] as Crud<Entity>
  const forwarder: Crud<Entity> = {
    all: () => pick().all(),
    allIncludingDeleted: () => pick().allIncludingDeleted(),
    get: (id: string) => pick().get(id),
    create: (data) => pick().create(data),
    createMany: (data) => pick().createMany(data),
    seedMissing: (rows) => pick().seedMissing(rows),
    update: (id: string, patch) => pick().update(id, patch),
    remove: (id: string) => pick().remove(id),
    restore: (id: string) => pick().restore(id),
    hardRemove: (id: string) => pick().hardRemove(id),
  }
  return forwarder as Collections[K]
}

const settings = {
  get: (): Promise<Settings> => (mode === 'server' ? httpRepo : localRepo).settings.get(),
  ensure: (): Promise<void> => (mode === 'server' ? httpRepo : localRepo).settings.ensure(),
  update: (patch: Partial<Omit<Settings, 'id'>>): Promise<Settings> =>
    (mode === 'server' ? httpRepo : localRepo).settings.update(patch),
}

export const repo = {
  tasks: dispatch('tasks'),
  taskCategories: dispatch('taskCategories'),
  taskCompletions: dispatch('taskCompletions'),
  taskComments: dispatch('taskComments'),
  taskAttachments: dispatch('taskAttachments'),
  taskActivity: dispatch('taskActivity'),
  trackers: dispatch('trackers'),
  trackerEntries: dispatch('trackerEntries'),
  focusSessions: dispatch('focusSessions'),
  distractions: dispatch('distractions'),
  goals: dispatch('goals'),
  routineTemplates: dispatch('routineTemplates'),
  revisionItems: dispatch('revisionItems'),
  resources: dispatch('resources'),
  notes: dispatch('notes'),
  dayMarks: dispatch('dayMarks'),
  notices: dispatch('notices'),
  worlds: dispatch('worlds'),
  xpEvents: dispatch('xpEvents'),
  badges: dispatch('badges'),
  settings,
}

/** The local store, addressed directly — only the one-time migration needs this. */
export { localRepo }

export type Repo = typeof repo
