import type { Table } from 'dexie'
import { getDb, isBrowser, type TrackrDB } from './db'
import { now, uuidv7 } from './id'
import { DEFAULT_SETTINGS, type Entity, type Settings } from './types'

/**
 * Repository layer.
 *
 * Components and hooks never touch Dexie directly — every read and write goes
 * through here. That keeps the swap point for a future sync backend down to a
 * single module.
 *
 * Tables are resolved lazily through a getter so that importing this module
 * during server rendering never constructs a database, and every method is a
 * no-op off the browser.
 */

export type NewOf<T extends Entity> = Omit<T, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'> &
  Partial<Pick<T, 'id'>>

/** Soft-deleted rows are invisible to every read path. */
export const alive = <T extends Entity>(row: T): boolean => !row.deletedAt

export interface Crud<T extends Entity> {
  all(): Promise<T[]>
  /**
   * Includes soft-deleted rows.
   *
   * Needed wherever a table has a unique index: a soft-deleted row still owns
   * its key, so re-creating that value would violate the constraint. Callers
   * revive the existing row instead.
   */
  allIncludingDeleted(): Promise<T[]>
  get(id: string): Promise<T | undefined>
  create(data: NewOf<T>): Promise<T>
  createMany(data: NewOf<T>[]): Promise<T[]>
  /**
   * Inserts only the rows whose ids are absent, in a single transaction.
   *
   * Seeding cannot be a read-then-write pair: React StrictMode runs effects
   * twice in development and a second tab can start at the same moment, so two
   * callers both read an empty table and both insert the full set. Doing the
   * check and the insert inside one readwrite transaction serialises them, and
   * the caller-supplied stable ids make a repeat run a no-op.
   */
  seedMissing(rows: (NewOf<T> & { id: string })[]): Promise<void>
  update(id: string, patch: Partial<T>): Promise<void>
  remove(id: string): Promise<void>
  restore(id: string): Promise<void>
  /** Permanently drops the row. Only used by import and compaction. */
  hardRemove(id: string): Promise<void>
}

type TableOf<T extends Entity> = (db: TrackrDB) => Table<T, string>

function crud<T extends Entity>(pick: TableOf<T>): Crud<T> {
  const table = () => pick(getDb())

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
    async all() {
      if (!isBrowser) return []
      return (await table().toArray()).filter(alive)
    },
    async allIncludingDeleted() {
      if (!isBrowser) return []
      return table().toArray()
    },
    async get(id) {
      if (!isBrowser) return undefined
      const row = await table().get(id)
      return row && alive(row) ? row : undefined
    },
    async create(data) {
      const row = stamp(data)
      if (!isBrowser) return row
      await table().add(row)
      return row
    },
    async createMany(data) {
      const rows = data.map(stamp)
      if (!isBrowser) return rows
      await table().bulkAdd(rows)
      return rows
    },
    async seedMissing(rows) {
      if (!isBrowser || rows.length === 0) return
      const db = getDb()
      const t = pick(db)
      await db.transaction('rw', t, async () => {
        const present = new Set(
          (await t.bulkGet(rows.map((r) => r.id))).filter(Boolean).map((r) => r!.id),
        )
        const missing = rows.filter((r) => !present.has(r.id)).map(stamp)
        if (missing.length > 0) await t.bulkAdd(missing)
      })
    },
    async update(id, patch) {
      if (!isBrowser) return
      await table().update(id, { ...patch, updatedAt: now() } as never)
    },
    async remove(id) {
      if (!isBrowser) return
      const ts = now()
      await table().update(id, { deletedAt: ts, updatedAt: ts } as never)
    },
    async restore(id) {
      if (!isBrowser) return
      await table().update(id, { deletedAt: null, updatedAt: now() } as never)
    },
    async hardRemove(id) {
      if (!isBrowser) return
      await table().delete(id)
    },
  }
}

/** Settings is a singleton row rather than a collection. */
const settingsRepo = {
  /**
   * Read-only on purpose.
   *
   * This runs inside `useLiveQuery`, which executes in a read transaction —
   * seeding a missing row here would throw a ReadOnlyError. A missing row
   * simply reads as the defaults; `ensure()` persists them separately.
   */
  async get(): Promise<Settings> {
    const fallback: Settings = { ...DEFAULT_SETTINGS, updatedAt: now() }
    if (!isBrowser) return fallback

    const existing = await getDb().settings.get('settings')
    if (!existing) return fallback
    // Merge so keys added by a later app version get their defaults.
    return { ...DEFAULT_SETTINGS, ...existing, id: 'settings' }
  },

  /** Writes the default row if none exists. Called once at startup. */
  async ensure(): Promise<void> {
    if (!isBrowser) return
    const existing = await getDb().settings.get('settings')
    if (!existing) {
      await getDb().settings.put({ ...DEFAULT_SETTINGS, updatedAt: now() })
    }
  },
  async update(patch: Partial<Omit<Settings, 'id'>>): Promise<Settings> {
    const current = await settingsRepo.get()
    const next: Settings = { ...current, ...patch, id: 'settings', updatedAt: now() }
    if (isBrowser) await getDb().settings.put(next)
    return next
  },
}

export const repo = {
  tasks: crud((d) => d.tasks),
  taskCategories: crud((d) => d.taskCategories),
  taskCompletions: crud((d) => d.taskCompletions),
  taskComments: crud((d) => d.taskComments),
  taskAttachments: crud((d) => d.taskAttachments),
  taskActivity: crud((d) => d.taskActivity),
  trackers: crud((d) => d.trackers),
  trackerEntries: crud((d) => d.trackerEntries),
  focusSessions: crud((d) => d.focusSessions),
  distractions: crud((d) => d.distractions),
  goals: crud((d) => d.goals),
  routineTemplates: crud((d) => d.routineTemplates),
  revisionItems: crud((d) => d.revisionItems),
  resources: crud((d) => d.resources),
  notes: crud((d) => d.notes),
  dayMarks: crud((d) => d.dayMarks),
  notices: crud((d) => d.notices),
  xpEvents: crud((d) => d.xpEvents),
  badges: crud((d) => d.badges),
  settings: settingsRepo,
}

export type Repo = typeof repo
