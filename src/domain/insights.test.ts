import { describe, expect, it } from 'vitest'
import {
  completionsByCategory,
  dailySeries,
  distractionsByReason,
  focusByHour,
  goldenHour,
  headline,
  rangeBounds,
  rollingAverage,
  weeklySummary,
} from './insights'
import type {
  Distraction,
  FocusSession,
  Task,
  TaskCategory,
  TaskCompletion,
} from '@/lib/types'

const session = (startedAt: string, minutes: number): FocusSession => ({
  id: Math.random().toString(36).slice(2),
  createdAt: '',
  updatedAt: '',
  startedAt,
  endedAt: startedAt,
  durationSec: minutes * 60,
})

const completion = (date: string, status: TaskCompletion['status'] = 'done'): TaskCompletion => ({
  id: Math.random().toString(36).slice(2),
  createdAt: '',
  updatedAt: '',
  taskId: 't1',
  date,
  status,
})

const distraction = (at: string, reason: Distraction['reason']): Distraction => ({
  id: Math.random().toString(36).slice(2),
  createdAt: '',
  updatedAt: '',
  at,
  reason,
})

describe('daily series', () => {
  it('includes days with nothing on them', () => {
    // A line that skips blank days flatters a week you mostly missed.
    const points = dailySeries(
      [session('2026-08-10T10:00:00', 60)],
      [],
      '2026-08-10',
      '2026-08-13',
      0,
    )
    expect(points).toHaveLength(4)
    expect(points.map((p) => p.minutes)).toEqual([60, 0, 0, 0])
  })

  it('ignores anything outside the window', () => {
    const points = dailySeries(
      [session('2026-08-01T10:00:00', 60), session('2026-08-11T10:00:00', 30)],
      [],
      '2026-08-10',
      '2026-08-12',
      0,
    )
    expect(points.reduce((n, p) => n + p.minutes, 0)).toBe(30)
  })

  it('counts only completed occurrences', () => {
    const points = dailySeries(
      [],
      [completion('2026-08-10'), completion('2026-08-10', 'skipped')],
      '2026-08-10',
      '2026-08-10',
      0,
    )
    expect(points[0].completions).toBe(1)
  })

  it('skips sessions that never ended', () => {
    const running: FocusSession = { ...session('2026-08-10T10:00:00', 60), endedAt: null }
    const points = dailySeries([running], [], '2026-08-10', '2026-08-10', 0)
    expect(points[0].minutes).toBe(0)
  })
})

describe('rolling average', () => {
  it('trails rather than centres', () => {
    const points = dailySeries(
      [
        session('2026-08-10T10:00:00', 60),
        session('2026-08-11T10:00:00', 0),
        session('2026-08-12T10:00:00', 30),
      ],
      [],
      '2026-08-10',
      '2026-08-12',
      0,
    )
    const avg = rollingAverage(points, 3)
    // First point averages only itself; the last averages all three.
    expect(avg[0].avg).toBe(60)
    expect(avg[2].avg).toBe(30)
  })
})

describe('focus by hour', () => {
  it('attributes a session to the hour it started', () => {
    const hours = focusByHour([session('2026-08-10T14:30:00', 90)], '2026-08-01', '2026-08-31')
    expect(hours[14].minutes).toBe(90)
    expect(hours[15].minutes).toBe(0)
  })

  it('always returns all 24 hours', () => {
    expect(focusByHour([], '2026-08-01', '2026-08-31')).toHaveLength(24)
  })

  it('names the busiest hour, or nothing when idle', () => {
    const hours = focusByHour(
      [session('2026-08-10T21:00:00', 120), session('2026-08-11T09:00:00', 30)],
      '2026-08-01',
      '2026-08-31',
    )
    expect(goldenHour(hours)?.hour).toBe(21)
    expect(goldenHour(focusByHour([], '2026-08-01', '2026-08-31'))).toBeNull()
  })
})

