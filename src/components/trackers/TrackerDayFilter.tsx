'use client'

import { Button, Select, Tooltip } from 'antd'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { stepDay, type DayOption } from '@/domain/trackerDays'
import type { ISODate } from '@/lib/types'

const ALL = 'all'
const TODAY = 'today'

/**
 * Narrows the tracker table to one day's rows: a searchable picker of the
 * dates that have rows, arrows to walk them, and how much of the day is done.
 */
export function TrackerDayFilter({
  options,
  value,
  todayDate,
  summary,
  onChange,
}: {
  options: DayOption[]
  /** The selected date, or null for every day. */
  value: ISODate | null
  todayDate: ISODate
  summary: { solved: number; total: number } | null
  onChange: (day: ISODate | null) => void
}) {
  // "Today" is only offered when there is something on it to show.
  const todayHasRows = options.some((o) => o.value === todayDate && o.count > 0)
  const { prev, next } = value ? stepDay(options, value) : { prev: null, next: null }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Select
        size="small"
        value={value ?? ALL}
        onChange={(v: string) => onChange(v === ALL ? null : v === TODAY ? todayDate : v)}
        showSearch={{ optionFilterProp: 'label' }}
        popupMatchSelectWidth={false}
        prefix={<CalendarDays size={13} className="text-muted" />}
        className="!w-[min(320px,80vw)]"
        aria-label="Show one day"
        options={[
          { value: ALL, label: 'All days', count: undefined as number | undefined },
          ...(todayHasRows ? [{ value: TODAY, label: 'Today' }] : []),
          ...options.map((o) => ({ value: o.value, label: o.label, count: o.count })),
        ]}
        optionRender={(option) => (
          <span className="flex items-center justify-between gap-3">
            <span className="truncate">{option.label}</span>
            {typeof option.data.count === 'number' && (
              <span className="chip bg-surface-2 text-muted tnum">{option.data.count}</span>
            )}
          </span>
        )}
      />

      {value && (
        <>
          <Tooltip title="Previous day">
            <Button
              size="small"
              type="text"
              icon={<ChevronLeft size={14} />}
              disabled={!prev}
              onClick={() => prev && onChange(prev)}
              aria-label="Previous day"
            />
          </Tooltip>
          <Tooltip title="Next day">
            <Button
              size="small"
              type="text"
              icon={<ChevronRight size={14} />}
              disabled={!next}
              onClick={() => next && onChange(next)}
              aria-label="Next day"
            />
          </Tooltip>
          {summary && (
            <span
              className={`chip tnum ${
                summary.solved === summary.total
                  ? 'bg-success-soft text-success-soft-fg'
                  : 'bg-primary-soft text-primary-soft-fg'
              }`}
            >
              {summary.solved}/{summary.total} solved
            </span>
          )}
        </>
      )}
    </div>
  )
}
