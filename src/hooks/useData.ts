'use client'

import { useLiveQuery } from 'dexie-react-hooks'
import { repo } from '@/lib/repo'
import { DEFAULT_SETTINGS, type Settings } from '@/lib/types'
import { now } from '@/lib/id'

/**
 * Live reads.
 *
 * Every hook re-runs automatically when the underlying tables change, so no
 * screen ever has to invalidate or refetch by hand.
 */

const FALLBACK_SETTINGS: Settings = { ...DEFAULT_SETTINGS, updatedAt: now() }

export function useSettings(): Settings {
  return useLiveQuery(() => repo.settings.get(), [], FALLBACK_SETTINGS) ?? FALLBACK_SETTINGS
}

export function useTasks() {
  return useLiveQuery(() => repo.tasks.all(), [], []) ?? []
}

export function useTaskCategories() {
  return useLiveQuery(() => repo.taskCategories.all(), [], []) ?? []
}

export function useTaskCompletions() {
  return useLiveQuery(() => repo.taskCompletions.all(), [], []) ?? []
}

export function useTaskComments(taskId?: string) {
  return (
    useLiveQuery(
      async () => {
        const all = await repo.taskComments.all()
        return all
          .filter((c) => !taskId || c.taskId === taskId)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      },
      [taskId],
      [],
    ) ?? []
  )
}

export function useTaskAttachments(taskId?: string) {
  return (
    useLiveQuery(
      async () => {
        const all = await repo.taskAttachments.all()
        return all.filter((a) => !taskId || a.taskId === taskId)
      },
      [taskId],
      [],
    ) ?? []
  )
}

export function useTaskActivity(taskId?: string) {
  return (
    useLiveQuery(
      async () => {
        const all = await repo.taskActivity.all()
        return all
          .filter((a) => !taskId || a.taskId === taskId)
          .sort((a, b) => b.at.localeCompare(a.at))
      },
      [taskId],
      [],
    ) ?? []
  )
}

export function useTrackers() {
  return useLiveQuery(() => repo.trackers.all(), [], []) ?? []
}

export function useTrackerEntries(trackerId?: string) {
  return (
    useLiveQuery(
      async () => {
        const all = await repo.trackerEntries.all()
        return trackerId ? all.filter((e) => e.trackerId === trackerId) : all
      },
      [trackerId],
      [],
    ) ?? []
  )
}

export function useFocusSessions() {
  return useLiveQuery(() => repo.focusSessions.all(), [], []) ?? []
}

export function useDistractions() {
  return useLiveQuery(() => repo.distractions.all(), [], []) ?? []
}

export function useGoals() {
  return useLiveQuery(() => repo.goals.all(), [], []) ?? []
}

export function useRoutineTemplates() {
  return useLiveQuery(() => repo.routineTemplates.all(), [], []) ?? []
}

export function useRevisionItems() {
  return useLiveQuery(() => repo.revisionItems.all(), [], []) ?? []
}

export function useResources() {
  return useLiveQuery(() => repo.resources.all(), [], []) ?? []
}

export function useNotes() {
  return useLiveQuery(() => repo.notes.all(), [], []) ?? []
}

export function useDayMarks() {
  return useLiveQuery(() => repo.dayMarks.all(), [], []) ?? []
}

export function useNotices() {
  return useLiveQuery(() => repo.notices.all(), [], []) ?? []
}

export function useXpEvents() {
  return useLiveQuery(() => repo.xpEvents.all(), [], []) ?? []
}

export function useBadges() {
  return useLiveQuery(() => repo.badges.all(), [], []) ?? []
}
