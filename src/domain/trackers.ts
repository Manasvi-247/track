import { uuidv7 } from '@/lib/id'
import { weekBounds } from '@/lib/date'
import type {
  AccentTone,
  Aggregate,
  CellValue,
  ColumnKind,
  ISODate,
  Tracker,
  TrackerColumn,
  TrackerEntry,
} from '@/lib/types'

/* ------------------------------------------------------------- presets */

export interface TrackerPreset {
  key: string
  name: string
  tone: AccentTone
  blurb: string
  columns: Omit<TrackerColumn, 'id'>[]
}

/**
 * Starting points, not straitjackets — every preset is just a set of columns
 * the user can rename, retype or delete once the tracker exists.
 */
export const TRACKER_PRESETS: TrackerPreset[] = [
  {
    key: 'leetcode',
    name: 'LeetCode',
    tone: 'warn',
    blurb: 'Problem, difficulty, topic, time taken and whether you solved it unaided.',
    columns: [
      { name: 'Problem', kind: 'text' },
      { name: 'Difficulty', kind: 'select', options: ['Easy', 'Medium', 'Hard'] },
      { name: 'Topic', kind: 'text' },
      { name: 'Time taken', kind: 'duration', aggregate: 'sum' },
      { name: 'Solved', kind: 'checkbox', aggregate: 'count' },
      { name: 'Link', kind: 'url' },
    ],
  },
  {
    key: 'tuf',
    name: 'Take U Forward',
    tone: 'primary',
    blurb: 'Step, lecture and completion, following the A2Z sheet structure.',
    columns: [
      { name: 'Step', kind: 'text' },
      { name: 'Lecture', kind: 'text' },
      { name: 'Done', kind: 'checkbox', aggregate: 'count' },
      { name: 'Notes', kind: 'text' },
    ],
  },
  {
    key: 'reading',
    name: 'Reading log',
    tone: 'success',
    blurb: 'Book or paper, pages covered and time spent.',
    columns: [
      { name: 'Title', kind: 'text' },
      { name: 'Pages', kind: 'number', aggregate: 'sum' },
      { name: 'Minutes', kind: 'duration', aggregate: 'sum' },
      { name: 'Finished', kind: 'checkbox', aggregate: 'count' },
    ],
  },
  {
    key: 'custom',
    name: 'Blank',
    tone: 'info',
    blurb: 'One text column to start. Add whatever you need.',
    columns: [{ name: 'Item', kind: 'text' }],
  },
]

export function columnsFromPreset(preset: TrackerPreset): TrackerColumn[] {
  return preset.columns.map((c) => ({ ...c, id: uuidv7() }))
}

/* --------------------------------------------------------------- cells */

/** A blank cell, typed to suit its column. */
export function emptyValue(kind: ColumnKind): CellValue {
  return kind === 'checkbox' ? false : null
}

/**
 * Coerces whatever the editor produced into the column's storage type.
 *
 * Numeric columns keep null rather than 0 for "not filled in": a zero is a
 * real measurement and would drag averages down, whereas an empty cell should
 * simply not participate.
 */
export function coerceValue(kind: ColumnKind, raw: unknown): CellValue {
  if (raw === '' || raw === undefined) return emptyValue(kind)
  switch (kind) {
    case 'number':
    case 'duration': {
      if (raw === null) return null
      const n = Number(raw)
      return Number.isFinite(n) ? n : null
    }
    case 'checkbox':
      return Boolean(raw)
    default:
      return raw === null ? null : String(raw)
  }
}

export function isNumericKind(kind: ColumnKind): boolean {
  return kind === 'number' || kind === 'duration'
}

/* ----------------------------------------------------------- aggregates */

export interface ColumnSummary {
  column: TrackerColumn
  aggregate: Aggregate
  value: number
  /** Formatted for display, e.g. durations as `4h 20m`. */
  label: string
}

function formatDuration(mins: number): string {
  const m = Math.round(mins)
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  return m % 60 === 0 ? `${h}h` : `${h}h ${m % 60}m`
}

/**
 * Roll-ups for the columns that asked for one.
 *
 * Columns without an `aggregate` are skipped rather than guessed at — summing
 * a column of question numbers would produce a confident, meaningless total.
 */
