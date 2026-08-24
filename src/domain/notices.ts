import { daysBetween } from '@/lib/date'
import { CATEGORIES, type Category, type ISODate, type Notice, type NoticeKind } from '@/lib/types'

/**
 * Deadlines are grouped by how much trouble they are, not by date.
 *
 * A flat chronological list buries the thing due in two hours under the thing
 * due in an hour, and reads the same whether you are on top of the term or
 * three weeks behind. Buckets make "am I in trouble" answerable at a glance.
 */
export const URGENCY_BUCKETS = [
  'overdue',
  'today',
  'tomorrow',
  'week',
  'later',
  'done',
] as const
export type UrgencyBucket = (typeof URGENCY_BUCKETS)[number]

export const BUCKET_LABEL: Record<UrgencyBucket, string> = {
  overdue: 'Overdue',
  today: 'Due today',
  tomorrow: 'Due tomorrow',
  week: 'This week',
  later: 'Later',
  done: 'Done',
}

export const BUCKET_TONE: Record<UrgencyBucket, string> = {
  overdue: 'bg-danger text-danger-fg',
  today: 'bg-warn text-warn-fg',
  tomorrow: 'bg-warn-soft text-warn-soft-fg',
  week: 'bg-primary-soft text-primary-soft-fg',
  later: 'bg-surface-2 text-muted',
  done: 'bg-success-soft text-success-soft-fg',
}

export function bucketFor(notice: Notice, onDate: ISODate): UrgencyBucket {
  if (notice.done) return 'done'
  const days = daysBetween(onDate, notice.dueDate)
  if (days < 0) return 'overdue'
  if (days === 0) return 'today'
  if (days === 1) return 'tomorrow'
  if (days <= 7) return 'week'
  return 'later'
}

/** "3d overdue" / "today" / "in 5d" — how people actually say it. */
export function whenLabel(dueDate: ISODate, onDate: ISODate): string {
  const days = daysBetween(onDate, dueDate)
  if (days < 0) return `${Math.abs(days)}d overdue`
  if (days === 0) return 'today'
  if (days === 1) return 'tomorrow'
  if (days <= 30) return `in ${days}d`
  const weeks = Math.round(days / 7)
  return weeks <= 8 ? `in ${weeks}w` : `in ${Math.round(days / 30)}mo`
}

/* ------------------------------------------------------ timed deadlines */

/**
 * The exact instant a deadline falls, when it has a cut-off time.
 *
 * Returns null for date-only deadlines: "sometime on Thursday" has no hour, so
 * counting down to one would be inventing precision that isn't there.
 */
export function deadlineInstant(notice: Notice): Date | null {
  if (!notice.dueTime) return null
  const [h, m] = notice.dueTime.split(':').map(Number)
  if (Number.isNaN(h) || Number.isNaN(m)) return null
  const d = new Date(`${notice.dueDate}T00:00:00`)
  d.setHours(h, m, 0, 0)
  return d
}

/** Milliseconds until the cut-off. Negative once it has passed. */
export function msRemaining(notice: Notice, at: Date = new Date()): number | null {
  const instant = deadlineInstant(notice)
  return instant ? instant.getTime() - at.getTime() : null
}

/**
 * How hot a timed deadline is.
 *
 * Only ever applies to deadlines with a cut-off — a date-only item is "today"
 * all day and escalating it hourly would be noise.
 */
export const HEAT_LEVELS = ['none', 'soon', 'urgent', 'imminent', 'passed'] as const
export type Heat = (typeof HEAT_LEVELS)[number]

const HOUR = 3_600_000

export function heatFor(notice: Notice, at: Date = new Date()): Heat {
  if (notice.done) return 'none'
  const ms = msRemaining(notice, at)
  if (ms === null) return 'none'
  if (ms < 0) return 'passed'
  if (ms < HOUR) return 'imminent'
  if (ms < 3 * HOUR) return 'urgent'
  if (ms < 8 * HOUR) return 'soon'
  return 'none'
}

/** `2h 14m`, `48m`, `<1m`. Coarse on purpose — seconds would only twitch. */
export function formatCountdown(ms: number): string {
  const abs = Math.abs(ms)
  const mins = Math.floor(abs / 60_000)
  if (mins < 1) return '<1m'
  const h = Math.floor(mins / 60)
  const m = mins % 60
  if (h === 0) return `${m}m`
  if (h < 24) return m === 0 ? `${h}h` : `${h}h ${m}m`
  return `${Math.floor(h / 24)}d ${h % 24}h`
}

/**
 * The countdown shown on a card, or null when the deadline has no hour and the
 * bucket label already says everything useful.
 */
export function countdownLabel(notice: Notice, at: Date = new Date()): string | null {
  const ms = msRemaining(notice, at)
  if (ms === null || notice.done) return null
  return ms < 0 ? `${formatCountdown(ms)} late` : `in ${formatCountdown(ms)}`
}

export interface NoticeFilter {
  category?: Category | 'all'
  kind?: NoticeKind
  /** Completed deadlines are hidden unless asked for. */
  includeDone?: boolean
  search?: string
}

export function filterNotices(notices: Notice[], filter: NoticeFilter): Notice[] {
  const needle = filter.search?.trim().toLowerCase()
  return notices.filter((n) => {
    if (n.deletedAt) return false
    if (!filter.includeDone && n.done) return false
    if (filter.category && filter.category !== 'all' && n.category !== filter.category) return false
    if (filter.kind && n.kind !== filter.kind) return false
    if (needle) {
      const hay = `${n.title} ${n.notes ?? ''}`.toLowerCase()
      if (!hay.includes(needle)) return false
    }
    return true
  })
}

export interface NoticeGroup {
  bucket: UrgencyBucket
  items: Notice[]
}

/**
 * Buckets in urgency order, dropping any that are empty so the page has no
 * dead headings.
 */
export function groupNotices(notices: Notice[], onDate: ISODate): NoticeGroup[] {
  const byBucket = new Map<UrgencyBucket, Notice[]>()
  for (const n of notices) {
    const b = bucketFor(n, onDate)
    byBucket.set(b, [...(byBucket.get(b) ?? []), n])
  }

  return URGENCY_BUCKETS.flatMap((bucket) => {
    const items = byBucket.get(bucket)
    if (!items || items.length === 0) return []
    // Soonest first inside a bucket; done items show most recent first.
    const sorted = [...items].sort((a, b) =>
      bucket === 'done'
        ? b.dueDate.localeCompare(a.dueDate)
        : a.dueDate.localeCompare(b.dueDate),
    )
    return [{ bucket, items: sorted }]
  })
}

/**
 * Counts per category, for the filter chips.
 *
 * The zero map is built from CATEGORIES rather than written out, so adding a
 * category cannot leave a key undefined and turn its chip into "NaN".
 */
export function countByCategory(notices: Notice[]): Record<Category, number> {
  const zero = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>
  return notices.reduce((acc, n) => {
    if (!n.deletedAt && !n.done) acc[n.category] += 1
    return acc
  }, zero)
}
