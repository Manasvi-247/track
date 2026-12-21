import { describe, expect, it } from 'vitest'
import {
  buildImport,
  inferKind,
  parseCsv,
  parseDate,
  parseDuration,
  planImport,
  planProblems,
  type HeaderPlan,
} from './csvImport'
import type { Tracker } from '@/lib/types'

const tracker: Tracker = {
  id: 't1',
  createdAt: '',
  updatedAt: '',
  name: 'LeetCode',
  color: 'warn',
  columns: [
    { id: 'c-problem', name: 'Problem', kind: 'text' },
    { id: 'c-diff', name: 'Difficulty', kind: 'select', options: ['Easy', 'Medium', 'Hard'] },
    { id: 'c-time', name: 'Time taken', kind: 'duration', aggregate: 'sum' },
    { id: 'c-solved', name: 'Solved', kind: 'checkbox', aggregate: 'count' },
  ],
}

describe('parseDate leniency', () => {
  it('reads month-name dates but not labels that merely contain a number', () => {
    expect(parseDate('Dec 21, 2026')).toBe('2026-12-21')
    expect(parseDate('21 December 2026')).toBe('2026-12-21')
    expect(parseDate('Day 1')).toBeNull()
    expect(parseDate('Week 3')).toBeNull()
    expect(parseDate('Dec 21')).toBeNull()
  })
})

describe('parseCsv', () => {
  it('handles quotes, escaped quotes, embedded commas and newlines', () => {
    const text = '\uFEFFname,note\r\n"Two Sum","uses a ""map"", fast"\r\n"Multi\nline",x\r\n,,\r\n'
    expect(parseCsv(text)).toEqual([
      ['name', 'note'],
      ['Two Sum', 'uses a "map", fast'],
      ['Multi\nline', 'x'],
    ])
  })

  it('sniffs semicolon and tab delimiters', () => {
    expect(parseCsv('a;b\n1;2')).toEqual([['a', 'b'], ['1', '2']])
    expect(parseCsv('a\tb\n1\t2')).toEqual([['a', 'b'], ['1', '2']])
  })
})

describe('value parsing', () => {
  it('reads durations as minutes', () => {
    expect(parseDuration('45')).toBe(45)
    expect(parseDuration('1:20')).toBe(80)
    expect(parseDuration('1h 20m')).toBe(80)
    expect(parseDuration('1.5h')).toBe(90)
    expect(parseDuration('20 min')).toBe(20)
    expect(parseDuration('soon')).toBeNull()
  })

  it('reads dates, day-first when a slash date is ambiguous', () => {
    expect(parseDate('2026-12-21')).toBe('2026-12-21')
    expect(parseDate('2026/1/5')).toBe('2026-01-05')
    expect(parseDate('03/04/2026')).toBe('2026-04-03')
    expect(parseDate('12/25/2026')).toBe('2026-12-25')
    expect(parseDate('21-12-26')).toBe('2026-12-21')
    expect(parseDate('Dec 21, 2026')).toBe('2026-12-21')
    expect(parseDate('31/02/2026')).toBeNull()
    expect(parseDate('42')).toBeNull()
  })
})

describe('inferKind', () => {
  it('types a column only when every value fits', () => {
    expect(inferKind(['1', '2.5', ''])).toEqual({ kind: 'number' })
    expect(inferKind(['yes', 'No', 'y'])).toEqual({ kind: 'checkbox' })
    expect(inferKind(['2026-01-01', '2026-01-02'])).toEqual({ kind: 'date' })
    expect(inferKind(['https://a.dev', 'http://b.dev/x'])).toEqual({ kind: 'url' })
    expect(inferKind(['1:20', '45m'])).toEqual({ kind: 'duration' })
    expect(inferKind(['1', 'two'])).toEqual({ kind: 'text' })
  })

  it('spots a choice column from a few repeated values', () => {
    expect(inferKind(['Arrays', 'Graphs', 'Arrays', 'Graphs', 'Arrays'])).toEqual({
      kind: 'select',
      options: ['Arrays', 'Graphs'],
    })
  })
})

