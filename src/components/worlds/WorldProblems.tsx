'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Button, Input, Segmented, Tooltip } from 'antd'
import { ChevronRight, ExternalLink, Search } from 'lucide-react'
import { solvedOf, type DayProgress } from '@/domain/worlds'
import { prettyDate } from '@/lib/date'
import type { ISODate, TrackerEntry, World } from '@/lib/types'
import { LoadPill, ProblemRow, problemName } from './WorldShared'

export type ProblemFilter = 'all' | 'todo' | 'solved'

/**
 * Every problem in the plan, grouped by its day.
 *
 * Only the tick lives here; the rest of a problem's columns (time, difficulty,
 * link) stay in the tracker, which is the better editor for a table.
 */
export function WorldProblems({
  world,
  days,
  filter,
  onFilter,
  query,
  onQuery,
  busy,
  onToggle,
  todayDate,
}: {
  world: World
  days: DayProgress[]
  todayDate: ISODate
  filter: ProblemFilter
  onFilter: (f: ProblemFilter) => void
  query: string
  onQuery: (q: string) => void
  busy: ReadonlySet<string>
  onToggle: (e: TrackerEntry) => void
}) {
  const q = query.trim().toLowerCase()
  const keep = (e: TrackerEntry) => {
    const solved = solvedOf(world, e)
    if (filter === 'todo' && solved) return false
    if (filter === 'solved' && !solved) return false
    return !q || problemName(world, e).toLowerCase().includes(q)
  }

  const groups = days
    .map((d) => ({ day: d, rows: d.problems.filter(keep) }))
    .filter((g) => g.rows.length > 0)

  // Start with only the day you are on open: 300 problems at once is a wall.
  const [open, setOpen] = useState<Set<ISODate>>(() => {
    const current =
      days.find((d) => d.day.date >= todayDate && !d.done) ??
      days.find((d) => !d.done) ??
      days[0]
    return new Set(current ? [current.day.date] : [])
  })
  // A search is looking for something, so every matching day opens.
  const searching = q.length > 0
  const isOpen = (d: ISODate) => searching || open.has(d)
  const allOpen = groups.length > 0 && groups.every((g) => open.has(g.day.day.date))
  const flip = (d: ISODate) =>
    setOpen((prev) => {
      const next = new Set(prev)
      if (next.has(d)) next.delete(d)
      else next.add(d)
      return next
    })

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          value={filter}
          onChange={(v) => onFilter(v as ProblemFilter)}
          options={[
            { label: 'All', value: 'all' },
            { label: 'To do', value: 'todo' },
            { label: 'Solved', value: 'solved' },
          ]}
        />
        <Input
          allowClear
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Search problems"
          prefix={<Search size={14} className="text-muted" />}
          className="max-w-[280px]"
        />
        <span className="flex-1" />
        {!searching && groups.length > 1 && (
          <Button
            size="small"
            type="text"
            shape="round"
            onClick={() =>
              setOpen(allOpen ? new Set() : new Set(groups.map((g) => g.day.day.date)))
            }
          >
            {allOpen ? 'Collapse all' : 'Expand all'}
          </Button>
        )}
      </div>

      <div className="card divide-y divide-border p-0">
        {groups.length === 0 ? (
          <p className="p-6 text-center text-[13px] text-muted">
            {q ? 'No problems match that search.' : filter === 'todo' ? 'Everything is solved.' : 'No problems here yet.'}
          </p>
        ) : (
          groups.map(({ day, rows }) => (
            <section key={day.day.id}>
              <div className="flex items-center gap-1 pr-2">
                <button
                  type="button"
                  aria-expanded={isOpen(day.day.date)}
                  onClick={() => flip(day.day.date)}
                  className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2.5 text-left hover:bg-surface-2"
                >
                  <ChevronRight
                    size={14}
                    className={`shrink-0 text-muted transition-transform ${isOpen(day.day.date) ? 'rotate-90' : ''}`}
                  />
                  <span className="shrink-0 text-[12.5px] font-semibold">{prettyDate(day.day.date)}</span>
                  <span className="min-w-0 truncate text-[12.5px] text-muted">{day.day.topic}</span>
                  <span className="flex-1" />
                  <LoadPill load={day.day.load} />
                  <span
                    className={`tnum w-[44px] shrink-0 text-right text-[11.5px] ${
                      day.total > 0 && day.solved === day.total ? 'font-semibold text-success-soft-fg' : 'text-muted'
                    }`}
                  >
                    {day.solved}/{day.total}
                  </span>
                </button>
                <Tooltip title="Open this day in a new tab">
                  <Button
                    size="small"
                    type="text"
                    aria-label="Open this day"
                    icon={<ExternalLink size={13} />}
                    href={`/app/worlds/${world.id}?day=${day.day.date}`}
                    target="_blank"
                    rel="noopener"
                  />
                </Tooltip>
              </div>
              {isOpen(day.day.date) && (
                <div className="flex flex-col px-1 pb-2 pl-7">
                  {rows.map((e) => (
                    <ProblemRow key={e.id} world={world} entry={e} busy={busy.has(e.id)} onToggle={onToggle} />
                  ))}
                </div>
              )}
            </section>
          ))
        )}
      </div>

      <p className="text-[12px] text-muted">
        Time taken, difficulty and links are editable in{' '}
        <Link href={`/app/trackers?t=${world.trackerId}`} target="_blank" rel="noopener" className="font-medium text-foreground underline">
          Trackers
        </Link>
        .
      </p>
    </div>
  )
}
