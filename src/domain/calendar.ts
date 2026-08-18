import { addDaysISO, instantToISODate, weekBounds } from '@/lib/date'
import { occursOn } from './recurrence'
import type { FocusSession, ISODate, Task } from '@/lib/types'

/**
 * Calendar layout.
 *
 * Two lanes per day: what was planned and what actually happened. Keeping
 * them side by side rather than overlaid is the whole point — the gap between
 * the two is the thing worth looking at.
 */

/** Minutes from midnight, from an `HH:mm` string. */
export function minutesFromTime(time: string | null | undefined): number | null {
  if (!time) return null
  const [h, m] = time.split(':').map(Number)
  if (Number.isNaN(h) || Number.isNaN(m)) return null
  return h * 60 + m
}

export interface PlacedTask {
  task: Task
  /** Minutes from midnight. */
  start: number
  duration: number
}

export interface PlacedSession {
  session: FocusSession
  start: number
  duration: number
}

export interface CalendarDay {
  date: ISODate
  /** Tasks with a scheduled time, positioned on the grid. */
  timed: PlacedTask[]
  /** Tasks due that day with no time — they get a strip above the grid. */
  untimed: Task[]
  sessions: PlacedSession[]
  plannedMinutes: number
  loggedMinutes: number
}

const DEFAULT_TASK_MINUTES = 45

/**
 * Places everything that belongs to one day.
 *
 * A task without an estimate still needs a height, so it gets a default block
 * rather than a zero-height sliver that cannot be clicked.
 */
export function layoutDay(
  date: ISODate,
  tasks: Task[],
  sessions: FocusSession[],
  dayStartHour: number,
): CalendarDay {
  const onThisDay = tasks.filter((t) => !t.deletedAt && occursOn(t, date))

  const timed: PlacedTask[] = []
  const untimed: Task[] = []

  for (const task of onThisDay) {
    const start = minutesFromTime(task.scheduledTime)
    if (start === null) untimed.push(task)
    else timed.push({ task, start, duration: task.estimatedMinutes ?? DEFAULT_TASK_MINUTES })
  }

  const placed: PlacedSession[] = []
  for (const s of sessions) {
    if (!s.endedAt || s.deletedAt) continue
    if (instantToISODate(s.startedAt, dayStartHour) !== date) continue
    const at = new Date(s.startedAt)
    placed.push({
      session: s,
      start: at.getHours() * 60 + at.getMinutes(),
      // A session under a few minutes would be invisible; give it a floor so
      // it can still be seen and hovered.
      duration: Math.max(12, Math.round(s.durationSec / 60)),
    })
  }

  return {
    date,
    timed: timed.sort((a, b) => a.start - b.start),
    untimed,
    sessions: placed.sort((a, b) => a.start - b.start),
    plannedMinutes: timed.reduce((n, t) => n + t.duration, 0),
    loggedMinutes: placed.reduce((n, s) => n + Math.round(s.session.durationSec / 60), 0),
  }
}

export function weekDays(anchor: ISODate): ISODate[] {
  const { start } = weekBounds(anchor)
  return Array.from({ length: 7 }, (_, i) => addDaysISO(start, i))
}

/**
 * The hour range worth drawing.
 *
 * Rendering all 24 hours wastes most of the screen on time nobody studies in,
 * so the grid spans only what the day actually contains, padded by an hour and
 * never narrower than a sensible working window.
 */
export function visibleHours(days: CalendarDay[]): { from: number; to: number } {
  let min = 9
  let max = 18

  for (const day of days) {
    for (const t of day.timed) {
      min = Math.min(min, Math.floor(t.start / 60))
      max = Math.max(max, Math.ceil((t.start + t.duration) / 60))
    }
    for (const s of day.sessions) {
      min = Math.min(min, Math.floor(s.start / 60))
      max = Math.max(max, Math.ceil((s.start + s.duration) / 60))
    }
  }

  return { from: Math.max(0, min - 1), to: Math.min(24, max + 1) }
}

/** How the planned and logged totals compare, for the day's summary line. */
export function dayVerdict(day: CalendarDay): string {
  if (day.plannedMinutes === 0 && day.loggedMinutes === 0) return 'nothing planned or logged'
  if (day.plannedMinutes === 0) return `${day.loggedMinutes}m logged, none of it planned`
  if (day.loggedMinutes === 0) return `${day.plannedMinutes}m planned, nothing logged yet`
  const pct = Math.round((day.loggedMinutes / day.plannedMinutes) * 100)
  return `${day.loggedMinutes}m logged against ${day.plannedMinutes}m planned · ${pct}%`
}
