import { SCHEMA_VERSION } from '@/lib/db'
import type { Entity } from '@/lib/types'

/**
 * Backup and restore.
 *
 * The export is the only copy of this data that exists outside one browser
 * profile, so the format is deliberately boring: plain JSON, one array per
 * table, stamped with the schema version that wrote it.
 */

export const BACKUP_TABLES = [
  'tasks',
  'taskCategories',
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

export type BackupTable = (typeof BACKUP_TABLES)[number]

export interface BackupFile {
  app: 'trackr'
  schemaVersion: number
  exportedAt: string
  /** Base64 attachment bytes, keyed by storageKey. Omitted when excluded. */
  attachments?: Record<string, string>
  settings?: unknown
  data: Partial<Record<BackupTable, Entity[]>>
}

export function buildExport(
  data: Partial<Record<BackupTable, Entity[]>>,
  extras: { settings?: unknown; attachments?: Record<string, string>; exportedAt: string },
): BackupFile {
  return {
    app: 'trackr',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: extras.exportedAt,
    ...(extras.settings ? { settings: extras.settings } : {}),
    ...(extras.attachments ? { attachments: extras.attachments } : {}),
    data,
  }
}

export type ValidationResult =
  | { ok: true; file: BackupFile }
  | { ok: false; error: string }

/**
 * Checks a file before it is allowed near the database.
 *
 * A restore replaces or merges into the user's only copy of their data, so a
 * malformed file has to be rejected with a reason rather than half-applied.
 * A newer schema is refused outright: this build cannot know what changed.
 */
export function validateImport(raw: unknown): ValidationResult {
  if (typeof raw !== 'object' || raw === null) {
    return { ok: false, error: "That file isn't valid JSON object data." }
  }
  const file = raw as Partial<BackupFile>

  if (file.app !== 'trackr') {
    return { ok: false, error: "This doesn't look like a Trackr backup." }
  }
  if (typeof file.schemaVersion !== 'number') {
    return { ok: false, error: 'The backup is missing its schema version.' }
  }
  if (file.schemaVersion > SCHEMA_VERSION) {
    return {
      ok: false,
      error: `This backup was written by a newer version of Trackr (schema ${file.schemaVersion}, this build reads ${SCHEMA_VERSION}). Update first.`,
    }
  }
  if (typeof file.data !== 'object' || file.data === null) {
    return { ok: false, error: 'The backup has no data section.' }
  }

  for (const [table, rows] of Object.entries(file.data)) {
    if (!BACKUP_TABLES.includes(table as BackupTable)) continue
    if (!Array.isArray(rows)) {
      return { ok: false, error: `The "${table}" section is not a list.` }
    }
  }

  return { ok: true, file: file as BackupFile }
}

export type ImportMode = 'merge' | 'replace'

/**
 * Last write wins, by `updatedAt`.
 *
 * Merging matters when restoring onto a device that has kept working: a row
 * edited here after the backup was taken should survive the restore, and a
 * row edited on the other device should land. Ties keep what is already
 * here — a no-op is safer than a churn.
 */
export function mergeRows<T extends Entity>(existing: T[], incoming: T[]): T[] {
  const byId = new Map(existing.map((r) => [r.id, r]))
  for (const row of incoming) {
    const current = byId.get(row.id)
    if (!current) {
      byId.set(row.id, row)
      continue
    }
    if ((row.updatedAt ?? '') > (current.updatedAt ?? '')) byId.set(row.id, row)
  }
  return [...byId.values()]
}

export interface ImportSummary {
  table: BackupTable
  incoming: number
  written: number
}

export function countRows(file: BackupFile): number {
  return Object.values(file.data).reduce((n, rows) => n + (rows?.length ?? 0), 0)
}

/** `trackr-backup-2026-08-17.json` */
export function backupFilename(at: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `trackr-backup-${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}.json`
}

/** Days since the last export, or null if there has never been one. */
export function daysSinceExport(lastExportAt: string | null | undefined, now: Date): number | null {
  if (!lastExportAt) return null
  const then = new Date(lastExportAt).getTime()
  if (Number.isNaN(then)) return null
  return Math.floor((now.getTime() - then) / 86_400_000)
}

/** True when it has been long enough to be worth nagging about. */
export function backupIsStale(
  lastExportAt: string | null | undefined,
  now: Date,
  afterDays = 30,
): boolean {
  const days = daysSinceExport(lastExportAt, now)
  return days === null || days >= afterDays
}

/* ----------------------------------------------------------------- CSV */

/** Escapes a cell for CSV — quotes, commas and newlines all need handling. */
export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return ''
  const s = typeof value === 'boolean' ? (value ? 'true' : 'false') : String(value)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  return [headers.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\n')
}
