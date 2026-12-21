'use client'

import { localRepo } from './localRepo'
import { isBrowser } from './db'
import { clearAll } from './tableCache'
import type { Entity } from './types'

/**
 * Moves whatever is in IndexedDB into the signed-in account.
 *
 * Rows keep their ids, so the server upserts rather than duplicates and
 * running this twice changes nothing — which matters, because the safe thing
 * to do with a half-finished migration is simply to run it again.
 *
 * Soft-deleted rows come too. They still own their unique keys locally, and
 * dropping them here would let the server accept a value the local store
 * considered taken.
 */

const COLLECTIONS = [
  'taskCategories',
  'tasks',
  'taskCompletions',
  'taskComments',
  'taskAttachments',
  'taskActivity',
  'trackers',
  'trackerEntries',
  'focusSessions',
  'distractions',
  'goals',
  'routineTemplates',
  'revisionItems',
  'resources',
  'notes',
  'dayMarks',
  'notices',
  'worlds',
  'xpEvents',
  'badges',
] as const

type Collection = (typeof COLLECTIONS)[number]

/** Big enough to be few requests, small enough not to hit a body limit. */
const CHUNK = 200

export interface MigrationReport {
  moved: Record<string, number>
  total: number
  /**
   * Rows the server already held under a different id.
   *
   * The local store's compound indexes were not unique, so it could hold two
   * completions for one task on one day. The server treats those as the same
   * fact, keeps one, and reports the rest here rather than pretending they
   * moved.
   */
  skipped: number
  /** Attachment bytes stay local — the metadata moves but the files do not. */
  attachmentsLeftBehind: number
  failed: string[]
}

const doneKey = (userId: string) => `trackr:migrated:${userId}`

/** Whether this browser has already pushed its local data into this account. */
export function migrationDone(userId: string): boolean {
  if (!isBrowser) return true
  return localStorage.getItem(doneKey(userId)) === '1'
}

export function markMigrationDone(userId: string) {
  if (isBrowser) localStorage.setItem(doneKey(userId), '1')
}

/** How many local rows are sitting there, so the prompt can be specific. */
export async function countLocalRows(): Promise<number> {
  if (!isBrowser) return 0
  const counts = await Promise.all(
    COLLECTIONS.map((name) => localRepo[name].allIncludingDeleted().then((r) => r.length)),
  )
  return counts.reduce((a, b) => a + b, 0)
}

async function push(table: Collection, rows: Entity[]): Promise<{ inserted: number; skipped: number }> {
  let inserted = 0
  let skipped = 0
  for (let i = 0; i < rows.length; i += CHUNK) {
    const res = await fetch(`/api/data/${table}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ rows: rows.slice(i, i + CHUNK) }),
    })
    if (!res.ok) {
      const detail = await res.text().catch(() => '')
      throw new Error(`${table}: ${res.status} ${detail}`.trim())
    }
    const body = (await res.json()) as { inserted?: number; skipped?: number }
    inserted += body.inserted ?? 0
    skipped += body.skipped ?? 0
  }
  return { inserted, skipped }
}

export async function migrateLocalToServer(userId: string): Promise<MigrationReport> {
  const report: MigrationReport = {
    moved: {},
    total: 0,
    skipped: 0,
    attachmentsLeftBehind: 0,
    failed: [],
  }
  if (!isBrowser) return report

  // Categories first: tasks reference them, and a failure part-way through
  // should leave the account with parents rather than orphans.
  for (const table of COLLECTIONS) {
    try {
      const rows = await localRepo[table].allIncludingDeleted()
      if (rows.length === 0) continue
      const { inserted, skipped } = await push(table, rows as Entity[])
      report.moved[table] = inserted
      report.total += inserted
      report.skipped += skipped
    } catch (error) {
      console.error(error)
      report.failed.push(table)
    }
  }

  // Past the highest reference that just came in, so the next task created in
  // this account gets a fresh number instead of reusing TRK-1.
  try {
    const tasks = await localRepo.tasks.allIncludingDeleted()
    const highest = tasks.reduce((max, task) => {
      const n = Number.parseInt(String(task.ref ?? '').replace(/^\D+/, ''), 10)
      return Number.isFinite(n) && n > max ? n : max
    }, 0)
    if (highest > 0) {
      const res = await fetch('/api/counter/taskRef', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ value: highest }),
      })
      if (!res.ok) throw new Error(`taskRef counter: ${res.status}`)
    }
  } catch (error) {
    console.error(error)
    report.failed.push('taskRef counter')
  }

  try {
    const settings = await localRepo.settings.get()
    const { id: _id, updatedAt: _updatedAt, ...patch } = settings
    const res = await fetch('/api/settings', {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(patch),
    })
    if (!res.ok) throw new Error(`settings: ${res.status}`)
  } catch (error) {
    console.error(error)
    report.failed.push('settings')
  }

  // Metadata for these moved, but the bytes are Blobs in IndexedDB and there
  // is no file store behind the API yet. Counted rather than ignored so the
  // user is told instead of finding out by clicking a dead download.
  try {
    if (isBrowser) {
      const { getDb } = await import('./db')
      report.attachmentsLeftBehind = await getDb().attachmentBlobs.count()
    }
  } catch {
    // A missing table just means there were never any attachments.
  }

  if (report.failed.length === 0) markMigrationDone(userId)
  // The server is now the record; drop anything already cached from before.
  clearAll()
  return report
}
