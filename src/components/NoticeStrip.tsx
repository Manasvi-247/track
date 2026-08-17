'use client'

import Link from 'next/link'
import { AlertTriangle, CalendarClock } from 'lucide-react'
import { daysBetween } from '@/lib/date'
import { CATEGORY_TONE, NOTICE_KIND_LABELS } from '@/lib/notices'
import type { ISODate, Notice } from '@/lib/types'

/**
 * Today's deadlines, surfaced on the dashboard.
 *
 * Deliberately today only. A rolling ten-day preview turns into wallpaper —
 * the same chips sit there for a week and stop being read, which is exactly
 * when a real deadline slips past. Overdue items are included because they are
 * still today's problem, and they lead the row.
 */
export function NoticeStrip({
  notices,
  today,
  withinDays = 0,
}: {
  notices: Notice[]
  today: ISODate
  /** Days ahead to include. Zero means today and anything already late. */
  withinDays?: number
}) {
  const upcoming = notices
    .filter((n) => !n.deletedAt && !n.done && daysBetween(today, n.dueDate) <= withinDays)
    .sort((a, b) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0))
    .slice(0, 4)

  if (upcoming.length === 0) return null

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <span className="card-label flex items-center gap-1.5">
        <CalendarClock size={13} /> Due today
      </span>

      {upcoming.map((n) => {
        const days = daysBetween(today, n.dueDate)
        const overdue = days < 0
        const urgent = days >= 0 && days <= 2

        return (
          <Link
            key={n.id}
            href="/app/notices"
            className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-[12px]
                        transition-colors hover:border-primary ${
                          overdue
                            ? 'border-danger bg-danger-soft text-danger-soft-fg'
                            : urgent
                              ? 'border-warn bg-warn-soft text-warn-soft-fg'
                              : 'border-border bg-surface'
                        }`}
          >
            {overdue && <AlertTriangle size={12} />}
            <span className={`chip ${CATEGORY_TONE[n.category]}`}>{n.category}</span>
            <b className="font-medium">{n.title}</b>
            <span className="opacity-70">
              {NOTICE_KIND_LABELS[n.kind]} ·{' '}
              {overdue
                ? `${Math.abs(days)}d overdue`
                : days === 0
                  ? 'today'
                  : days === 1
                    ? 'tomorrow'
                    : `in ${days}d`}
            </span>
          </Link>
        )
      })}
    </div>
  )
}
