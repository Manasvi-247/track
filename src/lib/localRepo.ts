import type { Table } from 'dexie'
import { getDb, isBrowser, type TrackrDB } from './db'
import { now, uuidv7 } from './id'
import { alive, type Crud, type NewOf } from './repoTypes'
import { DEFAULT_SETTINGS, type Entity, type Settings } from './types'

/**
 * The local backend: IndexedDB through Dexie.
 *
 * Still the store when nobody is signed in, so the app is usable before you
 * have an account and never hard-fails if the network is gone. Tables resolve
 * lazily through a getter so importing this during server rendering never
 * constructs a database, and every method is a no-op off the browser.
 */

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

export const localRepo = {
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
  worlds: crud((d) => d.worlds),
  xpEvents: crud((d) => d.xpEvents),
  badges: crud((d) => d.badges),
  settings: settingsRepo,
}
