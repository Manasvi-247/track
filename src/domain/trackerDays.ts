import { format } from 'date-fns'
import { fromISODate } from '@/lib/date'
import type { ISODate, Tracker, TrackerColumn, TrackerEntry, World } from '@/lib/types'

/**
 * The day filter on the Trackers page.
 *
 * A tracker row is dated, so "one day's rows" is just a filter on that date.
 * When the tracker is a world's problem list, its dates are plan days and get
 * the plan's name for them ("Day 3 · Arrays · 28 Dec") instead of a bare date.
 */

export interface DayOption {
  value: ISODate
  label: string
  /** Rows on this date. */
  count: number
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

/** A ?day= value, if it is a well-formed date. */
export function parseDayParam(raw: string | null | undefined): ISODate | null {
  return raw && ISO_DAY.test(raw) ? raw : null
}

/** The label for one date: "Fri 26 Dec", or the world's "Day 1 · topic · 26 Dec". */
export function dayLabel(date: ISODate, world?: World | null): string {
  const d = fromISODate(date)
  if (world) {
    const days = [...world.days].sort((a, b) => a.date.localeCompare(b.date))
    const index = days.findIndex((x) => x.date === date)
    if (index >= 0) {
      const topic = days[index].topic.trim()
      return [`Day ${index + 1}`, topic, format(d, 'd MMM')].filter(Boolean).join(' · ')
    }
  }
  return format(d, 'EEE d MMM')
}

/**
 * One option per distinct date that has rows, oldest first. A selected date
 * with no rows (a link to an empty plan day, say) is kept in the list so the
 * picker can still name it.
 */
export function dayOptions(
  entries: TrackerEntry[],
  world?: World | null,
  selected?: ISODate | null,
): DayOption[] {
  const counts = new Map<ISODate, number>()
  for (const e of entries) {
    if (e.deletedAt) continue
    counts.set(e.date, (counts.get(e.date) ?? 0) + 1)
  }
  if (selected && !counts.has(selected)) counts.set(selected, 0)
  return [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([value, count]) => ({ value, count, label: dayLabel(value, world) }))
}

/** The option before and after `selected`, for the arrows. */
export function stepDay(
  options: DayOption[],
  selected: ISODate,
): { prev: ISODate | null; next: ISODate | null } {
  let prev: ISODate | null = null
  let next: ISODate | null = null
  for (const o of options) {
    if (o.count === 0 && o.value !== selected) continue
    if (o.value < selected) prev = o.value
    else if (o.value > selected && next === null) next = o.value
  }
  return { prev, next }
}

/** The column that says a row is done: the world's, else the first checkbox. */
export function solvedColumn(tracker: Tracker, world?: World | null): TrackerColumn | null {
  const checkboxes = tracker.columns.filter((c) => c.kind === 'checkbox')
  if (world) {
    const own = checkboxes.find((c) => c.id === world.solvedColumnId)
    if (own) return own
  }
  return checkboxes[0] ?? null
}

/** "3/5 solved" for one day's rows, or null when there is nothing to tick. */
export function solvedSummary(
  rows: TrackerEntry[],
  column: TrackerColumn | null,
): { solved: number; total: number } | null {
  if (!column || rows.length === 0) return null
  const solved = rows.filter((r) => r.values[column.id] === true).length
  return { solved, total: rows.length }
}
