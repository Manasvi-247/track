import { addDaysISO, daysBetween, instantToISODate, today } from '@/lib/date'
import type { FocusSession, ISODate, TaskCompletion } from '@/lib/types'

/** Per-day activity totals, keyed by logical date. */
export type DayActivity = Record<ISODate, { focusMinutes: number; completions: number }>

export function buildDayActivity(
  sessions: FocusSession[],
  completions: TaskCompletion[],
  dayStartHour: number,
): DayActivity {
  const out: DayActivity = {}
  const bucket = (d: ISODate) => (out[d] ??= { focusMinutes: 0, completions: 0 })

  for (const s of sessions) {
    if (!s.endedAt || s.durationSec <= 0) continue
    bucket(instantToISODate(s.startedAt, dayStartHour)).focusMinutes += s.durationSec / 60
  }

  for (const c of completions) {
    if (c.status !== 'done') continue
    bucket(c.date).completions += 1
  }

  return out
}

/** A day counts if it has a completed task or enough focus minutes on its own. */
export function isActiveDay(
  activity: DayActivity,
  date: ISODate,
  streakMinMinutes: number,
): boolean {
  const day = activity[date]
  if (!day) return false
  return day.completions > 0 || day.focusMinutes >= streakMinMinutes
}

export interface StreakInfo {
  current: number
  longest: number
  /** True when today itself is already active. */
  todayActive: boolean
  /** Excused days that were stepped over inside the current streak. */
  excusedInStreak: number
}

/**
 * Current and longest streak.
 *
 * Two kinds of day never break a streak:
 *   - today, before it is over — the count simply resumes from yesterday
 *   - an excused day (office, sick, travel, day off) — the streak steps over it
 *
 * Excused days do not add to the count either. Showing up to the office
 * shouldn't earn credit, but it shouldn't wipe out three weeks of work either.
 */
export function computeStreaks(
  activity: DayActivity,
  streakMinMinutes: number,
  dayStartHour = 0,
  excused: Set<ISODate> = new Set(),
): StreakInfo {
  const now = today(dayStartHour)
  const active = (d: ISODate) => isActiveDay(activity, d, streakMinMinutes)
  const todayActive = active(now)

  if (Object.keys(activity).length === 0 && excused.size === 0) {
    return { current: 0, longest: 0, todayActive: false, excusedInStreak: 0 }
  }

  // Walk backwards from today, stepping over excused days.
  let current = 0
  let excusedInStreak = 0
  let cursor = todayActive ? now : addDaysISO(now, -1)
  // A run of excused days at the very start shouldn't invent a streak from
  // nothing, so only count them once at least one active day is behind them.
  let pendingExcused = 0
  while (true) {
    if (active(cursor)) {
      current++
      excusedInStreak += pendingExcused
      pendingExcused = 0
    } else if (excused.has(cursor)) {
      pendingExcused++
    } else {
      break
    }
    cursor = addDaysISO(cursor, -1)
  }

  // Longest run over the full history, applying the same step-over rule.
  const known = [...new Set([...Object.keys(activity), ...excused])].sort()
  let longest = 0
  let run = 0
  let prev: ISODate | null = null
  let gapExcused = 0
  for (const d of known) {
    const isActive = active(d)
    const isExcused = !isActive && excused.has(d)
    if (!isActive && !isExcused) continue

    const contiguous = prev !== null && daysBetween(prev, d) === 1
    if (isExcused) {
      // Only carries the run forward if it is contiguous with what came before.
      if (contiguous) gapExcused++
      else {
        run = 0
        gapExcused = 0
      }
    } else {
      run = contiguous ? run + 1 : 1
      gapExcused = 0
      longest = Math.max(longest, run)
    }
    prev = d
  }

  return {
    current,
    longest: Math.max(longest, current),
    todayActive,
    excusedInStreak,
  }
}

/** Set of dates that are excused from breaking a streak. */
export function excusedDates(marks: { date: ISODate; deletedAt?: string | null }[]): Set<ISODate> {
  return new Set(marks.filter((m) => !m.deletedAt).map((m) => m.date))
}

/** Bucket a day's activity into the 5-step heatmap scale (0 = empty). */
export function heatLevel(
  activity: DayActivity,
  date: ISODate,
  streakMinMinutes: number,
): 0 | 1 | 2 | 3 | 4 {
  const day = activity[date]
  if (!day) return 0
  // Weight a completed task roughly like a short session so both kinds of
  // effort show up on the grid.
  const score = day.focusMinutes + day.completions * 15
  if (score <= 0) return 0
  const unit = Math.max(10, streakMinMinutes)
  if (score < unit) return 1
  if (score < unit * 2.5) return 2
  if (score < unit * 5) return 3
  return 4
}
