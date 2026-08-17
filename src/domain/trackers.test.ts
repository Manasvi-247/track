import { describe, expect, it } from 'vitest'
import {
  breakdownFor,
  coerceValue,
  columnsFromPreset,
  deriveCharts,
  emptyValue,
  hasOnlyRhythm,
  selectBreakdown,
  summarise,
  TRACKER_PRESETS,
  weeklySeries,
} from './trackers'
import type { Tracker, TrackerColumn, TrackerEntry } from '@/lib/types'

const col = (over: Partial<TrackerColumn> & { id: string }): TrackerColumn => ({
  name: 'Col',
  kind: 'text',
  ...over,
})

const tracker = (columns: TrackerColumn[]): Tracker => ({
  id: 't1',
  createdAt: '',
  updatedAt: '',
  name: 'LeetCode',
  color: 'primary',
  columns,
})

const entry = (date: string, values: Record<string, unknown>): TrackerEntry => ({
  id: Math.random().toString(36).slice(2),
  createdAt: '',
  updatedAt: '',
  trackerId: 't1',
  date,
  values: values as TrackerEntry['values'],
})

describe('cell coercion', () => {
  it('starts checkboxes false and everything else null', () => {
    expect(emptyValue('checkbox')).toBe(false)
    expect(emptyValue('number')).toBeNull()
    expect(emptyValue('text')).toBeNull()
  })

  it('keeps an empty numeric cell null rather than zero', () => {
    // A zero is a real measurement and would drag an average down; a blank
    // cell should not take part in the maths at all.
    expect(coerceValue('number', '')).toBeNull()
    expect(coerceValue('number', 0)).toBe(0)
    expect(coerceValue('duration', '45')).toBe(45)
    expect(coerceValue('number', 'abc')).toBeNull()
  })

  it('coerces checkboxes to real booleans', () => {
    expect(coerceValue('checkbox', 'yes')).toBe(true)
    expect(coerceValue('checkbox', false)).toBe(false)
  })
})

describe('presets', () => {
  it('gives every preset column a distinct id', () => {
    for (const preset of TRACKER_PRESETS) {
      const cols = columnsFromPreset(preset)
      expect(cols).toHaveLength(preset.columns.length)
      expect(new Set(cols.map((c) => c.id)).size).toBe(cols.length)
    }
  })

  it('ships a LeetCode preset with difficulty choices', () => {
    const lc = TRACKER_PRESETS.find((p) => p.key === 'leetcode')!
    const difficulty = lc.columns.find((c) => c.name === 'Difficulty')!
    expect(difficulty.options).toEqual(['Easy', 'Medium', 'Hard'])
  })
})

describe('summaries', () => {
  const cols = [
    col({ id: 'time', name: 'Time taken', kind: 'duration', aggregate: 'sum' }),
    col({ id: 'solved', name: 'Solved', kind: 'checkbox', aggregate: 'count' }),
    col({ id: 'note', name: 'Note', kind: 'text' }),
  ]

  it('sums durations and formats them as hours', () => {
    const s = summarise(tracker(cols), [
      entry('2026-08-10', { time: 90, solved: true }),
      entry('2026-08-11', { time: 170, solved: false }),
    ])
    const time = s.find((x) => x.column.id === 'time')!
    expect(time.value).toBe(260)
    expect(time.label).toBe('4h 20m')
  })

  it('counts only ticked checkboxes', () => {
    const s = summarise(tracker(cols), [
      entry('2026-08-10', { solved: true }),
      entry('2026-08-11', { solved: false }),
      entry('2026-08-12', { solved: true }),
    ])
    expect(s.find((x) => x.column.id === 'solved')!.value).toBe(2)
  })

  it('skips columns that asked for no roll-up', () => {
    const s = summarise(tracker(cols), [entry('2026-08-10', { note: 'hi' })])
    expect(s.some((x) => x.column.id === 'note')).toBe(false)
  })

  it('ignores blanks when averaging', () => {
    const avgCols = [col({ id: 'p', name: 'Pages', kind: 'number', aggregate: 'avg' })]
    const s = summarise(tracker(avgCols), [
      entry('2026-08-10', { p: 10 }),
      entry('2026-08-11', { p: 20 }),
      entry('2026-08-12', { p: null }),
    ])
    // 15, not 10 — the empty row must not count as a zero.
    expect(s[0].value).toBe(15)
  })
})

