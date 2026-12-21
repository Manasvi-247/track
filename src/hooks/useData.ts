'use client'

import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { backendMode, onBackendModeChange, repo } from '@/lib/repo'
import { localRepo } from '@/lib/localRepo'
import { alive } from '@/lib/repoTypes'
import { ensureLoaded, hasSettled, snapshot, subscribe } from '@/lib/tableCache'
import { subscribeSettings, settingsSnapshot, httpRepo } from '@/lib/httpRepo'
import { DEFAULT_SETTINGS, type Entity, type Settings } from '@/lib/types'
import { now } from '@/lib/id'

/**
 * Live reads.
 *
 * Every hook re-runs when its table changes, so no screen invalidates or
 * refetches by hand. Which store it is reading from depends on whether you are
 * signed in, and both paths are wired on every render rather than chosen with
 * a conditional — signing in flips the mode mid-session, and swapping which
 * hook gets called would break React's hook order.
 */

export type CollectionName = Exclude<keyof typeof localRepo, 'settings'>

const EMPTY: readonly never[] = Object.freeze([])

/** Re-renders when the backend flips, so a sign-in swaps the data source. */
function useBackendMode() {
  return useSyncExternalStore(onBackendModeChange, backendMode, () => 'local' as const)
}

/*
 * The last rows each local live query produced, keyed by table.
 *
 * Dexie's live queries start from nothing on every mount, so a screen you
 * return to would otherwise render one empty frame before its rows arrive —
 * long enough to flash "No goals". Holding the last result lets a remount start
 * from what was there, and its presence doubles as "this table has loaded",
 * which is what `useTablesLoaded` reads. The server path needs none of this:
 * the table cache already outlives the screens.
 */
const localRows = new Map<string, readonly Entity[]>()
const localListeners = new Map<string, Set<() => void>>()

function subscribeLocal(table: string, fn: () => void): () => void {
  let set = localListeners.get(table)
  if (!set) {
    set = new Set()
    localListeners.set(table, set)
  }
  set.add(fn)
  return () => {
    set!.delete(fn)
  }
}

function storeLocal(table: string, rows: readonly Entity[]) {
  localRows.set(table, rows)
  localListeners.get(table)?.forEach((fn) => fn())
}

function useRows<T extends Entity>(name: CollectionName): T[] {
  const mode = useBackendMode()

  const live = useLiveQuery(
    // Skipped entirely on the server backend rather than querying a database
    // whose contents are no longer what the screen is showing.
    () =>
      mode === 'local'
        ? (localRepo[name].all() as unknown as Promise<T[]>).then(
            (rows) => {
              storeLocal(name, rows)
              return rows
            },
            (error: unknown) => {
              // Settle anyway, so the screen leaves its skeleton for the empty
              // state instead of waiting forever on a read that will not come.
              if (!localRows.has(name)) storeLocal(name, EMPTY)
              throw error
            },
          )
        : Promise.resolve(undefined),
    [mode, name],
  )

  const remembered = useSyncExternalStore(
    (fn) => subscribeLocal(name, fn),
    () => localRows.get(name) as readonly T[] | undefined,
    () => undefined,
  )

  const cached = useSyncExternalStore(
    (fn) => subscribe(name, fn),
    () => snapshot<T>(name),
    () => EMPTY as readonly T[],
  )

  useEffect(() => {
    if (mode === 'server') void ensureLoaded(name)
  }, [mode, name])

  // Memoised against the cache's own array so the identity only changes when
  // the rows do — several screens use these lists as `useMemo` dependencies.
  const visible = useMemo(() => cached.filter(alive), [cached])

  if (mode === 'server') return visible
  return live ?? ((remembered ?? EMPTY) as T[])
}

/**
 * Whether every named table has finished its first load.
 *
 * The `use*` hooks return `[]` until their rows arrive, which on its own is
 * indistinguishable from a table that is genuinely empty — so a screen would
 * flash its empty state ("No goals yet") before the data lands. Ask this
 * instead, show a skeleton while it is false and the empty state only once it
 * is true.
 *
 * It settles to true for an empty table and for a load that failed, so nothing
 * is stuck on a skeleton. Pair it with the matching `use*` hook: it reports on
 * the same reads rather than starting its own, so the two flip together and
 * the rows are already there on the render it turns true. On the server
 * backend it will also start the fetch itself, so it is safe to call first.
 *
 * @example
 *   const goals = useGoals()
 *   const loaded = useTablesLoaded('goals')
 *   if (!loaded) return <GoalsSkeleton />
 */
