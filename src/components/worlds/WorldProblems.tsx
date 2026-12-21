'use client'

import Link from 'next/link'
import { Input, Segmented } from 'antd'
import { Search } from 'lucide-react'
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
  onOpenDay,
}: {
  world: World
  days: DayProgress[]
  filter: ProblemFilter
  onFilter: (f: ProblemFilter) => void
  query: string
  onQuery: (q: string) => void
  busy: ReadonlySet<string>
  onToggle: (e: TrackerEntry) => void
  onOpenDay: (d: ISODate) => void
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
      </div>

      <div className="card divide-y divide-border p-0">
        {groups.length === 0 ? (
          <p className="p-6 text-center text-[13px] text-muted">
            {q ? 'No problems match that search.' : filter === 'todo' ? 'Everything is solved.' : 'No problems here yet.'}
          </p>
        ) : (
          groups.map(({ day, rows }) => (
            <section key={day.day.id} className="px-3 py-2.5">
              <button
                type="button"
                onClick={() => onOpenDay(day.day.date)}
                className="mb-1 flex w-full items-center gap-2 text-left"
              >
                <span className="shrink-0 text-[12px] font-semibold">{prettyDate(day.day.date)}</span>
                <span className="min-w-0 truncate text-[12px] text-muted">{day.day.topic}</span>
                <span className="flex-1" />
                <LoadPill load={day.day.load} />
                <span className="tnum shrink-0 text-[11.5px] text-muted">
                  {day.solved}/{day.total}
                </span>
              </button>
              <div className="-mx-2 flex flex-col">
                {rows.map((e) => (
                  <ProblemRow key={e.id} world={world} entry={e} busy={busy.has(e.id)} onToggle={onToggle} />
                ))}
              </div>
            </section>
          ))
        )}
      </div>

      <p className="text-[12px] text-muted">
        Time taken, difficulty and links are editable in{' '}
        <Link href={`/app/trackers?t=${world.trackerId}`} className="font-medium text-foreground underline">
          Trackers
        </Link>
        .
      </p>
    </div>
  )
}
