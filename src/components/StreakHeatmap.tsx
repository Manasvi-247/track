'use client'

import { useMemo } from 'react'
import { Tooltip } from 'antd'
import { format } from 'date-fns'
import { addDaysISO, fromISODate, today as todayISO } from '@/lib/date'
import { heatLevel, type DayActivity } from '@/domain/streaks'
import type { ISODate } from '@/lib/types'

const DAY_LABELS = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun']

/**
 * A year of effort, one square per day.
 *
 * Excused days (office, sick, travel) get their own muted treatment rather
 * than reading as a miss — the grid should show what happened, not scold.
 */
export function StreakHeatmap({
  activity,
  excused,
  streakMinMinutes,
  dayStartHour = 0,
  weeks = 53,
}: {
  activity: DayActivity
  excused: Set<ISODate>
  streakMinMinutes: number
  dayStartHour?: number
  weeks?: number
}) {
  const { columns, monthMarks } = useMemo(() => {
    const end = todayISO(dayStartHour)
    // Wind back to the Monday that starts the earliest visible week.
    const endDow = (fromISODate(end).getDay() + 6) % 7
    const start = addDaysISO(end, -(endDow + (weeks - 1) * 7))

    const cols: ISODate[][] = []
    const marks: { col: number; label: string }[] = []
    let seenMonth = ''

    for (let w = 0; w < weeks; w++) {
      const col: ISODate[] = []
      for (let d = 0; d < 7; d++) {
        col.push(addDaysISO(start, w * 7 + d))
      }
      const month = format(fromISODate(col[0]), 'MMM')
      if (month !== seenMonth) {
        marks.push({ col: w, label: month })
        seenMonth = month
      }
      cols.push(col)
    }
    return { columns: cols, monthMarks: marks }
  }, [weeks, dayStartHour])

  const end = todayISO(dayStartHour)

  return (
    <div className="overflow-x-auto">
      <div className="inline-block min-w-full">
        {/* month ruler */}
        <div className="relative mb-1 ml-[30px] h-[13px]">
          {monthMarks.map((m) => (
            <span
              key={`${m.label}-${m.col}`}
              className="absolute top-0 text-[10px] text-muted"
              style={{ left: m.col * 13 }}
            >
              {m.label}
            </span>
          ))}
        </div>

        <div className="flex gap-[3px]">
          <div className="mr-0.5 flex w-[26px] flex-col gap-[3px]">
            {DAY_LABELS.map((d, i) => (
              <span key={i} className="h-[10px] text-[9px] leading-[10px] text-muted">
                {d}
              </span>
            ))}
          </div>

          {columns.map((col, ci) => (
            <div key={ci} className="flex flex-col gap-[3px]">
              {col.map((date) => (
                <Cell
                  key={date}
                  date={date}
                  future={date > end}
                  excused={excused.has(date)}
                  level={heatLevel(activity, date, streakMinMinutes)}
                  activity={activity[date]}
                />
              ))}
            </div>
          ))}
        </div>

        <div className="mt-2.5 flex items-center gap-2 text-[10.5px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-[10px] w-[10px] rounded-[2.5px] border border-dashed"
              style={{ borderColor: 'var(--muted)', background: 'transparent' }}
            />
            excused
          </span>
          <span className="flex-1" />
          Less
          {[0, 1, 2, 3, 4].map((l) => (
            <span
              key={l}
              className="h-[10px] w-[10px] rounded-[2.5px]"
              style={{ background: `var(--heat-${l})` }}
            />
          ))}
          More
        </div>
      </div>
    </div>
  )
}

function Cell({
  date,
  level,
  excused,
  future,
  activity,
}: {
  date: ISODate
  level: 0 | 1 | 2 | 3 | 4
  excused: boolean
  future: boolean
  activity?: { focusMinutes: number; completions: number }
}) {
  if (future) {
    return <span className="h-[10px] w-[10px] rounded-[2.5px] opacity-0" />
  }

  const mins = Math.round(activity?.focusMinutes ?? 0)
  const done = activity?.completions ?? 0
  const parts = [
    mins > 0 ? `${mins}m focused` : null,
    done > 0 ? `${done} task${done === 1 ? '' : 's'}` : null,
  ].filter(Boolean)

  const label = `${format(fromISODate(date), 'EEE, d MMM yyyy')}${
    excused ? ' · excused' : ''
  }${parts.length ? ` — ${parts.join(', ')}` : parts.length === 0 && !excused ? ' — nothing logged' : ''}`

  return (
    <Tooltip title={label} mouseEnterDelay={0.15}>
      <span
        className="h-[10px] w-[10px] rounded-[2.5px] transition-transform hover:scale-125"
        style={
          excused && level === 0
            ? { background: 'transparent', border: '1px dashed var(--muted)' }
            : { background: `var(--heat-${level})` }
        }
      />
    </Tooltip>
  )
}
