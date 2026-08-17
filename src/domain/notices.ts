import { daysBetween } from '@/lib/date'
import type { Category, ISODate, Notice, NoticeKind } from '@/lib/types'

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

/** Counts per category, for the filter chips. */
export function countByCategory(notices: Notice[]): Record<Category, number> {
  return notices.reduce(
    (acc, n) => {
      if (!n.deletedAt && !n.done) acc[n.category] += 1
      return acc
    },
    { BITS: 0, SST: 0 } as Record<Category, number>,
  )
}
