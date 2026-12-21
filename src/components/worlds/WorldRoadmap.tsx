'use client'

import { useState } from 'react'
import { Button, Segmented, Space } from 'antd'
import { Check, ChevronLeft, ChevronRight } from 'lucide-react'
import {
  initialMonth,
  monthWeeks,
  planMonths,
  roadmapWeeks,
  type DayProgress,
} from '@/domain/worlds'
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
  const months = planMonths(world)
  const [range, setRange] = useState<'month' | 'all'>('month')
  const [month, setMonth] = useState(() => initialMonth(world, todayDate))
  // A month can drop out of the plan after its days are edited away.
  const shown = months.includes(month) ? month : (months[0] ?? month)
  const at = months.indexOf(shown)
  const byDate = new Map(days.map((d) => [d.day.date, d]))
  // A plan starting on the 26th shouldn't open on three weeks of empty boxes.
  const weeks =
    range === 'all'
      ? roadmapWeeks(world)
      : monthWeeks(shown).filter((w) => w.some((d) => d && byDate.has(d)))
  const monthName = (m: string) =>
    fromISODate(`${m}-01`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  const inMonth = (m: string) => {
    const list = days.filter((d) => d.day.date.startsWith(m))
    return { solved: list.reduce((n, d) => n + d.solved, 0), total: list.reduce((n, d) => n + d.total, 0) }
  }
  const monthStats = inMonth(shown)

  return (
    <div className="card p-3 md:p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {range === 'month' ? (
          <>
            <Space.Compact>
              <Button
                icon={<ChevronLeft size={14} />}
                aria-label="Previous month"
                disabled={at <= 0}
                onClick={() => setMonth(months[at - 1])}
              />
              <Button
                icon={<ChevronRight size={14} />}
                aria-label="Next month"
                disabled={at < 0 || at >= months.length - 1}
                onClick={() => setMonth(months[at + 1])}
              />
            </Space.Compact>
            <span className="text-[15px] font-semibold">{monthName(shown)}</span>
            {monthStats.total > 0 && (
              <span className="tnum text-[12px] text-muted">
                {monthStats.solved}/{monthStats.total} solved
              </span>
            )}
            {todayDate.slice(0, 7) !== shown && months.includes(todayDate.slice(0, 7)) && (
              <Button size="small" type="text" shape="round" onClick={() => setMonth(todayDate.slice(0, 7))}>
                This month
              </Button>
            )}
          </>
        ) : (
          <span className="text-[15px] font-semibold">Whole plan</span>
        )}
        <span className="flex-1" />
        {months.length > 1 && (
          <Segmented
            size="small"
            value={range}
            onChange={(v) => setRange(v as 'month' | 'all')}
            options={[
              { label: 'Month', value: 'month' },
              { label: 'Whole plan', value: 'all' },
            ]}
          />
        )}
      </div>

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
