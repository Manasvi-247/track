import { describe, expect, it } from 'vitest'
import type { TrackerEntry, World } from '@/lib/types'
import { parseCsv } from './csvImport'
import {
  dayProgress,
  initialMonth,
  monthWeeks,
  planMonths,
  parseLoad,
  parsePlan,
  problemRows,
  roadmapWeeks,
  splitProblems,
  summarise,
  worldColumns,
} from './worlds'

const CSV = [
  'Date,Load,Topic,Class topics covered,Learn first (algorithms),Practice (Striver A2Z),Target,Status,Solved,Notes',
  '2026-12-26,Light,OOP and maths,OOP: Intro,Big-O,"Count all Digits, Reverse a number, Pow(x, n)",3,To do,,Light day',
  '27/12/2026,Heavy,Arrays,Subarrays,Kadane,"Two Sum; Majority Element-I",2,To do,,',
  'later,Light,Broken,,,,,,,',
  '2026-12-28,Revision,Revision 1,Everything,Redo,"Redo every unsolved problem from the week, then one timed set",6,To do,,',
].join('\n')

describe('parsePlan', () => {
  const plan = parsePlan(parseCsv(CSV))

  it('reads each recognised column', () => {
    expect(plan.fields).toMatchObject({
      date: 'Date',
      load: 'Load',
      topic: 'Topic',
      classTopics: 'Class topics covered',
      learn: 'Learn first (algorithms)',
      practice: 'Practice (Striver A2Z)',
      notes: 'Notes',
    })
  })

  it('turns practice lists into problems, keeping bracketed commas', () => {
    expect(plan.days[0]).toMatchObject({
      date: '2026-12-26',
      load: 'light',
      topic: 'OOP and maths',
      learn: 'Big-O',
      notes: 'Light day',
      problems: ['Count all Digits', 'Reverse a number', 'Pow(x, n)'],
    })
    expect(plan.days[1]).toMatchObject({ date: '2026-12-27', load: 'heavy', problems: ['Two Sum', 'Majority Element-I'] })
  })

  it('keeps a revision day\'s instruction as a note, not as problems', () => {
    expect(plan.days[2].problems).toEqual([])
    expect(plan.days[2].practiceNote).toMatch(/^Redo every unsolved/)
  })

  it('reports rows without a usable date', () => {
    expect(plan.skipped).toEqual([{ row: 4, reason: '"later" isn\'t a date' }])
  })
})

describe('helpers', () => {
  it('parses loads loosely', () => {
    expect(parseLoad('HEAVY')).toBe('heavy')
    expect(parseLoad('Revision')).toBe('revision')
    expect(parseLoad('')).toBe('light')
  })

  it('splits on commas, semicolons and new lines only outside brackets', () => {
    expect(splitProblems('A, B (x, y); C\nD.')).toEqual(['A', 'B (x, y)', 'C', 'D'])
  })
})

