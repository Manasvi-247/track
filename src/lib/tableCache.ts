'use client'

/**
 * A tiny per-table cache with subscriptions.
 *
 * Dexie gave every screen live reads for free through `useLiveQuery`. Talking
 * to a server instead means something has to hold the rows and tell components
 * when they change, and this is deliberately the smallest thing that does:
 * one array per table, a set of listeners, and a single in-flight fetch.
 *
 * Writes update the cached array immediately and hit the network after, so the
 * UI stays as responsive as it was against IndexedDB. A failed write refetches
 * rather than trying to unpick the optimistic change.
 */

type Row = { id: string; [key: string]: unknown }

/** Shared so an unloaded table returns a stable reference every render. */
const EMPTY: readonly never[] = Object.freeze([])

const cache = new Map<string, readonly Row[]>()
const listeners = new Map<string, Set<() => void>>()
const inflight = new Map<string, Promise<void>>()
const loaded = new Set<string>()
/**
 * Tables whose first fetch has finished, successfully or not. Kept apart from
 * `loaded` because a failed fetch must stay retryable, yet the screen still
 * needs to stop showing a skeleton and say something.
 */
const settled = new Set<string>()

function emit(table: string) {
  listeners.get(table)?.forEach((fn) => fn())
}

export function subscribe(table: string, fn: () => void): () => void {
  let set = listeners.get(table)
  if (!set) {
    set = new Set()
    listeners.set(table, set)
  }
  set.add(fn)
  return () => {
    set!.delete(fn)
  }
}

/** The current rows. Reference-stable until something actually changes. */
export function snapshot<T>(table: string): readonly T[] {
  return (cache.get(table) ?? EMPTY) as readonly T[]
}

export function hasLoaded(table: string): boolean {
  return loaded.has(table)
}

/** True once the table has been fetched, or its fetch has given up. */
export function hasSettled(table: string): boolean {
  return settled.has(table)
}

export function setRows(table: string, rows: Row[]) {
  cache.set(table, rows)
  loaded.add(table)
  settled.add(table)
  emit(table)
}

/** Fetches once per table; concurrent callers share the same request. */
export function ensureLoaded(table: string): Promise<void> {
  if (loaded.has(table)) return Promise.resolve()
  const existing = inflight.get(table)
  if (existing) return existing

  const promise = fetch(`/api/data/${table}`, { credentials: 'same-origin' })
    .then(async (res) => {
      if (!res.ok) throw new Error(`Failed to load ${table}: ${res.status}`)
      setRows(table, (await res.json()) as Row[])
    })
    .catch((error) => {
      // Leave the table unloaded so a later render can retry rather than
      // pinning an empty list that looks like real, empty data.
      console.error(error)
      if (!settled.has(table)) {
        settled.add(table)
        emit(table)
      }
    })
    .finally(() => {
      inflight.delete(table)
    })

  inflight.set(table, promise)
  return promise
}

/** Drops the cache and refetches if anyone is still listening. */
export function refetch(table: string): Promise<void> {
  loaded.delete(table)
  inflight.delete(table)
  return ensureLoaded(table)
}

/** Forgets everything — used on sign-out and after a restore. */
export function clearAll() {
  const tables = [...cache.keys()]
  cache.clear()
  loaded.clear()
  settled.clear()
  inflight.clear()
  tables.forEach(emit)
}

export function upsertLocal(table: string, rows: Row[]) {
  if (rows.length === 0) return
  const current = cache.get(table) ?? EMPTY
  const byId = new Map(current.map((r) => [r.id, r]))
  for (const row of rows) byId.set(row.id, { ...byId.get(row.id), ...row })
  setRows(table, [...byId.values()])
}

export function patchLocal(table: string, id: string, patch: Record<string, unknown>) {
  const current = cache.get(table)
  if (!current) return
  setRows(
    table,
    current.map((r) => (r.id === id ? { ...r, ...patch } : r)),
  )
}

export function removeLocal(table: string, id: string) {
  const current = cache.get(table)
  if (!current) return
  setRows(
    table,
    current.filter((r) => r.id !== id),
  )
}
