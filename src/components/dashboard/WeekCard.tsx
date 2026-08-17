'use client'

import { StudyDeskFigure } from '@/components/figures/Figures'
import { formatMinutes, instantToISODate, weekBounds } from '@/lib/date'
import type { DayActivity } from '@/domain/streaks'
import type { Distraction, ISODate } from '@/lib/types'

/**
 * This week in three numbers.
 *
 * Sits under the heatmap as its plain-language counterpart: the grid shows the
 * shape of the week, this says what it added up to.
 */
export function WeekCard({
  activity,
  distractions,
  today,
  dayStartHour,
}: {
  activity: DayActivity
  distractions: Distraction[]
  today: ISODate
  dayStartHour: number
}) {
  const { start, end } = weekBounds(today)

  let minutes = 0
  let completions = 0
  let activeDays = 0
  for (const [date, day] of Object.entries(activity)) {
    if (date < start || date > end) continue
    minutes += day.focusMinutes
    completions += day.completions
    if (day.focusMinutes > 0 || day.completions > 0) activeDays++
  }

  const interruptions = distractions.filter((d) => {
    if (d.deletedAt) return false
    const day = instantToISODate(d.at, dayStartHour)
    return day >= start && day <= end
  }).length

  const empty = minutes === 0 && completions === 0

  return (
    <div className="card flex flex-col overflow-hidden p-4" data-tone="blue">
      <div className="card-label mb-2">This week</div>

      {empty ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-1 text-center">
          <StudyDeskFigure size={120} />
          <p className="text-[12px] text-muted">
            A fresh week. Start the timer and it fills in from here.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Metric value={formatMinutes(minutes)} label="focused" tone="var(--primary)" />
            <Metric value={String(completions)} label="tasks done" tone="var(--success)" />
            <Metric value={`${activeDays}/7`} label="active days" tone="var(--warn)" />
            <Metric
              value={String(interruptions)}
              label={interruptions === 1 ? 'distraction' : 'distractions'}
              tone="var(--pink)"
            />
          </div>
          <div className="mt-2 flex justify-end">
            <StudyDeskFigure size={104} className="-mb-2 -mr-1 opacity-90" />
          </div>
        </>
      )}
    </div>
  )
}

function Metric({ value, label, tone }: { value: string; label: string; tone: string }) {
  return (
    <div
      className="rounded-[11px] px-2.5 py-2"
      style={{ background: `color-mix(in srgb, ${tone} 20%, transparent)` }}
    >
      <div className="text-[18px] font-semibold leading-none tracking-[-0.01em]">{value}</div>
      <div className="mt-1 text-[10.5px] text-muted">{label}</div>
    </div>
  )
}