describe('progress', () => {
  let n = 0
  const ids = worldColumns(() => `c${n++}`)
  const plan = parsePlan(parseCsv(CSV))
  const world: World = {
    id: 'w',
    createdAt: '',
    updatedAt: '',
    name: 'DSA',
    tone: 'primary',
    start: '2026-12-26',
    end: '2026-12-28',
    trackerId: 't',
    problemColumnId: ids.problemColumnId,
    solvedColumnId: ids.solvedColumnId,
    days: plan.days.map(({ problems: _p, ...d }, i) => ({ ...d, id: `d${i}` })),
    archived: false,
  }
  const entries: TrackerEntry[] = problemRows(plan.days, ids.problemColumnId, ids.solvedColumnId).map(
    (r, i) => ({ ...r, id: `e${i}`, trackerId: 't', createdAt: '', updatedAt: '' }),
  )
  const solve = (i: number) => {
    entries[i] = { ...entries[i], values: { ...entries[i].values, [ids.solvedColumnId]: true } }
  }

  it('creates one unsolved row per problem on its day', () => {
    expect(entries).toHaveLength(5)
    expect(entries[3]).toMatchObject({ date: '2026-12-27', values: { [ids.problemColumnId]: 'Two Sum', [ids.solvedColumnId]: false } })
  })

  it('counts a day done once every problem is ticked', () => {
    solve(0)
    solve(1)
    solve(2)
    const days = dayProgress(world, entries, '2026-12-27')
    expect(days.map((d) => [d.solved, d.total, d.done])).toEqual([
      [3, 3, true],
      [0, 2, false],
      [0, 0, false],
    ])
  })

  it('is on track while only today is unfinished, and behind once a day is missed', () => {
    expect(summarise(world, entries, '2026-12-27')).toMatchObject({ pace: 'on-track', backlog: 0, solved: 3, total: 5 })
    const later = summarise(world, entries, '2026-12-28')
    expect(later).toMatchObject({ pace: 'behind', backlog: 2, dueSoFar: 5 })
    expect(later.current?.day.date).toBe('2026-12-28')
  })

  it('ignores rows from other trackers and deleted rows', () => {
    const noise = [{ ...entries[3], id: 'x', trackerId: 'other' }, { ...entries[4], id: 'y', deletedAt: 'now' }]
    expect(summarise(world, [...entries, ...noise], '2026-12-27').total).toBe(5)
  })

  it('lays the plan out in Monday-first weeks', () => {
    // 26 Dec 2026 is a Saturday.
    expect(roadmapWeeks(world)).toEqual([[null, null, null, null, null, '2026-12-26', '2026-12-27'], ['2026-12-28', null, null, null, null, null, null]])
  })
})

describe('custom formats', () => {
  const table = parseCsv(
    ['Week day,Chapter,Exercises,Remarks', 'Day 1,Kinematics,"Q1, Q2",easy', 'Day 2,Forces,Q3,', ',,,'].join('\n'),
  )

  it('guesses what it can and leaves the rest unmapped', () => {
    const plan = parsePlan(table)
    expect(plan.fields).toEqual({ date: 'Week day', topic: 'Chapter', practice: 'Exercises', notes: 'Remarks' })
    // "Day 1" is not a date, so until the user unmaps it every row is skipped.
    expect(plan.days).toEqual([])
    expect(plan.skipped).toHaveLength(2)
  })

  it('uses a hand-picked mapping and numbers dateless rows from a start date', () => {
    const plan = parsePlan(table, {
      mapping: { date: null, load: null, topic: 1, classTopics: null, learn: null, practice: 2, notes: 3 },
      startDate: '2027-03-01',
    })
    expect(plan.days.map((d) => [d.date, d.topic, d.problems, d.notes])).toEqual([
      ['2027-03-01', 'Kinematics', ['Q1', 'Q2'], 'easy'],
      ['2027-03-02', 'Forces', ['Q3'], undefined],
    ])
  })

  it('skips a second row for the same date', () => {
    const plan = parsePlan(parseCsv('Date,Topic\n2027-01-01,A\n2027-01-01,B'))
    expect(plan.days.map((d) => d.topic)).toEqual(['A'])
    expect(plan.skipped[0].reason).toMatch(/twice/)
  })
})

describe('roadmap months', () => {
  const plan = { start: '2026-12-26', end: '2027-02-15' }

  it('lists the months a plan touches, across a year end', () => {
    expect(planMonths(plan)).toEqual(['2026-12', '2027-01', '2027-02'])
  })

  it('lays a month out Monday-first', () => {
    // 1 Feb 2027 is a Monday; February 2027 has 28 days: exactly four weeks.
    const feb = monthWeeks('2027-02')
    expect(feb).toHaveLength(4)
    expect(feb[0][0]).toBe('2027-02-01')
    expect(feb[3][6]).toBe('2027-02-28')
    // 1 Dec 2026 is a Tuesday.
    expect(monthWeeks('2026-12')[0].slice(0, 2)).toEqual([null, '2026-12-01'])
  })

  it('opens on today\'s month, or the nearest end of the plan', () => {
    expect(initialMonth(plan, '2027-01-10')).toBe('2027-01')
    expect(initialMonth(plan, '2026-11-02')).toBe('2026-12')
    expect(initialMonth(plan, '2027-05-01')).toBe('2027-02')
  })
})
