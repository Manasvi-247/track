'use client'

import { Check } from 'lucide-react'
import { roadmapWeeks, type DayProgress } from '@/domain/worlds'
import { fromISODate } from '@/lib/date'
import { DAY_LOADS, type ISODate, type World } from '@/lib/types'
import { LOAD_LABEL } from './NewWorldModal'
import { LOAD_STYLE, ThinBar } from './WorldShared'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/**
 * The whole plan on a calendar.
 *
 * Weeks start on Monday so a plan's rhythm (heavy midweek, revision at the
 * weekend) lines up in columns. A day opens in the Today view when clicked.
 */
export function WorldRoadmap({
  world,
  days,
  todayDate,
  onOpenDay,
}: {
  world: World
  days: DayProgress[]
  todayDate: ISODate
  onOpenDay: (d: ISODate) => void
}) {
  const weeks = roadmapWeeks(world)
  const byDate = new Map(days.map((d) => [d.day.date, d]))

  return (
    <div className="card p-3 md:p-4">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted">
        {DAY_LOADS.map((l) => (
          <span key={l} className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full" style={{ background: LOAD_STYLE[l].color }} />
            {LOAD_LABEL[l]}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full ring-2 ring-primary" />
          Today
        </span>
      </div>

      <div className="-mx-3 overflow-x-auto px-3 md:mx-0 md:px-0">
        <div className="grid min-w-[620px] grid-cols-7 gap-1.5">
          {WEEKDAYS.map((w) => (
            <div key={w} className="pb-1 text-center text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
              {w}
            </div>
          ))}
          {weeks.flat().map((date, i) => {
            if (!date) return <div key={`pad-${i}`} />
            const p = byDate.get(date)
            const dayNo = fromISODate(date).getDate()
            const monthStart = dayNo === 1 || date === world.start
            const label = monthStart
              ? fromISODate(date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
              : String(dayNo)

            if (!p) {
              return (
                <div
                  key={date}
                  className="min-h-[84px] rounded-[10px] border border-dashed border-border p-1.5 text-[11px] text-muted opacity-60"
                >
                  {label}
                </div>
              )
            }

            const isToday = date === todayDate
            return (
              <button
                key={date}
                type="button"
                onClick={() => onOpenDay(date)}
                className={`flex min-h-[84px] flex-col gap-1 rounded-[10px] border border-border bg-surface p-1.5 pl-2 text-left transition-colors hover:bg-surface-2 ${
                  isToday ? 'ring-2 ring-primary' : ''
                } ${p.done ? 'opacity-75' : ''}`}
                style={{ borderLeft: `4px solid ${LOAD_STYLE[p.day.load].color}` }}
                title={`${p.day.topic} · ${LOAD_LABEL[p.day.load]}`}
              >
                <div className="flex items-center gap-1 text-[11px]">
                  <span className={`tnum font-semibold ${isToday ? 'text-foreground' : 'text-muted'}`}>{label}</span>
                  <span className="flex-1" />
                  {p.done && <Check size={12} strokeWidth={3} className="text-success-soft-fg" />}
                </div>
                <span className="line-clamp-2 text-[11.5px] font-medium leading-snug">{p.day.topic}</span>
                <span className="flex-1" />
                {p.total > 0 && (
                  <div className="flex items-center gap-1.5">
                    <ThinBar ratio={p.solved / p.total} color="var(--success)" />
                    <span className="tnum shrink-0 text-[10px] text-muted">
                      {p.solved}/{p.total}
                    </span>
                  </div>
                )}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
