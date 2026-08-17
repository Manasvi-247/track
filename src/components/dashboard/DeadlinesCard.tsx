'use client'

import Link from 'next/link'
import { Button } from 'antd'
import { AlertTriangle, ClipboardList } from 'lucide-react'
import { CalendarFigure } from '@/components/figures/Figures'
import { CATEGORY_TONE, NOTICE_KIND_LABELS } from '@/lib/notices'
import { daysBetween } from '@/lib/date'
import type { ISODate, Notice } from '@/lib/types'

/** "in 3d" / "tomorrow" / "2d overdue" — the phrasing people actually use. */
function whenLabel(days: number): string {
  if (days < 0) return `${Math.abs(days)}d overdue`
  if (days === 0) return 'due today'
  if (days === 1) return 'tomorrow'
  return `in ${days}d`
}

/**
 * The next few deadlines.
 *
 * Ordered by urgency rather than by category, because the question this card
 * answers is "what bites me first", not "what belongs to which programme".
 */
export function DeadlinesCard({ notices, today }: { notices: Notice[]; today: ISODate }) {
  const upcoming = notices
    .filter((n) => !n.deletedAt && !n.done)
    .sort((a, b) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0))
    .slice(0, 3)

  return (
    <div className="card flex flex-col p-4" data-tone="pink">
      <div className="card-label mb-2.5 flex items-center gap-2">
        <ClipboardList size={13} /> Deadlines
        <span className="flex-1" />
        <Link href="/app/notices" className="text-[10.5px] font-medium text-primary-soft-fg hover:underline">
          Board →
        </Link>
      </div>

      {upcoming.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-2 text-center">
          <CalendarFigure size={84} />
          <p className="text-[12px] text-muted">Nothing due. Add tests, assignments and forms.</p>
          <Link href="/app/notices">
            <Button size="small" shape="round">
              Add a deadline
            </Button>
          </Link>
        </div>
      ) : (
        <>
          <div className="flex-1 space-y-1.5">
            {upcoming.map((n) => {
              const days = daysBetween(today, n.dueDate)
              const overdue = days < 0
              const urgent = days >= 0 && days <= 2
              return (
                <Link
                  key={n.id}
                  href="/app/notices"
                  className="flex items-center gap-2 rounded-[9px] px-2 py-1.5 transition-colors hover:bg-surface-2"
                >
                  <span className={`chip shrink-0 ${CATEGORY_TONE[n.category]}`}>{n.category}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px]">{n.title}</span>
                    <span className="block text-[10.5px] text-muted">
                      {NOTICE_KIND_LABELS[n.kind]}
                    </span>
                  </span>
                  <span
                    className={`chip shrink-0 ${
                      overdue
                        ? 'bg-danger text-danger-fg'
                        : urgent
                          ? 'bg-warn text-warn-fg'
                          : 'bg-surface-2 text-muted'
                    }`}
                  >
                    {overdue && <AlertTriangle size={9} />}
                    {whenLabel(days)}
                  </span>
                </Link>
              )
            })}
          </div>

          <Link href="/app/notices" className="mt-3">
            <Button size="small" shape="round" block>
              See all deadlines
            </Button>
          </Link>
        </>
      )}
    </div>
  )
}
