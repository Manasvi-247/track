'use client'

import { now, uuidv7 } from './id'
import {
  ensureLoaded,
  patchLocal,
  refetch,
  removeLocal,
  snapshot,
  upsertLocal,
} from './tableCache'
import type { Crud, NewOf } from './repoTypes'
import { alive } from './repoTypes'
import { DEFAULT_SETTINGS, type Entity, type Settings } from './types'

/**
 * The server-backed repository.
 *
 * Same shape as the local one, so every call site is unchanged. Ids and
 * timestamps are still minted on the client — that keeps `create()` able to
 * return the row synchronously and makes a write idempotent if it is retried.
 */

async function send(path: string, init: RequestInit): Promise<Response> {
  const res = await fetch(path, { ...init, credentials: 'same-origin' })
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path} failed: ${res.status}`)
  return res
}

const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
})

function crud<T extends Entity>(table: string): Crud<T> {
  const stamp = (data: NewOf<T>): T => {
    const ts = now()
    return {
      ...(data as object),
      id: data.id ?? uuidv7(),
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null,
    } as T
  }

  /** Optimistic locally, then persisted; a failure resyncs from the server. */
  const write = async (rows: T[], request: RequestInit, path: string) => {
    upsertLocal(table, rows as never)
    try {
      await send(path, request)
    } catch (error) {
      console.error(error)
      await refetch(table)
      throw error
    }
  }

  return {
    async all() {
      await ensureLoaded(table)
      return (snapshot<T>(table) as T[]).filter(alive)
    },
    async allIncludingDeleted() {
      await ensureLoaded(table)
      return [...snapshot<T>(table)]
    },
    async get(id) {
      await ensureLoaded(table)
      const row = snapshot<T>(table).find((r) => (r as Entity).id === id)
      return row && alive(row) ? row : undefined
    },
    async create(data) {
      const row = stamp(data)
      await write([row], json({ rows: [row] }), `/api/data/${table}`)
      return row
    },
    async createMany(data) {
      const rows = data.map(stamp)
      if (rows.length === 0) return rows
      await write(rows, json({ rows }), `/api/data/${table}`)
      return rows
    },
    async seedMissing(rows) {
      if (rows.length === 0) return
      // The server skips ids it already holds, so a repeat run inserts nothing
      // — the same guarantee the transactional local version gives.
      await send(`/api/data/${table}`, json({ rows: rows.map(stamp), mode: 'seed' }))
      await refetch(table)
    },
    async update(id, patch) {
      const full = { ...patch, updatedAt: now() }
      patchLocal(table, id, full)
      try {
        await send(`/api/data/${table}/${id}`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(full),
        })
      } catch (error) {
        console.error(error)
        await refetch(table)
        throw error
      }
    },
    async remove(id) {
      const ts = now()
      patchLocal(table, id, { deletedAt: ts, updatedAt: ts })
      try {
        await send(`/api/data/${table}/${id}`, { method: 'DELETE' })
      } catch (error) {
        console.error(error)
        await refetch(table)
        throw error
      }
    },
    async restore(id) {
      await this.update(id, { deletedAt: null } as never)
    },
    async hardRemove(id) {
      removeLocal(table, id)
      try {
        await send(`/api/data/${table}/${id}?hard=1`, { method: 'DELETE' })
      } catch (error) {
        console.error(error)
        await refetch(table)
        throw error
      }
    },
  }
}

/** Cached separately from the tables: it is one row, not a collection. */
let settingsCache: Settings | null = null
const settingsListeners = new Set<() => void>()

export function subscribeSettings(fn: () => void): () => void {
  settingsListeners.add(fn)
  return () => settingsListeners.delete(fn)
}

export function settingsSnapshot(): Settings | null {
  return settingsCache
}

function setSettings(next: Settings) {
  settingsCache = next
  settingsListeners.forEach((fn) => fn())
}

/**
 * Shared so concurrent callers make one request.
 *
 * StrictMode runs the startup effect twice and several screens ask for settings
 * on mount, all before the first response lands — without this they each fired
 * their own GET.
 */
let settingsInflight: Promise<Settings> | null = null

const settings = {
  async get(): Promise<Settings> {
    if (settingsCache) return settingsCache
    if (settingsInflight) return settingsInflight

    const fallback: Settings = { ...DEFAULT_SETTINGS, updatedAt: now() }
    settingsInflight = (async () => {
      try {
        const res = await send('/api/settings', { method: 'GET' })
        const body = (await res.json()) as Settings | null
        // A user who has never saved settings has no row; the defaults stand in.
        const merged: Settings = body
          ? { ...DEFAULT_SETTINGS, ...body, id: 'settings' }
          : fallback
        setSettings(merged)
        return merged
      } catch (error) {
        console.error(error)
        return fallback
      } finally {
        settingsInflight = null
      }
    })()
    return settingsInflight
  },
  /** Nothing to do: the server writes the row on the first PATCH. */
  async ensure(): Promise<void> {},
  async update(patch: Partial<Omit<Settings, 'id'>>): Promise<Settings> {
    const current = settingsCache ?? { ...DEFAULT_SETTINGS, updatedAt: now() }
    const next: Settings = { ...current, ...patch, id: 'settings', updatedAt: now() }
    setSettings(next)
    await send('/api/settings', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(patch),
    })
    return next
  },
}

export const httpRepo = {
  tasks: crud('tasks'),
  taskCategories: crud('taskCategories'),
  taskCompletions: crud('taskCompletions'),
  taskComments: crud('taskComments'),
  taskAttachments: crud('taskAttachments'),
  taskActivity: crud('taskActivity'),
  trackers: crud('trackers'),
  trackerEntries: crud('trackerEntries'),
  focusSessions: crud('focusSessions'),
  distractions: crud('distractions'),
  goals: crud('goals'),
  routineTemplates: crud('routineTemplates'),
  revisionItems: crud('revisionItems'),
  resources: crud('resources'),
  notes: crud('notes'),
  dayMarks: crud('dayMarks'),
  notices: crud('notices'),
  worlds: crud('worlds'),
  xpEvents: crud('xpEvents'),
  badges: crud('badges'),
  settings,
} as const
