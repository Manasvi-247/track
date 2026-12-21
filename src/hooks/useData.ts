'use client'

import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { backendMode, onBackendModeChange, repo } from '@/lib/repo'
import { localRepo } from '@/lib/localRepo'
import { alive } from '@/lib/repoTypes'
import { ensureLoaded, snapshot, subscribe } from '@/lib/tableCache'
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

type CollectionName = Exclude<keyof typeof localRepo, 'settings'>

const EMPTY: readonly never[] = Object.freeze([])

/** Re-renders when the backend flips, so a sign-in swaps the data source. */
function useBackendMode() {
  return useSyncExternalStore(onBackendModeChange, backendMode, () => 'local' as const)
}

function useRows<T extends Entity>(name: CollectionName): T[] {
  const mode = useBackendMode()

  const live = useLiveQuery(
    // Skipped entirely on the server backend rather than querying a database
    // whose contents are no longer what the screen is showing.
    () => (mode === 'local' ? (localRepo[name].all() as unknown as Promise<T[]>) : Promise.resolve(undefined)),
    [mode, name],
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

  return mode === 'server' ? visible : (live ?? [])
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