export function useTablesLoaded(...tables: CollectionName[]): boolean {
  const mode = useBackendMode()
  // Joined so callers can pass literals inline without a fresh array identity
  // resubscribing every render.
  const key = tables.join(',')

  const subscribeAll = useCallback(
    (fn: () => void) => {
      const names = key ? key.split(',') : []
      const offs = names.flatMap((t) => [subscribe(t, fn), subscribeLocal(t, fn)])
      return () => offs.forEach((off) => off())
    },
    [key],
  )

  const loaded = useSyncExternalStore(
    subscribeAll,
    () => {
      const names = key ? key.split(',') : []
      return mode === 'server'
        ? names.every((t) => hasSettled(t))
        : names.every((t) => localRows.has(t))
    },
    () => false,
  )

  useEffect(() => {
    if (mode !== 'server' || !key) return
    for (const t of key.split(',')) void ensureLoaded(t)
  }, [mode, key])

  return loaded
}

const FALLBACK_SETTINGS: Settings = { ...DEFAULT_SETTINGS, updatedAt: now() }

export function useSettings(): Settings {
  const mode = useBackendMode()

  const live = useLiveQuery(
    () => (mode === 'local' ? localRepo.settings.get() : Promise.resolve(undefined)),
    [mode],
  )

  const cached = useSyncExternalStore(subscribeSettings, settingsSnapshot, () => null)

  useEffect(() => {
    if (mode === 'server' && !settingsSnapshot()) void httpRepo.settings.get()
  }, [mode])

  if (mode === 'server') return cached ?? FALLBACK_SETTINGS
  return live ?? FALLBACK_SETTINGS
}

export function useTasks() {
  return useRows<import('@/lib/types').Task>('tasks')
}

export function useTaskCategories() {
  return useRows<import('@/lib/types').TaskCategory>('taskCategories')
}

export function useTaskCompletions() {
  return useRows<import('@/lib/types').TaskCompletion>('taskCompletions')
}

export function useTaskComments(taskId?: string) {
  const all = useRows<import('@/lib/types').TaskComment>('taskComments')
  return useMemo(
    () =>
      all
        .filter((c) => !taskId || c.taskId === taskId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [all, taskId],
  )
}

export function useTaskAttachments(taskId?: string) {
  const all = useRows<import('@/lib/types').TaskAttachment>('taskAttachments')
  return useMemo(() => all.filter((a) => !taskId || a.taskId === taskId), [all, taskId])
}

export function useTaskActivity(taskId?: string) {
  const all = useRows<import('@/lib/types').TaskActivity>('taskActivity')
  return useMemo(
    () =>
      all
        .filter((a) => !taskId || a.taskId === taskId)
        .sort((a, b) => b.at.localeCompare(a.at)),
    [all, taskId],
  )
}

export function useTrackers() {
  return useRows<import('@/lib/types').Tracker>('trackers')
}

export function useTrackerEntries(trackerId?: string) {
  const all = useRows<import('@/lib/types').TrackerEntry>('trackerEntries')
  return useMemo(
    () => (trackerId ? all.filter((e) => e.trackerId === trackerId) : all),
    [all, trackerId],
  )
}

export function useFocusSessions() {
  return useRows<import('@/lib/types').FocusSession>('focusSessions')
}

export function useDistractions() {
  return useRows<import('@/lib/types').Distraction>('distractions')
}

export function useGoals() {
  return useRows<import('@/lib/types').Goal>('goals')
}

export function useRoutineTemplates() {
  return useRows<import('@/lib/types').RoutineTemplate>('routineTemplates')
}

export function useRevisionItems() {
  return useRows<import('@/lib/types').RevisionItem>('revisionItems')
}

export function useResources() {
  return useRows<import('@/lib/types').Resource>('resources')
}

export function useNotes() {
  return useRows<import('@/lib/types').Note>('notes')
}

export function useDayMarks() {
  return useRows<import('@/lib/types').DayMark>('dayMarks')
}

export function useNotices() {
  return useRows<import('@/lib/types').Notice>('notices')
}

export function useWorlds() {
  return useRows<import('@/lib/types').World>('worlds')
}

export function useXpEvents() {
  return useRows<import('@/lib/types').XpEvent>('xpEvents')
}

export function useBadges() {
  return useRows<import('@/lib/types').BadgeAward>('badges')
}

// Re-exported so screens can keep importing writes from one place.
export { repo }
