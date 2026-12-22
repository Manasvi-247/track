import { describe, expect, it } from 'vitest'
import {
  dayLabel,
  dayOptions,
  parseDayParam,
  solvedColumn,
  solvedSummary,
  stepDay,
} from './trackerDays'
import type { Tracker, TrackerColumn, TrackerEntry, World, WorldDay } from '@/lib/types'

const columns: TrackerColumn[] = [
  { id: 'name', name: 'Problem', kind: 'text' },
  { id: 'first', name: 'Starred', kind: 'checkbox' },
  { id: 'solved', name: 'Solved', kind: 'checkbox' },
]

const tracker: Tracker = {
  id: 't1',
  createdAt: '',
  updatedAt: '',
  name: 'DSA · problems',
  color: 'primary',
  columns,
}

const entry = (date: string, values: TrackerEntry['values'] = {}, deleted = false): TrackerEntry => ({
  id: Math.random().toString(36).slice(2),
  createdAt: '',
  updatedAt: '',
  deletedAt: deleted ? '2026-12-01T00:00:00Z' : null,
  trackerId: 't1',
  date,
  values,
})

const day = (date: string, topic: string): WorldDay => ({ id: date, date, topic, load: 'light' })

const world: World = {
  id: 'w1',
  createdAt: '',
  updatedAt: '',
  name: 'DSA',
  tone: 'primary',
  start: '2026-12-26',
  end: '2026-12-28',
  trackerId: 't1',
  problemColumnId: 'name',
  solvedColumnId: 'solved',
  // Out of order on purpose: day numbers follow the calendar.
  days: [day('2026-12-27', 'Arrays'), day('2026-12-26', 'OOP, complexity and basic maths'), day('2026-12-28', '')],
  archived: false,
}

describe('day labels', () => {
  it('names a plain date by weekday, day and month', () => {
    expect(dayLabel('2026-12-26')).toBe('Sat 26 Dec')
  })

  it('names a world day by its number and topic', () => {
    expect(dayLabel('2026-12-26', world)).toBe('Day 1 · OOP, complexity and basic maths · 26 Dec')
    expect(dayLabel('2026-12-27', world)).toBe('Day 2 · Arrays · 27 Dec')
  })

  it('drops an empty topic and falls back for dates outside the plan', () => {
    expect(dayLabel('2026-12-28', world)).toBe('Day 3 · 28 Dec')
    expect(dayLabel('2027-01-02', world)).toBe('Sat 2 Jan')
  })
})

describe('day options', () => {
  const entries = [
    entry('2026-12-27'),
    entry('2026-12-26'),
    entry('2026-12-27'),
    entry('2026-12-25', {}, true),
  ]

  it('lists each date with live rows once, oldest first, with counts', () => {
    expect(dayOptions(entries)).toEqual([
      { value: '2026-12-26', label: 'Sat 26 Dec', count: 1 },
      { value: '2026-12-27', label: 'Sun 27 Dec', count: 2 },
    ])
  })

  it('keeps a selected date that has no rows so it can still be named', () => {
    const options = dayOptions(entries, world, '2026-12-28')
    expect(options.map((o) => [o.value, o.count])).toEqual([
      ['2026-12-26', 1],
      ['2026-12-27', 2],
      ['2026-12-28', 0],
    ])
    expect(options[2].label).toBe('Day 3 · 28 Dec')
  })

  it('steps between dates that have rows', () => {
    const options = dayOptions([entry('2026-12-20'), entry('2026-12-24'), entry('2026-12-30')], null, '2026-12-26')
    expect(stepDay(options, '2026-12-24')).toEqual({ prev: '2026-12-20', next: '2026-12-30' })
    expect(stepDay(options, '2026-12-20')).toEqual({ prev: null, next: '2026-12-24' })
    expect(stepDay(options, '2026-12-26')).toEqual({ prev: '2026-12-24', next: '2026-12-30' })
  })
})

describe('?day= and solved summary', () => {
  it('accepts only yyyy-mm-dd', () => {
    expect(parseDayParam('2026-12-26')).toBe('2026-12-26')
    expect(parseDayParam('today')).toBeNull()
    expect(parseDayParam(null)).toBeNull()
  })

  it("prefers the world's solved column, else the first checkbox", () => {
    expect(solvedColumn(tracker, world)?.id).toBe('solved')
    expect(solvedColumn(tracker)?.id).toBe('first')
    expect(solvedColumn({ ...tracker, columns: [columns[0]] })).toBeNull()
  })

  it('counts ticked rows', () => {
    const rows = [entry('2026-12-26', { solved: true }), entry('2026-12-26', { solved: false }), entry('2026-12-26')]
    expect(solvedSummary(rows, columns[2])).toEqual({ solved: 1, total: 3 })
    expect(solvedSummary([], columns[2])).toBeNull()
    expect(solvedSummary(rows, null)).toBeNull()
  })
})
