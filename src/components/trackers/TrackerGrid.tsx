'use client'

import { useState, type ReactNode } from 'react'
import { Button, Checkbox, DatePicker, Input, InputNumber, Popconfirm, Select, Tooltip } from 'antd'
import dayjs from 'dayjs'
import { ExternalLink, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { repo } from '@/lib/repo'
import { useToast } from '@/hooks/useToast'
import { awardXp } from '@/lib/awards'
import { XP_TRACKER_ENTRY } from '@/domain/xp'
import { coerceValue, emptyValue } from '@/domain/trackers'
import { addDaysISO, today } from '@/lib/date'
import type { CellValue, ISODate, Tracker, TrackerColumn, TrackerEntry } from '@/lib/types'

/**
 * The spreadsheet.
 *
 * Every cell renders a live control rather than click-to-edit text. That costs
 * a little more markup but buys the thing that makes a grid feel like a
 * spreadsheet: Tab walks you across the row and into the next one, with no
 * mode to enter or leave.
 */
export function TrackerGrid({
  tracker,
  entries,
  onRevise,
  rowDate,
  emptyMessage,
}: {
  tracker: Tracker
  entries: TrackerEntry[]
  onRevise: (entry: TrackerEntry) => void
  /** The date new rows get; set while the table is filtered to one day. */
  rowDate?: ISODate
  emptyMessage?: ReactNode
}) {
  const toast = useToast()
  const [adding, setAdding] = useState(false)

  const rows = [...entries].sort((a, b) => b.date.localeCompare(a.date))

  async function addRow() {
    if (adding) return
    setAdding(true)
    try {
      const values: Record<string, CellValue> = {}
      for (const c of tracker.columns) values[c.id] = emptyValue(c.kind)
      await repo.trackerEntries.create({ trackerId: tracker.id, date: rowDate ?? today(), values })
      await awardXp('tracker-entry', XP_TRACKER_ENTRY)
    } finally {
      setAdding(false)
    }
  }

  async function setCell(entry: TrackerEntry, column: TrackerColumn, raw: unknown) {
    const next = coerceValue(column.kind, raw)
    if (next === entry.values[column.id]) return
    await repo.trackerEntries.update(entry.id, {
      values: { ...entry.values, [column.id]: next },
    })
  }

  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="grid-table min-w-[760px]">
          <thead>
            <tr>
              <th className="w-[124px]">Date</th>
              {tracker.columns.map((c) => (
                <th key={c.id}>
                  <span className="flex items-center gap-1.5">
                    {c.name}
                    {c.aggregate && (
                      <span className="rounded bg-surface px-1 py-px text-[9px] font-medium normal-case tracking-normal opacity-70">
                        {c.aggregate}
                      </span>
                    )}
                  </span>
                </th>
              ))}
              <th className="w-[78px]" />
            </tr>
          </thead>

          <tbody>
            {rows.map((entry) => (
              <tr key={entry.id}>
                <td>
                  <DatePicker
                    size="small"
                    variant="filled"
                    allowClear={false}
                    value={dayjs(entry.date)}
                    onChange={(d) =>
                      d && repo.trackerEntries.update(entry.id, { date: d.format('YYYY-MM-DD') })
                    }
                    className="!w-full"
                  />
                </td>

                {tracker.columns.map((column) => (
                  <td key={column.id}>
                    <Cell
                      column={column}
                      value={entry.values[column.id] ?? emptyValue(column.kind)}
                      onCommit={(raw) => setCell(entry, column, raw)}
                    />
                  </td>
                ))}

                <td className="whitespace-nowrap text-right">
                  <Tooltip title="Send to revision queue">
                    <Button
                      size="small"
                      type="text"
                      icon={<RotateCcw size={13} />}
                      onClick={() => onRevise(entry)}
                    />
                  </Tooltip>
                  <Popconfirm
                    title="Delete this row?"
                    okText="Delete"
                    okButtonProps={{ danger: true }}
                    onConfirm={async () => {
                      await repo.trackerEntries.remove(entry.id)
                      toast.success('Row deleted')
                    }}
                  >
                    <Button size="small" type="text" danger icon={<Trash2 size={13} />} />
                  </Popconfirm>
                </td>
              </tr>
            ))}

            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={tracker.columns.length + 2}
                  className="!px-3 !py-10 text-center text-[13px] text-muted"
                >
                  {emptyMessage ?? 'No rows yet. Add one and start filling it in.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center gap-2 border-t border-border px-2.5 py-2">
        <Button
          size="small"
          shape="round"
          icon={<Plus size={13} />}
          onClick={addRow}
          loading={adding}
        >
          Add row
        </Button>
        {/* Filtered to one day, rows land on that day, so "yesterday" means nothing. */}
        {!rowDate && (
          <Button
            size="small"
            type="text"
            onClick={async () => {
              const values: Record<string, CellValue> = {}
              for (const c of tracker.columns) values[c.id] = emptyValue(c.kind)
              await repo.trackerEntries.create({
                trackerId: tracker.id,
                date: addDaysISO(today(), -1),
                values,
              })
            }}
          >
            + yesterday
          </Button>
        )}
        <span className="flex-1" />
        <span className="text-[11.5px] text-muted">
          {rows.length} {rows.length === 1 ? 'row' : 'rows'}
        </span>
      </div>
    </div>
  )
}

/** Difficulty-like words get the obvious ramp; everything else cycles. */
const SEMANTIC_TONES: Record<string, string> = {
  easy: 'bg-success-soft text-success-soft-fg',
  medium: 'bg-warn-soft text-warn-soft-fg',
  hard: 'bg-danger-soft text-danger-soft-fg',
  low: 'bg-success-soft text-success-soft-fg',
  high: 'bg-danger-soft text-danger-soft-fg',
  done: 'bg-success-soft text-success-soft-fg',
  todo: 'bg-surface-2 text-muted',
}

const CYCLE_TONES = [
  'bg-primary-soft text-primary-soft-fg',
  'bg-pink-soft text-pink-soft-fg',
  'bg-info-soft text-info-soft-fg',
  'bg-success-soft text-success-soft-fg',
  'bg-warn-soft text-warn-soft-fg',
]

function optionTone(option: string, index: number): string {
  return SEMANTIC_TONES[option.trim().toLowerCase()] ?? CYCLE_TONES[index % CYCLE_TONES.length]
}

/** One cell, rendered as the control its column type calls for. */
function Cell({
  column,
  value,
  onCommit,
}: {
  column: TrackerColumn
  value: CellValue
  onCommit: (raw: unknown) => void
}) {
  switch (column.kind) {
    case 'checkbox':
      return (
        <Checkbox checked={Boolean(value)} onChange={(e) => onCommit(e.target.checked)} />
      )

    case 'number':
      return (
        <InputNumber
          size="small"
          variant="filled"
          value={typeof value === 'number' ? value : null}
          onChange={onCommit}
          className="!w-full tnum"
        />
      )

    case 'duration':
      return (
        <InputNumber
          size="small"
          variant="filled"
          min={0}
          value={typeof value === 'number' ? value : null}
          onChange={onCommit}
          suffix="m"
          className="!w-full"
        />
      )

    case 'select': {
      /*
       * Choices carry a colour so a column of them reads as a pattern rather
       * than a wall of grey words — Easy/Medium/Hard picks up the semantic
       * ramp, and anything else walks the chart palette so adjacent options
       * stay distinguishable.
       */
      const options = column.options ?? []
      return (
        <Select
          size="small"
          variant="filled"
          allowClear
          value={typeof value === 'string' && value ? value : undefined}
          onChange={(v) => onCommit(v ?? null)}
          className="!w-full !min-w-[104px]"
          placeholder="—"
          options={options.map((o, i) => ({
            value: o,
            label: (
              <span className={`chip ${optionTone(o, i)}`} style={{ maxWidth: '100%' }}>
                {o}
              </span>
            ),
          }))}
        />
      )
    }

    case 'date':
      return (
        <DatePicker
          size="small"
          variant="filled"
          value={typeof value === 'string' && value ? dayjs(value) : null}
          onChange={(d) => onCommit(d ? d.format('YYYY-MM-DD') : null)}
          className="!w-full"
        />
      )

    case 'url': {
      const href = typeof value === 'string' ? value : ''
      return (
        <span className="flex items-center gap-1">
          <Input
            size="small"
            variant="filled"
            defaultValue={href}
            onBlur={(e) => onCommit(e.target.value)}
            onPressEnter={(e) => (e.target as HTMLInputElement).blur()}
            placeholder="https://…"
          />
          {href && (
            <a href={href} target="_blank" rel="noopener noreferrer" className="text-muted hover:text-foreground">
              <ExternalLink size={12} />
            </a>
          )}
        </span>
      )
    }

    default:
      return (
        <Input
          size="small"
          variant="filled"
          defaultValue={typeof value === 'string' ? value : ''}
          onBlur={(e) => onCommit(e.target.value)}
          onPressEnter={(e) => (e.target as HTMLInputElement).blur()}
        />
      )
  }
}