describe('weekly summary', () => {
  it('rolls days into Monday-aligned weeks', () => {
    const points = dailySeries(
      [session('2026-08-10T10:00:00', 60), session('2026-08-18T10:00:00', 30)],
      [],
      '2026-08-10',
      '2026-08-18',
      0,
    )
    const weeks = weeklySummary(points)
    expect(weeks.map((w) => w.week)).toEqual(['2026-08-10', '2026-08-17'])
    expect(weeks.map((w) => w.minutes)).toEqual([60, 30])
  })
})

describe('breakdowns', () => {
  it('ranks distraction reasons by frequency', () => {
    const slices = distractionsByReason(
      [
        distraction('2026-08-10T10:00:00', 'phone'),
        distraction('2026-08-10T11:00:00', 'phone'),
        distraction('2026-08-10T12:00:00', 'snack'),
      ],
      '2026-08-01',
      '2026-08-31',
    )
    expect(slices).toEqual([
      { name: 'Phone', value: 2 },
      { name: 'Snack', value: 1 },
    ])
  })

  it('joins completions back to their task category', () => {
    const tasks: Task[] = [
      {
        id: 't1',
        createdAt: '',
        updatedAt: '',
        ref: 'TRK-1',
        title: 'x',
        categoryId: 'c-dsa',
        status: 'todo',
        priority: 'medium',
        horizon: 'daily',
      },
    ]
    const categories: TaskCategory[] = [
      { id: 'c-dsa', createdAt: '', updatedAt: '', name: 'DSA', tone: 'primary', builtIn: true, order: 0, archived: false },
    ]
    const slices = completionsByCategory(
      [completion('2026-08-10'), completion('2026-08-11')],
      tasks,
      categories,
      '2026-08-01',
      '2026-08-31',
    )
    expect(slices).toEqual([{ name: 'DSA', value: 2 }])
  })

  it('files an orphaned completion as uncategorised rather than dropping it', () => {
    const slices = completionsByCategory(
      [completion('2026-08-10')],
      [],
      [],
      '2026-08-01',
      '2026-08-31',
    )
    expect(slices).toEqual([{ name: 'Uncategorised', value: 1 }])
  })
})

describe('headline figures', () => {
  const points = dailySeries(
    [session('2026-08-10T10:00:00', 120), session('2026-08-12T10:00:00', 60)],
    [completion('2026-08-10')],
    '2026-08-10',
    '2026-08-16',
    0,
  )

  it('averages over active days, not the whole window', () => {
    const h = headline(
      points,
      [session('2026-08-10T10:00:00', 120), session('2026-08-12T10:00:00', 60)],
      [],
      '2026-08-10',
      '2026-08-16',
      0,
    )
    expect(h.totalMinutes).toBe(180)
    expect(h.activeDays).toBe(2)
    // 90, not 180/7 — the days you never meant to work should not count.
    expect(h.averageOnActiveDays).toBe(90)
  })

  it('reports an interruption rate per hour of focus', () => {
    const h = headline(
      points,
      [],
      [
        distraction('2026-08-10T10:30:00', 'phone'),
        distraction('2026-08-10T11:00:00', 'social'),
        distraction('2026-08-12T10:10:00', 'snack'),
      ],
      '2026-08-10',
      '2026-08-16',
      0,
    )
    // 3 interruptions over 3 hours.
    expect(h.distractionsPerHour).toBe(1)
  })

  it('avoids dividing by zero focus', () => {
    const empty = dailySeries([], [], '2026-08-10', '2026-08-11', 0)
    const h = headline(empty, [], [distraction('2026-08-10T10:00:00', 'phone')], '2026-08-10', '2026-08-11', 0)
    expect(h.distractionsPerHour).toBe(0)
    expect(h.averageOnActiveDays).toBe(0)
  })
})

describe('range presets', () => {
  it('counts the window inclusively', () => {
    // 30 days ending today means 29 days back, not 30.
    expect(rangeBounds('30d', '2026-08-30')).toEqual({ from: '2026-08-01', to: '2026-08-30' })
  })
})
