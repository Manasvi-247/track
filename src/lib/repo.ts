import type { Table } from 'dexie'
import { db } from './db'
import { now, uuidv7 } from './id'
import { DEFAULT_SETTINGS, type Entity, type Settings } from './types'

/**
 * Repository layer.
 *
 * Components and hooks never touch Dexie directly — every read and write goes
 * through here. That keeps the swap point for a future sync backend down to a
 * single module.
 */

export type NewOf<T extends Entity> = Omit<T, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'> &
  Partial<Pick<T, 'id'>>

/** Soft-deleted rows are invisible to every read path. */
export const alive = <T extends Entity>(row: T): boolean => !row.deletedAt

export interface Crud<T extends Entity> {
  table: Table<T, string>
  all(): Promise<T[]>
  get(id: string): Promise<T | undefined>
  create(data: NewOf<T>): Promise<T>
  createMany(data: NewOf<T>[]): Promise<T[]>
  update(id: string, patch: Partial<T>): Promise<void>
  remove(id: string): Promise<void>
  restore(id: string): Promise<void>
  /** Permanently drops the row. Only used by import/compaction. */
  hardRemove(id: string): Promise<void>
}

function crud<T extends Entity>(table: Table<T, string>): Crud<T> {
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

  return {
    table,
    async all() {
      return (await table.toArray()).filter(alive)
    },
    async get(id) {
      const row = await table.get(id)
      return row && alive(row) ? row : undefined
    },
    async create(data) {
      const row = stamp(data)
      await table.add(row)
      return row
    },
    async createMany(data) {
      const rows = data.map(stamp)
      await table.bulkAdd(rows)
      return rows
    },
    async update(id, patch) {
      await table.update(id, { ...patch, updatedAt: now() } as never)
    },
    async remove(id) {
      const ts = now()
      await table.update(id, { deletedAt: ts, updatedAt: ts } as never)
    },
    async restore(id) {
      await table.update(id, { deletedAt: null, updatedAt: now() } as never)
    },
    async hardRemove(id) {
      await table.delete(id)
    },
  }
}

/** Settings is a singleton row rather than a collection. */
const settingsRepo = {
  async get(): Promise<Settings> {
    const existing = await db.settings.get('settings')
    if (existing) {
      // Merge in any keys added by a later app version.
      return { ...DEFAULT_SETTINGS, ...existing, id: 'settings' }
    }
    const fresh: Settings = { ...DEFAULT_SETTINGS, updatedAt: now() }
    await db.settings.put(fresh)
    return fresh
  },
  async update(patch: Partial<Omit<Settings, 'id'>>): Promise<Settings> {
    const current = await settingsRepo.get()
    const next: Settings = { ...current, ...patch, id: 'settings', updatedAt: now() }
    await db.settings.put(next)
    return next
  },
}

export const repo = {
  tasks: crud(db.tasks),
  taskCompletions: crud(db.taskCompletions),
  trackers: crud(db.trackers),
  trackerEntries: crud(db.trackerEntries),
  focusSessions: crud(db.focusSessions),
  distractions: crud(db.distractions),
  goals: crud(db.goals),
  routineTemplates: crud(db.routineTemplates),
  revisionItems: crud(db.revisionItems),
  resources: crud(db.resources),
  notes: crud(db.notes),
  dayMarks: crud(db.dayMarks),
  notices: crud(db.notices),
  xpEvents: crud(db.xpEvents),
  badges: crud(db.badges),
  settings: settingsRepo,
}

export type Repo = typeof repo
