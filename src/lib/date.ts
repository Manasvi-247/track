import {
  addDays,
  differenceInCalendarDays,
  endOfMonth,
  endOfWeek,
  format,
  parseISO,
  startOfMonth,
  startOfWeek,
  subDays,
} from 'date-fns'
import type { ISODate, ISODateTime } from './types'

/** Format a Date as `YYYY-MM-DD` in local time. */
export function toISODate(d: Date): ISODate {
  return format(d, 'yyyy-MM-dd')
}

/** Parse a `YYYY-MM-DD` string into a local-midnight Date. */
export function fromISODate(s: ISODate): Date {
  return parseISO(s)
}

/**
 * The "logical" day an instant belongs to.
 *
 * With `dayStartHour = 4`, anything before 4 AM still counts as the previous
 * day — so a 1 AM study session lands on the day it feels like, not the day
 * the clock says.
 */
export function logicalDate(instant: Date, dayStartHour: number): ISODate {
  const shifted = instant.getHours() < dayStartHour ? subDays(instant, 1) : instant
  return toISODate(shifted)
}

/** Today, respecting `dayStartHour`. */
export function today(dayStartHour = 0): ISODate {
  return logicalDate(new Date(), dayStartHour)
}

export function daysBetween(a: ISODate, b: ISODate): number {
  return differenceInCalendarDays(fromISODate(b), fromISODate(a))
}

export function addDaysISO(d: ISODate, n: number): ISODate {
  return toISODate(addDays(fromISODate(d), n))
}

/** Monday-based week bounds for a given day. */
export function weekBounds(d: ISODate): { start: ISODate; end: ISODate } {
  const date = fromISODate(d)
  return {
    start: toISODate(startOfWeek(date, { weekStartsOn: 1 })),
    end: toISODate(endOfWeek(date, { weekStartsOn: 1 })),
  }
}

export function monthBounds(d: ISODate): { start: ISODate; end: ISODate } {
  const date = fromISODate(d)
  return { start: toISODate(startOfMonth(date)), end: toISODate(endOfMonth(date)) }
}

/** Inclusive list of dates from `start` to `end`. */
export function dateRange(start: ISODate, end: ISODate): ISODate[] {
  const out: ISODate[] = []
  let cur = start
  // Guard against an inverted range producing an infinite loop.
  const span = daysBetween(start, end)
  if (span < 0) return out
  for (let i = 0; i <= span; i++) {
    out.push(cur)
    cur = addDaysISO(cur, 1)
  }
  return out
}

/** `9012` → `2h 30m`; `95` → `1m`. Used for totals, not the live timer. */
export function formatMinutes(totalMinutes: number): string {
  const m = Math.round(totalMinutes)
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  const rem = m % 60
  return rem === 0 ? `${h}h` : `${h}h ${rem}m`
}

/** `3671` → `01:01:11`, always with a leading hour once past an hour. */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(sec).padStart(2, '0')
  return h > 0 ? `${String(h).padStart(2, '0')}:${mm}:${ss}` : `${mm}:${ss}`
}

export function prettyDate(d: ISODate): string {
  return format(fromISODate(d), 'EEE, MMM d')
}

export function instantToISODate(t: ISODateTime, dayStartHour = 0): ISODate {
  return logicalDate(new Date(t), dayStartHour)
}
