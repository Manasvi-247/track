import { addDaysISO, dateRange, instantToISODate, weekBounds } from '@/lib/date'
import type {
  Distraction,
  DistractionReason,
  FocusSession,
  ISODate,
  Task,
  TaskCompletion,
  TaskCategory,
} from '@/lib/types'

/**
 * Aggregations behind the Insights page.
 *
 * All pure and all range-bounded: every function takes the window it should
 * consider, so a chart can never quietly include data the axis doesn't cover.
 */

export interface DayPoint {
  date: ISODate
  label: string
  minutes: number
  completions: number
}

/**
 * Every day in the window, including the empty ones.
 *
 * Gaps matter here — a line that skips blank days draws a flattering picture
 * of a week you mostly missed.
 */
export function dailySeries(
  sessions: FocusSession[],
  completions: TaskCompletion[],
  from: ISODate,
  to: ISODate,
  dayStartHour: number,
): DayPoint[] {
  const minutes = new Map<ISODate, number>()
  const done = new Map<ISODate, number>()

  for (const s of sessions) {
    if (!s.endedAt || s.deletedAt) continue
    const day = instantToISODate(s.startedAt, dayStartHour)
    if (day < from || day > to) continue
    minutes.set(day, (minutes.get(day) ?? 0) + s.durationSec / 60)
  }

  for (const c of completions) {
    if (c.deletedAt || c.status !== 'done') continue
    if (c.date < from || c.date > to) continue
    done.set(c.date, (done.get(c.date) ?? 0) + 1)
  }

  return dateRange(from, to).map((date) => ({
    date,
    label: date.slice(5),
    minutes: Math.round(minutes.get(date) ?? 0),
    completions: done.get(date) ?? 0,
  }))
}

/**
 * Trailing average over `window` days.
 *
 * Trailing rather than centred: a centred average would need days that have
 * not happened yet, and the last point is the one people read.
 */
export function rollingAverage(points: DayPoint[], window = 7): { label: string; avg: number }[] {
  return points.map((p, i) => {
    const start = Math.max(0, i - window + 1)
    const slice = points.slice(start, i + 1)
    const total = slice.reduce((n, x) => n + x.minutes, 0)
    return { label: p.label, avg: Math.round((total / slice.length) * 10) / 10 }
  })
}

export interface HourPoint {
  hour: number
  label: string
  minutes: number
}

/**
 * Focus by hour of day, attributed to the hour a session started.
 *
 * Splitting a long session across the hours it spans would be more accurate
 * and less useful: the question is "when do I sit down to work", and the
 * start time answers it.
 */
export function focusByHour(sessions: FocusSession[], from: ISODate, to: ISODate): HourPoint[] {
  const totals = new Array(24).fill(0)
  for (const s of sessions) {
    if (!s.endedAt || s.deletedAt) continue
    const at = new Date(s.startedAt)
    const day = instantToISODate(s.startedAt, 0)
    if (day < from || day > to) continue
    totals[at.getHours()] += s.durationSec / 60
  }
  return totals.map((minutes, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}`,
    minutes: Math.round(minutes),
  }))
}

/** The hour with the most logged focus, or null when there is none. */
export function goldenHour(points: HourPoint[]): HourPoint | null {
  const best = points.reduce((a, b) => (b.minutes > a.minutes ? b : a), points[0])
  return best && best.minutes > 0 ? best : null
}

export interface WeekPoint {
  week: ISODate
  label: string
  done: number
  minutes: number
}

export function weeklySummary(points: DayPoint[]): WeekPoint[] {
  const byWeek = new Map<ISODate, { done: number; minutes: number }>()
  for (const p of points) {
    const { start } = weekBounds(p.date)
    const cur = byWeek.get(start) ?? { done: 0, minutes: 0 }
    byWeek.set(start, { done: cur.done + p.completions, minutes: cur.minutes + p.minutes })
  }
  return [...byWeek.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([week, v]) => ({ week, label: week.slice(5), ...v }))
}

export interface Slice {
  name: string
  value: number
}

export const DISTRACTION_LABEL: Record<DistractionReason, string> = {
  phone: 'Phone',
  social: 'Social',
  people: 'People',
  snack: 'Snack',
  daydream: 'Daydream',
  other: 'Other',
}

export function distractionsByReason(
  distractions: Distraction[],
  from: ISODate,
  to: ISODate,
): Slice[] {
  const counts = new Map<string, number>()
  for (const d of distractions) {
    if (d.deletedAt) continue
    const day = instantToISODate(d.at, 0)
    if (day < from || day > to) continue
    const name = DISTRACTION_LABEL[d.reason]
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
}

/**
 * Completed tasks by category.
 *
 * Joins completions back to their task, since the completion row records the
 * occurrence rather than what kind of work it was.
 */
export function completionsByCategory(
  completions: TaskCompletion[],
  tasks: Task[],
  categories: TaskCategory[],
  from: ISODate,
  to: ISODate,
): Slice[] {
  const taskById = new Map(tasks.map((t) => [t.id, t]))
  const nameById = new Map(categories.map((c) => [c.id, c.name]))
  const counts = new Map<string, number>()

  for (const c of completions) {
    if (c.deletedAt || c.status !== 'done') continue
    if (c.date < from || c.date > to) continue
    const task = taskById.get(c.taskId)
    const name = task ? (nameById.get(task.categoryId) ?? 'Uncategorised') : 'Uncategorised'
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }

  return [...counts.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
}

export interface Headline {
  totalMinutes: number
  totalSessions: number
  totalCompletions: number
  activeDays: number
  /** Mean over days with any activity, not over the whole window. */
  averageOnActiveDays: number
  distractions: number
  /** Distractions per hour of focus — the interruption rate. */
  distractionsPerHour: number
}

export function headline(
  points: DayPoint[],
  sessions: FocusSession[],
  distractions: Distraction[],
  from: ISODate,
  to: ISODate,
  dayStartHour: number,
): Headline {
  const totalMinutes = points.reduce((n, p) => n + p.minutes, 0)
  const totalCompletions = points.reduce((n, p) => n + p.completions, 0)
  const activeDays = points.filter((p) => p.minutes > 0 || p.completions > 0).length

  const totalSessions = sessions.filter((s) => {
    if (!s.endedAt || s.deletedAt) return false
    const day = instantToISODate(s.startedAt, dayStartHour)
    return day >= from && day <= to
  }).length

  const inRange = distractions.filter((d) => {
    if (d.deletedAt) return false
    const day = instantToISODate(d.at, 0)
    return day >= from && day <= to
  }).length

  return {
    totalMinutes,
    totalSessions,
    totalCompletions,
    activeDays,
    // Averaging over the whole window punishes you for the days you never
    // intended to work; averaging over active days answers "when I do sit
    // down, how long for".
    averageOnActiveDays: activeDays === 0 ? 0 : Math.round(totalMinutes / activeDays),
    distractions: inRange,
    distractionsPerHour:
      totalMinutes === 0 ? 0 : Math.round((inRange / (totalMinutes / 60)) * 10) / 10,
  }
}

/** Window presets offered on the page. */
export const RANGES = [
  { key: '30d', label: '30 days', days: 30 },
  { key: '90d', label: '90 days', days: 90 },
  { key: '365d', label: 'Year', days: 365 },
] as const

export type RangeKey = (typeof RANGES)[number]['key']

export function rangeBounds(key: RangeKey, today: ISODate): { from: ISODate; to: ISODate } {
  const days = RANGES.find((r) => r.key === key)?.days ?? 30
  return { from: addDaysISO(today, -(days - 1)), to: today }
}