describe('planImport', () => {
  const table = parseCsv(
    'date,problem,DIFFICULTY,Topic,time_taken,Solved\n' +
      '2026-12-01,Two Sum,Easy,Arrays,20,yes\n' +
      '2026-12-02,LRU Cache,Hard,Design,1h 5m,no\n',
  )

  it('matches existing columns by name, routes the date, and proposes new columns', () => {
    const plan = planImport(tracker, table)
    expect(plan.map((p) => p.target)).toEqual([
      { type: 'date' },
      { type: 'existing', columnId: 'c-problem' },
      { type: 'existing', columnId: 'c-diff' },
      { type: 'new', name: 'Topic', kind: 'text', options: undefined },
      { type: 'existing', columnId: 'c-time' },
      { type: 'existing', columnId: 'c-solved' },
    ])
    expect(plan[3].sample).toBe('Arrays')
    expect(planProblems(tracker, plan)).toEqual([])
  })

  it('flags a new column that collides with an existing name, and double mappings', () => {
    const plan = planImport(tracker, table)
    const renamed: HeaderPlan[] = plan.map((p) =>
      p.header === 'Topic' ? { ...p, target: { type: 'new', name: 'problem', kind: 'text' } } : p,
    )
    expect(planProblems(tracker, renamed)[0]).toMatch(/already exists/)

    const doubled: HeaderPlan[] = plan.map((p) =>
      p.header === 'Topic' ? { ...p, target: { type: 'existing', columnId: 'c-problem' } } : p,
    )
    expect(planProblems(tracker, doubled)[0]).toMatch(/both fill Problem/)
  })
})

describe('buildImport', () => {
  const table = parseCsv(
    'Date,Problem,Difficulty,Topic,Time taken,Solved\n' +
      '2026-12-01,Two Sum,Easy,Arrays,20,yes\n' +
      'not a date,LRU Cache,Insane,Design,1h 5m,✓\n' +
      '2026-12-03,Jump Game,Medium,Greedy,soon,no\n',
  )

  it('creates new columns, converts each cell, and grows choice options', () => {
    const plan = planImport(tracker, table).map((p) =>
      p.header === 'Topic'
        ? { ...p, target: { type: 'new' as const, name: 'Pattern', kind: 'text' as const } }
        : p,
    )
    const result = buildImport(tracker, table, plan, { fallbackDate: '2026-12-21' })

    const pattern = result.columns.find((c) => c.name === 'Pattern')!
    expect(pattern).toBeDefined()
    expect(result.columnsChanged).toBe(true)
    expect(result.columns.find((c) => c.id === 'c-diff')!.options).toEqual([
      'Easy',
      'Medium',
      'Hard',
      'Insane',
    ])
    // The tracker passed in is left untouched.
    expect(tracker.columns.find((c) => c.id === 'c-diff')!.options).toHaveLength(3)

    expect(result.entries).toHaveLength(3)
    expect(result.entries[0]).toEqual({
      date: '2026-12-01',
      values: {
        'c-problem': 'Two Sum',
        'c-diff': 'Easy',
        'c-time': 20,
        'c-solved': true,
        [pattern.id]: 'Arrays',
      },
    })
    expect(result.entries[1].date).toBe('2026-12-21')
    expect(result.entries[1].values['c-time']).toBe(65)
    expect(result.entries[1].values['c-solved']).toBe(true)
    expect(result.entries[2].values['c-time']).toBeNull()
    expect(result.undated).toBe(1)
    expect(result.unreadable).toBe(1)
  })

  it('skips rows the tracker already holds, so re-importing a file is harmless', () => {
    const plan = planImport(tracker, table).map((p) =>
      p.header === 'Topic' ? { ...p, target: { type: 'skip' as const } } : p,
    )
    const first = buildImport(tracker, table, plan, { fallbackDate: '2026-12-21' })
    const withOptions = { ...tracker, columns: first.columns }
    const again = buildImport(withOptions, table, plan, {
      fallbackDate: '2026-12-21',
      existingEntries: first.entries,
      skipDuplicates: true,
    })
    expect(again.entries).toHaveLength(0)
    expect(again.duplicates).toBe(3)
  })

  it('still spots duplicates when the re-import adds a column the rows never had', () => {
    const skipTopic = planImport(tracker, table).map((p) =>
      p.header === 'Topic' ? { ...p, target: { type: 'skip' as const } } : p,
    )
    const first = buildImport(tracker, table, skipTopic, { fallbackDate: '2026-12-21' })
    const after = { ...tracker, columns: first.columns }
    // Second time round, Topic is unmatched again and proposed as a new column.
    const again = buildImport(after, table, planImport(after, table), {
      fallbackDate: '2026-12-21',
      existingEntries: first.entries,
      skipDuplicates: true,
    })
    expect(again.duplicates).toBe(3)
  })

  it('ignores existing columns the file does not fill when matching duplicates', () => {
    const plan = planImport(tracker, table)
    const first = buildImport(tracker, table, plan, { fallbackDate: '2026-12-21' })
    const after = { ...tracker, columns: first.columns }
    // Topic landed in a new column last time; this time it goes to a fresh one,
    // leaving last time's column untouched by the file.
    const again = buildImport(
      after,
      table,
      planImport(after, table).map((p) =>
        p.header === 'Topic'
          ? { ...p, target: { type: 'new' as const, name: 'Topic again', kind: 'text' as const } }
          : p,
      ),
      { fallbackDate: '2026-12-21', existingEntries: first.entries, skipDuplicates: true },
    )
    expect(again.duplicates).toBe(3)
  })
})