export function summarise(tracker: Tracker, entries: TrackerEntry[]): ColumnSummary[] {
  return tracker.columns.flatMap<ColumnSummary>((column) => {
    const agg = column.aggregate
    if (!agg) return []

    const raw = entries.map((e) => e.values[column.id])

    if (column.kind === 'checkbox') {
      const value = raw.filter(Boolean).length
      return [{ column, aggregate: 'count', value, label: String(value) }]
    }

    const nums = raw.filter((v): v is number => typeof v === 'number')
    if (agg === 'count') {
      const value = raw.filter((v) => v !== null && v !== undefined && v !== '').length
      return [{ column, aggregate: agg, value, label: String(value) }]
    }
    if (nums.length === 0) return [{ column, aggregate: agg, value: 0, label: '—' }]

    let value: number
    if (agg === 'sum') value = nums.reduce((a, b) => a + b, 0)
    else if (agg === 'avg') value = nums.reduce((a, b) => a + b, 0) / nums.length
    else value = Math.max(...nums)

    const rounded = Math.round(value * 10) / 10
    return [
      {
        column,
        aggregate: agg,
        value: rounded,
        label: column.kind === 'duration' ? formatDuration(rounded) : String(rounded),
      },
    ]
  })
}

/* --------------------------------------------------------------- charts */

export type ChartKind = 'entries-over-time' | 'numeric-over-time' | 'select-breakdown'

export interface ChartSpec {
  id: string
  title: string
  kind: ChartKind
  columnId?: string
}

/**
 * Charts are derived from the column types rather than configured.
 *
 * A select column has a natural breakdown, a numeric one a natural trend, and
 * every tracker has a rhythm worth seeing. Asking the user to build charts by
 * hand for something this predictable is work for its own sake.
 */
export function deriveCharts(tracker: Tracker): ChartSpec[] {
  const specs: ChartSpec[] = [
    { id: 'entries', title: 'Entries per week', kind: 'entries-over-time' },
  ]

  for (const col of tracker.columns) {
    if (isNumericKind(col.kind) && col.aggregate && col.aggregate !== 'count') {
      specs.push({
        id: `num-${col.id}`,
        title: `${col.name} per week`,
        kind: 'numeric-over-time',
        columnId: col.id,
      })
    }
    if (col.kind === 'select' && col.options?.length) {
      specs.push({
        id: `sel-${col.id}`,
        title: `By ${col.name.toLowerCase()}`,
        kind: 'select-breakdown',
        columnId: col.id,
      })
    }
    // A tickbox is a two-way split, which is a breakdown like any other —
    // "how much of this have I actually finished" is usually the whole point
    // of having the column.
    if (col.kind === 'checkbox') {
      specs.push({
        id: `chk-${col.id}`,
        title: `${col.name} split`,
        kind: 'select-breakdown',
        columnId: col.id,
      })
    }
  }
  return specs
}

/** True when a tracker can only show its entry rhythm and nothing more. */
export function hasOnlyRhythm(tracker: Tracker): boolean {
  return deriveCharts(tracker).length <= 1
}

export interface TimePoint {
  week: ISODate
  label: string
  value: number
}

/** Buckets entries into Monday-aligned weeks, oldest first. */
export function weeklySeries(
  entries: TrackerEntry[],
  valueOf: (e: TrackerEntry) => number,
): TimePoint[] {
  const byWeek = new Map<ISODate, number>()
  for (const e of entries) {
    const { start } = weekBounds(e.date)
    byWeek.set(start, (byWeek.get(start) ?? 0) + valueOf(e))
  }
  return [...byWeek.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([week, value]) => ({
      week,
      label: week.slice(5),
      value: Math.round(value * 10) / 10,
    }))
}

export interface Slice {
  name: string
  value: number
}

/**
 * Slices for a breakdown, whichever kind of column asked for one.
 *
 * Tickboxes split done against not-done; choice columns split by option. A
 * tickbox with nothing ticked still shows its "not done" half rather than an
 * empty ring — zero of forty is information.
 */
export function breakdownFor(column: TrackerColumn, entries: TrackerEntry[]): Slice[] {
  if (column.kind !== 'checkbox') return selectBreakdown(entries, column.id)

  const done = entries.filter((e) => e.values[column.id] === true).length
  const rest = entries.length - done
  return [
    { name: column.name, value: done },
    { name: `Not ${column.name.toLowerCase()}`, value: rest },
  ].filter((s) => s.value > 0)
}

export function selectBreakdown(entries: TrackerEntry[], columnId: string): Slice[] {
  const counts = new Map<string, number>()
  for (const e of entries) {
    const v = e.values[columnId]
    if (typeof v !== 'string' || v === '') continue
    counts.set(v, (counts.get(v) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
}

/** Chart series colours, walked in order so adjacent slices stay distinct. */
export const CHART_COLORS = [
  'var(--primary)',
  'var(--grad-p)',
  'var(--success)',
  'var(--warn)',
  'var(--info)',
  'var(--danger)',
]
