import { getDb, isBrowser } from './db'
import { repo } from './repo'
import { now } from './id'
import {
  BACKUP_TABLES,
  backupFilename,
  buildExport,
  mergeRows,
  type BackupFile,
  type BackupTable,
  type ImportMode,
} from '@/domain/backup'
import type { Entity } from './types'

/** Reads every table, optionally inlining attachment bytes as base64. */
export async function exportEverything(includeAttachments: boolean): Promise<BackupFile> {
  const data: Partial<Record<BackupTable, Entity[]>> = {}
  for (const table of BACKUP_TABLES) {
    // Soft-deleted rows are included on purpose: a restore should be able to
    // reproduce the deletions too, not silently resurrect them.
    data[table] = await repo[table].allIncludingDeleted()
  }

  const settings = await repo.settings.get()

  let attachments: Record<string, string> | undefined
  if (includeAttachments && isBrowser) {
    attachments = {}
    for (const row of await getDb().attachmentBlobs.toArray()) {
      attachments[row.key] = await blobToBase64(row.blob)
    }
  }

  return buildExport(data, { settings, attachments, exportedAt: now() })
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result)
      // Strip the `data:<mime>;base64,` prefix; the mime lives on the metadata row.
      resolve(result.slice(result.indexOf(',') + 1))
    }
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

function base64ToBlob(b64: string, mimeType: string): Blob {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type: mimeType })
}

export interface ImportResult {
  tablesWritten: number
  rowsWritten: number
  attachmentsWritten: number
}

/**
 * Writes a validated backup into the database.
 *
 * Everything happens in one transaction: a restore that failed halfway would
 * leave a database that is neither the old state nor the new one, which is
 * far worse than a restore that simply didn't happen.
 */
export async function importEverything(
  file: BackupFile,
  mode: ImportMode,
): Promise<ImportResult> {
  if (!isBrowser) return { tablesWritten: 0, rowsWritten: 0, attachmentsWritten: 0 }
  const db = getDb()

  let rowsWritten = 0
  let tablesWritten = 0

  await db.transaction(
    'rw',
    [
      db.tasks,
      db.taskCategories,
      db.taskCompletions,
      db.taskComments,
      db.taskAttachments,
      db.taskActivity,
      db.trackers,
      db.trackerEntries,
      db.focusSessions,
      db.distractions,
      db.goals,
      db.routineTemplates,
      db.revisionItems,
      db.resources,
      db.notes,
      db.dayMarks,
      db.notices,
      db.worlds,
      db.xpEvents,
      db.badges,
      db.settings,
      db.attachmentBlobs,
    ],
    async () => {
      for (const name of BACKUP_TABLES) {
        const incoming = (file.data[name] ?? []) as Entity[]
        const table = db[name] as unknown as {
          toArray(): Promise<Entity[]>
          clear(): Promise<void>
          bulkPut(rows: Entity[]): Promise<unknown>
        }

        if (mode === 'replace') {
          await table.clear()
          if (incoming.length > 0) await table.bulkPut(incoming)
          rowsWritten += incoming.length
        } else {
          if (incoming.length === 0) continue
          const merged = mergeRows(await table.toArray(), incoming)
          await table.bulkPut(merged)
          rowsWritten += incoming.length
        }
        if (incoming.length > 0) tablesWritten++
      }

      if (file.settings) {
        await db.settings.put({
          ...(file.settings as object),
          id: 'settings',
          updatedAt: now(),
        } as never)
      }
    },
  )

  // Attachment bytes are written outside the row transaction — they can be
  // large, and a metadata row without bytes degrades to a broken download
  // rather than a corrupt database.
  let attachmentsWritten = 0
  if (file.attachments) {
    const meta = await repo.taskAttachments.allIncludingDeleted()
    const mimeFor = new Map(meta.map((m) => [m.storageKey, m.mimeType]))
    for (const [key, b64] of Object.entries(file.attachments)) {
      try {
        await getDb().attachmentBlobs.put({
          key,
          blob: base64ToBlob(b64, mimeFor.get(key) ?? 'application/octet-stream'),
        })
        attachmentsWritten++
      } catch {
        /* one unreadable attachment must not abort the whole restore */
      }
    }
  }

  return { tablesWritten, rowsWritten, attachmentsWritten }
}

/** Triggers a download of `text` as a file. */
export function downloadText(text: string, filename: string, mime = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type: mime }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export async function downloadBackup(includeAttachments: boolean): Promise<number> {
  const file = await exportEverything(includeAttachments)
  const json = JSON.stringify(file, null, 2)
  downloadText(json, backupFilename(new Date()))
  await repo.settings.update({ lastExportAt: file.exportedAt })
  return json.length
}

/** Rough on-disk usage, when the browser will tell us. */
export async function storageEstimate(): Promise<{ used: number; quota: number } | null> {
  if (!isBrowser || !navigator.storage?.estimate) return null
  const { usage, quota } = await navigator.storage.estimate()
  return { used: usage ?? 0, quota: quota ?? 0 }
}

export async function storageIsPersisted(): Promise<boolean> {
  if (!isBrowser || !navigator.storage?.persisted) return false
  return navigator.storage.persisted()
}
