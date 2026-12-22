'use client'

import { useEffect, useRef } from 'react'
import { useTablesLoaded, useTaskCompletions, useTasks, useTrackerEntries, useWorlds } from '@/hooks/useData'
import { applyTaskChange, dayTaskChanges } from '@/domain/worldTasks'

/**
 * Keeps each world's day tasks in step with its problems, wherever the
 * problems are ticked: the world page, Trackers, or the API.
 *
 * Mounted once for the whole app, so ticking the last problem of a day from
 * the Trackers page still ticks that day's task. Renders nothing.
 */
export function WorldTaskSync() {
  const worlds = useWorlds()
  const entries = useTrackerEntries()
  const tasks = useTasks()
  const completions = useTaskCompletions()
  const loaded = useTablesLoaded('worlds', 'trackerEntries', 'tasks', 'taskCompletions')
  const previous = useRef(new Map<string, boolean>())
  const inFlight = useRef(new Set<string>())

  useEffect(() => {
    // Nothing to compare until everything has loaded; judging half-loaded
    // lists would record solved days as "not solved" and miss the first tick.
    if (!loaded || worlds.length === 0) return
    const { changes, next } = dayTaskChanges(worlds, entries, tasks, completions, previous.current)
    previous.current = next
    for (const change of changes) {
      const date = change.task.scheduledDate ?? change.completion?.date
      if (!date || inFlight.current.has(change.task.id)) continue
      inFlight.current.add(change.task.id)
      void applyTaskChange(change, date)
        .catch(() => {})
        .finally(() => inFlight.current.delete(change.task.id))
    }
  }, [loaded, worlds, entries, tasks, completions])

  return null
}