describe('derived charts', () => {
  it('always offers the entry rhythm', () => {
    expect(deriveCharts(tracker([])).map((c) => c.kind)).toEqual(['entries-over-time'])
  })

  it('adds a trend for aggregated numeric columns and a breakdown for selects', () => {
    const specs = deriveCharts(
      tracker([
        col({ id: 'time', name: 'Time taken', kind: 'duration', aggregate: 'sum' }),
        col({ id: 'diff', name: 'Difficulty', kind: 'select', options: ['Easy', 'Hard'] }),
        col({ id: 'plain', name: 'Topic', kind: 'text' }),
      ]),
    )
    expect(specs.map((s) => s.kind)).toEqual([
      'entries-over-time',
      'numeric-over-time',
      'select-breakdown',
    ])
  })

  it('leaves a select with no choices alone', () => {
    const specs = deriveCharts(tracker([col({ id: 's', kind: 'select', options: [] })]))
    expect(specs).toHaveLength(1)
  })

  it('gives a tickbox column its done-versus-not split', () => {
    // Take U Forward has no choice column, only a Done tickbox — without this
    // that tracker could never show a breakdown at all.
    const specs = deriveCharts(tracker([col({ id: 'done', name: 'Done', kind: 'checkbox' })]))
    expect(specs.map((s) => s.kind)).toEqual(['entries-over-time', 'select-breakdown'])
  })

  it('knows when a tracker can only show its rhythm', () => {
    expect(hasOnlyRhythm(tracker([col({ id: 't', kind: 'text' })]))).toBe(true)
    expect(hasOnlyRhythm(tracker([col({ id: 'd', kind: 'checkbox' })]))).toBe(false)
  })
})

describe('breakdowns', () => {
  it('splits a tickbox into done and not done', () => {
    const c = col({ id: 'done', name: 'Done', kind: 'checkbox' })
    const slices = breakdownFor(c, [
      entry('2026-08-10', { done: true }),
      entry('2026-08-11', { done: false }),
      entry('2026-08-12', { done: true }),
    ])
    expect(slices).toEqual([
      { name: 'Done', value: 2 },
      { name: 'Not done', value: 1 },
    ])
  })

  it('drops an empty half rather than drawing a zero slice', () => {
    const c = col({ id: 'done', name: 'Done', kind: 'checkbox' })
    const slices = breakdownFor(c, [entry('2026-08-10', { done: true })])
    expect(slices).toEqual([{ name: 'Done', value: 1 }])
  })

  it('falls through to option counts for a choice column', () => {
    const c = col({ id: 'd', kind: 'select', options: ['Easy', 'Hard'] })
    const slices = breakdownFor(c, [
      entry('2026-08-10', { d: 'Easy' }),
      entry('2026-08-11', { d: 'Easy' }),
      entry('2026-08-12', { d: 'Hard' }),
    ])
    expect(slices).toEqual([
      { name: 'Easy', value: 2 },
      { name: 'Hard', value: 1 },
    ])
  })
})

describe('series', () => {
  it('buckets entries into Monday-aligned weeks, oldest first', () => {
    // 2026-08-10 is a Monday; the 12th falls in the same week.
    const pts = weeklySeries(
      [entry('2026-08-18', {}), entry('2026-08-10', {}), entry('2026-08-12', {})],
      () => 1,
    )
    expect(pts.map((p) => p.week)).toEqual(['2026-08-10', '2026-08-17'])
    expect(pts.map((p) => p.value)).toEqual([2, 1])
  })

  it('ranks a select breakdown by frequency', () => {
    const slices = selectBreakdown(
      [
        entry('2026-08-10', { d: 'Medium' }),
        entry('2026-08-11', { d: 'Easy' }),
        entry('2026-08-12', { d: 'Medium' }),
        entry('2026-08-13', { d: null }),
      ],
      'd',
    )
    expect(slices).toEqual([
      { name: 'Medium', value: 2 },
      { name: 'Easy', value: 1 },
    ])
  })
})
