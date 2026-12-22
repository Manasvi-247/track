import { getDb, isBrowser } from '@/lib/db'
import { backendMode, repo } from '@/lib/repo'
import { now } from '@/lib/id'
import { attachments } from '@/lib/attachments'
import type { ActivityKind, ID, Task, TaskAttachment } from '@/lib/types'

const REF_COUNTER = 'taskRef'
const REF_PREFIX = 'TRK'

/**
 * Allocates the next task reference.
 *
 * Read-and-increment is a single atomic step in both backends, so two rapid
 * creates can't be handed the same number. References are never reused, even
 * when a task is deleted — a stale `TRK-42` in a note should not silently come
 * to mean something else.
 *
 * Signed in, the counter has to be the server's: a fresh browser's local
 * counter starts at zero, which would hand out `TRK-1` again and collide with
 * the per-user unique index on the account's existing tasks.
 */
export async function nextTaskRef(): Promise<string> {
  if (backendMode() === 'server') {
    const res = await fetch('/api/counter/taskRef', {
      method: 'POST',
      credentials: 'same-origin',
    })
    if (!res.ok) throw new Error(`Could not allocate a task reference: ${res.status}`)
    const { value } = (await res.json()) as { value: number }
    return `${REF_PREFIX}-${value}`
  }

  if (!isBrowser) return `${REF_PREFIX}-1`
  const db = getDb()
  let value = 1
  await db.transaction('rw', db.counters, async () => {
    const row = await db.counters.get(REF_COUNTER)
    value = (row?.value ?? 0) + 1
    await db.counters.put({ id: REF_COUNTER, value })
  })
  return `${REF_PREFIX}-${value}`
}

/**
 * Reserves `count` consecutive references at once, for creating many tasks in
 * one go. Signed in that is one request rather than one per task.
 */
export async function nextTaskRefs(count: number): Promise<string[]> {
  if (count <= 0) return []
  if (backendMode() === 'server') {
    const res = await fetch('/api/counter/taskRef', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ count }),
    })
    if (!res.ok) throw new Error(`Could not allocate task references: ${res.status}`)
    const { value } = (await res.json()) as { value: number }
    return Array.from({ length: count }, (_, i) => `${REF_PREFIX}-${value - count + 1 + i}`)
  }

  if (!isBrowser) return Array.from({ length: count }, (_, i) => `${REF_PREFIX}-${i + 1}`)
  const db = getDb()
  let last = 0
  await db.transaction('rw', db.counters, async () => {
    const row = await db.counters.get(REF_COUNTER)
    last = (row?.value ?? 0) + count
    await db.counters.put({ id: REF_COUNTER, value: last })
  })
  return Array.from({ length: count }, (_, i) => `${REF_PREFIX}-${last - count + 1 + i}`)
}

/** Creates many tasks in one batch, each with its reference and opening history line. */
export async function createTasks(
  data: Omit<Task, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt' | 'ref'>[],
): Promise<Task[]> {
  const refs = await nextTaskRefs(data.length)
  const tasks = await repo.tasks.createMany(data.map((d, i) => ({ ...d, ref: refs[i] })))
  const at = now()
  await repo.taskActivity.createMany(
    tasks.map((t) => ({ taskId: t.id, kind: 'created' as const, at, from: null, to: t.title })),
  )
  return tasks
}

/** Appends one line to a task's history. */
export async function logActivity(
  taskId: ID,
  kind: ActivityKind,
  change?: { from?: string | null; to?: string | null; detail?: string },
): Promise<void> {
  await repo.taskActivity.create({
    taskId,
    kind,
    at: now(),
    from: change?.from ?? null,
    to: change?.to ?? null,
    detail: change?.detail,
  })
}

export async function addComment(taskId: ID, body: string): Promise<void> {
  const text = body.trim()
  if (!text) return
  await repo.taskComments.create({ taskId, body: text })
  await logActivity(taskId, 'commented')
}

export async function editComment(commentId: ID, body: string): Promise<void> {
  const text = body.trim()
  if (!text) return
  await repo.taskComments.update(commentId, { body: text, editedAt: now() })
}

/**
 * Stores the bytes, then records the metadata.
 *
 * In that order deliberately: a metadata row pointing at bytes that were never
 * written would render as a broken attachment, whereas orphaned bytes are
 * merely wasted space that compaction can reclaim.
 */
export async function attachFile(taskId: ID, file: File): Promise<TaskAttachment> {
  const stored = await attachments.put(file, file.name)
  const row = await repo.taskAttachments.create({
    taskId,
    name: stored.name,
    mimeType: stored.mimeType,
    size: stored.size,
    storageKey: stored.storageKey,
  })
  await logActivity(taskId, 'attached', { to: file.name })
  return row
}

export async function removeAttachment(att: TaskAttachment): Promise<void> {
  await repo.taskAttachments.remove(att.id)
  await attachments.remove(att.storageKey)
}

/** Creates a task with its reference allocated and its history opened. */
export async function createTask(
  data: Omit<Task, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt' | 'ref'>,
): Promise<Task> {
  const ref = await nextTaskRef()
  const task = await repo.tasks.create({ ...data, ref })
  await logActivity(task.id, 'created', { to: task.title })
  return task
}

export const ACTIVITY_VERB: Record<ActivityKind, string> = {
  created: 'created this task',
  status: 'changed status',
  priority: 'changed priority',
  category: 'moved category',
  scheduled: 'rescheduled',
  commented: 'commented',
  attached: 'attached a file',
  renamed: 'renamed this task',
}
