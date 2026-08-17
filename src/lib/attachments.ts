import { getDb, isBrowser } from './db'
import { uuidv7 } from './id'

/**
 * Where attachment bytes live.
 *
 * The app only ever talks to this interface, so moving files to object storage
 * later is a matter of writing a second implementation — no calling code
 * changes, and `TaskAttachment.storageKey` already means "whatever the store
 * needs to find these bytes again".
 */
export interface AttachmentStore {
  put(file: File | Blob, name: string): Promise<StoredFile>
  get(storageKey: string): Promise<Blob | undefined>
  remove(storageKey: string): Promise<void>
}

export interface StoredFile {
  storageKey: string
  name: string
  mimeType: string
  size: number
}

/**
 * Bytes in IndexedDB.
 *
 * Browsers happily store blobs of this size once persistent storage is
 * granted, which the app requests at startup. Single-device by nature — that
 * is the trade being made for zero cost and zero setup.
 */
export const localAttachmentStore: AttachmentStore = {
  async put(file, name) {
    const storageKey = `att_${uuidv7()}`
    if (isBrowser) {
      await getDb().attachmentBlobs.put({ key: storageKey, blob: file })
    }
    return {
      storageKey,
      name,
      mimeType: file.type || 'application/octet-stream',
      size: file.size,
    }
  },

  async get(storageKey) {
    if (!isBrowser) return undefined
    return (await getDb().attachmentBlobs.get(storageKey))?.blob
  },

  async remove(storageKey) {
    if (!isBrowser) return
    await getDb().attachmentBlobs.delete(storageKey)
  },
}

/** The store in use. A remote implementation would be swapped in here. */
export const attachments: AttachmentStore = localAttachmentStore

/** `1.4 MB`, `812 KB`. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/**
 * Hands the file to the browser as a download.
 *
 * The object URL is revoked on the next tick — not immediately, since Safari
 * cancels an in-flight download if the URL disappears too early.
 */
export async function downloadAttachment(storageKey: string, name: string): Promise<boolean> {
  const blob = await attachments.get(storageKey)
  if (!blob) return false

  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return true
}
