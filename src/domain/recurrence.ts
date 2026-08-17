import { differenceInCalendarMonths, getDate, getDay } from 'date-fns'
import { daysBetween, fromISODate, toISODate } from '@/lib/date'
import type { ISODate, Task } from '@/lib/types'

/**
 * Does a task have an occurrence on `date`?
 *
 * Recurring tasks are stored once, as a series. Concrete occurrences are
 * derived on read and their completion state lives in `taskCompletions`, so
 * ticking off Tuesday never touches Wednesday.
 */
export function occursOn(task: Task, date: ISODate): boolean {
  const rec = task.recurrence

  if (!rec) return task.scheduledDate === date

  const anchor = task.scheduledDate ?? toISODate(new Date(task.createdAt))
  const offset = daysBetween(anchor, date)
  if (offset < 0) return false
  if (rec.until && date > rec.until) return false

  const interval = Math.max(1, rec.interval)
  const target = fromISODate(date)

  switch (rec.freq) {
    case 'daily':
      return offset % interval === 0

    case 'weekly': {
      const weekdays = rec.byWeekday?.length ? rec.byWeekday : [getDay(fromISODate(anchor))]
      if (!weekdays.includes(getDay(target))) return false
      // Compare Monday-aligned week numbers so the interval counts weeks, not days.
      const weeksApart = Math.floor(mondayIndex(date) - mondayIndex(anchor))
      return weeksApart >= 0 && weeksApart % interval === 0
    }

    case 'monthly': {
      const dayOfMonth = rec.byMonthDay ?? getDate(fromISODate(anchor))
      if (getDate(target) !== dayOfMonth) return false
      const monthsApart = differenceInCalendarMonths(target, fromISODate(anchor))
      return monthsApart >= 0 && monthsApart % interval === 0
    }

    default:
      return false
  }
}

/** Whole weeks since the epoch, Monday-aligned. */
function mondayIndex(date: ISODate): number {
  const d = fromISODate(date)
  const dayOffset = (getDay(d) + 6) % 7 // Monday = 0
  return Math.floor((d.getTime() / 86_400_000 - dayOffset) / 7)
}

/** Every date in `[start, end]` on which the task occurs. */
export function occurrencesBetween(task: Task, start: ISODate, end: ISODate): ISODate[] {
  const out: ISODate[] = []
  const span = daysBetween(start, end)
  if (span < 0) return out
  const d = fromISODate(start)
  for (let i = 0; i <= span; i++) {
    const iso = toISODate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + i))
    if (occursOn(task, iso)) out.push(iso)
  }
  return out
}

/** Human-readable summary for the task list, e.g. "Every 2 weeks · Mon, Wed". */
export function describeRecurrence(task: Task): string | null {
  const rec = task.recurrence
  if (!rec) return null
  const n = Math.max(1, rec.interval)
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

  if (rec.freq === 'daily') return n === 1 ? 'Every day' : `Every ${n} days`

  if (rec.freq === 'weekly') {
    const every = n === 1 ? 'Every week' : `Every ${n} weeks`
    const days = rec.byWeekday?.length
      ? ` · ${[...rec.byWeekday].sort().map((d) => names[d]).join(', ')}`
      : ''
    return every + days
  }

  return n === 1 ? 'Every month' : `Every ${n} months`
}
