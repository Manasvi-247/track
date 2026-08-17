import { describe, expect, it } from 'vitest'
import { occursOn } from './recurrence'
import { buildDayActivity, computeStreaks, heatLevel, type DayActivity } from './streaks'
import { applyReview, dueQueue, nextStage } from './revision'
import { levelFromXp, xpForFocusSeconds, xpThreshold } from './xp'
import { computeGoalProgress, requiredPerDay, suggestedStatus } from './goals'
import type { FocusSession, Goal, RevisionItem, Task, TaskCompletion } from '@/lib/types'

const baseTask = (over: Partial<Task> = {}): Task => ({
  id: 't1',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  deletedAt: null,
  title: 'Study',
  ref: 'TRK-1',
  categoryId: 'cat-dsa',
  status: 'todo',
  priority: 'medium',
  horizon: 'daily',
  scheduledDate: '2026-01-05', // a Monday
  ...over,
})

describe('recurrence', () => {
  it('matches a one-off task only on its scheduled date', () => {
    const t = baseTask()
    expect(occursOn(t, '2026-01-05')).toBe(true)
    expect(occursOn(t, '2026-01-06')).toBe(false)
  })

  it('repeats daily on the given interval and never before the anchor', () => {
    const t = baseTask({ recurrence: { freq: 'daily', interval: 2 } })
    expect(occursOn(t, '2026-01-05')).toBe(true)
    expect(occursOn(t, '2026-01-06')).toBe(false)
    expect(occursOn(t, '2026-01-07')).toBe(true)
    expect(occursOn(t, '2026-01-03')).toBe(false)
  })

  it('repeats weekly only on the selected weekdays', () => {
    // Mondays and Wednesdays.
    const t = baseTask({ recurrence: { freq: 'weekly', interval: 1, byWeekday: [1, 3] } })
    expect(occursOn(t, '2026-01-05')).toBe(true) // Mon
    expect(occursOn(t, '2026-01-07')).toBe(true) // Wed
    expect(occursOn(t, '2026-01-08')).toBe(false) // Thu
    expect(occursOn(t, '2026-01-12')).toBe(true) // next Mon
  })

  it('honours a fortnightly interval across week boundaries', () => {
    const t = baseTask({ recurrence: { freq: 'weekly', interval: 2, byWeekday: [1] } })
    expect(occursOn(t, '2026-01-05')).toBe(true)
    expect(occursOn(t, '2026-01-12')).toBe(false) // skipped week
    expect(occursOn(t, '2026-01-19')).toBe(true)
  })

  it('stops at the until date', () => {
    const t = baseTask({ recurrence: { freq: 'daily', interval: 1, until: '2026-01-07' } })
    expect(occursOn(t, '2026-01-07')).toBe(true)
    expect(occursOn(t, '2026-01-08')).toBe(false)
  })

  it('repeats monthly on the same day of month', () => {
    const t = baseTask({ scheduledDate: '2026-01-15', recurrence: { freq: 'monthly', interval: 1 } })
    expect(occursOn(t, '2026-02-15')).toBe(true)
    expect(occursOn(t, '2026-02-14')).toBe(false)
  })
})

describe('streaks', () => {
  const activity = (days: Record<string, [number, number]>): DayActivity =>
    Object.fromEntries(
      Object.entries(days).map(([d, [focusMinutes, completions]]) => [
        d,
        { focusMinutes, completions },
      ]),
    )

  it('counts a day active on completions alone', () => {
    const a = activity({ '2026-03-01': [0, 1] })
    expect(heatLevel(a, '2026-03-01', 25)).toBeGreaterThan(0)
  })

  it('builds per-day totals from sessions and completions', () => {
    const sessions: FocusSession[] = [
      {
        id: 's1',
        createdAt: '',
        updatedAt: '',
        startedAt: '2026-03-01T10:00:00.000Z',
        endedAt: '2026-03-01T11:00:00.000Z',
        durationSec: 3600,
      },
    ]
    const completions: TaskCompletion[] = [
      { id: 'c1', createdAt: '', updatedAt: '', taskId: 't1', date: '2026-03-01', status: 'done' },
      {
        id: 'c2',
        createdAt: '',
        updatedAt: '',
        taskId: 't2',
        date: '2026-03-01',
        status: 'skipped',
      },
    ]
    const a = buildDayActivity(sessions, completions, 0)
    expect(a['2026-03-01'].focusMinutes).toBe(60)
    // Only 'done' counts — a skipped task is not an achievement.
    expect(a['2026-03-01'].completions).toBe(1)
  })

  it('steps over an excused office day instead of breaking the streak', () => {
    const today = new Date()
    const iso = (offset: number) => {
      const d = new Date(today)
      d.setDate(d.getDate() - offset)
      return d.toISOString().slice(0, 10)
    }
    // Active today and 2 days ago; yesterday was an office day.
    const a = activity({ [iso(0)]: [60, 1], [iso(2)]: [60, 1] })
    const excused = new Set([iso(1)])

    expect(computeStreaks(a, 25, 0, excused).current).toBe(2)
    // Without the excuse the streak would stop at today.
    expect(computeStreaks(a, 25, 0, new Set()).current).toBe(1)
  })
})

describe('xp and levels', () => {
  it('awards one xp per five focused minutes', () => {
    expect(xpForFocusSeconds(300)).toBe(1)
    expect(xpForFocusSeconds(3600)).toBe(12)
    expect(xpForFocusSeconds(60)).toBe(0)
  })

  it('starts at level 1 and grows super-linearly', () => {
    expect(levelFromXp(0).level).toBe(1)
    expect(levelFromXp(xpThreshold(2)).level).toBe(2)
    expect(levelFromXp(xpThreshold(5) - 1).level).toBe(4)
    expect(xpThreshold(3)).toBeGreaterThan(xpThreshold(2))
  })

  it('reports progress within the current level', () => {
    const info = levelFromXp(xpThreshold(3))
    expect(info.progress).toBe(0)
    expect(info.toNext).toBe(xpThreshold(4) - xpThreshold(3))
  })
})

describe('spaced revision', () => {
  const intervals = [1, 3, 7, 21]

  it('advances one rung on ok and two on easy', () => {
    expect(nextStage(0, 'ok', 4)).toBe(1)
    expect(nextStage(0, 'easy', 4)).toBe(2)
  })

  it('resets to the start on again', () => {
    expect(nextStage(3, 'again', 4)).toBe(0)
  })

  it('clamps at the top of the ladder', () => {
    expect(nextStage(3, 'easy', 4)).toBe(3)
  })

  it('schedules the next review by the new stage interval', () => {
    expect(applyReview({ stage: 0 }, 'ok', intervals, '2026-05-01')).toEqual({
      stage: 1,
      nextDueDate: '2026-05-04',
    })
    expect(applyReview({ stage: 2 }, 'again', intervals, '2026-05-01')).toEqual({
      stage: 0,
      nextDueDate: '2026-05-02',
    })
  })

  it('queues overdue items oldest first and respects the daily cap', () => {
    const mk = (id: string, due: string): RevisionItem => ({
      id,
      createdAt: '',
      updatedAt: '',
      title: id,
      stage: 0,
      nextDueDate: due,
      history: [],
    })
    const items = [mk('c', '2026-05-03'), mk('a', '2026-05-01'), mk('b', '2026-05-02')]
    const q = dueQueue(items, '2026-05-03', 2)
    expect(q.map((i) => i.id)).toEqual(['a', 'b'])
  })
})

describe('goal progress', () => {
  const goal: Goal = {
    id: 'g1',
    createdAt: '',
    updatedAt: '',
    title: '300 LeetCode',
    start: '2026-01-01',
    end: '2026-01-10',
    metric: { kind: 'tasks-completed', target: 10 },
    status: 'active',
  }

  const ctx = (completions: TaskCompletion[]) => ({
    completions,
    sessions: [],
    trackerEntries: [],
    dayStartHour: 0,
  })

  const done = (date: string, n: number): TaskCompletion[] =>
    Array.from({ length: n }, (_, i) => ({
      id: `${date}-${i}`,
      createdAt: '',
      updatedAt: '',
      taskId: `t${i}`,
      date,
      status: 'done' as const,
    }))

  it('counts only completions inside the goal window', () => {
    const p = computeGoalProgress(goal, ctx([...done('2026-01-02', 3), ...done('2026-02-01', 5)]))
    expect(p.value).toBe(3)
  })

  it('flags behind pace when progress lags the clock', () => {
    // Day 8 of 10 with only 2 of 10 done.
    const p = computeGoalProgress(goal, ctx(done('2026-01-02', 2)), '2026-01-08')
    expect(p.pace).toBe('behind')
  })

  it('flags ahead when progress outruns the clock', () => {
    const p = computeGoalProgress(goal, ctx(done('2026-01-02', 8)), '2026-01-03')
    expect(p.pace).toBe('ahead')
  })

  it('suggests achieved as soon as the target is met, even early', () => {
    const p = computeGoalProgress(goal, ctx(done('2026-01-02', 10)), '2026-01-03')
    expect(suggestedStatus(goal, p, '2026-01-03')).toBe('achieved')
  })

  it('suggests missed only once the window has closed', () => {
    const short = computeGoalProgress(goal, ctx(done('2026-01-02', 2)), '2026-01-08')
    expect(suggestedStatus(goal, short, '2026-01-08')).toBeNull()

    const expired = computeGoalProgress(goal, ctx(done('2026-01-02', 2)), '2026-01-15')
    expect(suggestedStatus(goal, expired, '2026-01-15')).toBe('missed')
  })

  it('suggests nothing for a goal that is already settled', () => {
    const archived = { ...goal, status: 'archived' as const }
    const p = computeGoalProgress(archived, ctx([]), '2026-01-15')
    expect(suggestedStatus(archived, p, '2026-01-15')).toBeNull()
  })

  it('works out the daily pace needed to finish', () => {
    // 8 left with 4 days to go, counting today, is 2 a day.
    const p = computeGoalProgress(goal, ctx(done('2026-01-02', 2)), '2026-01-07')
    expect(p.daysLeft).toBe(3)
    expect(requiredPerDay(p)).toBe(2)
  })

  it('asks for nothing more once the target is met', () => {
    const p = computeGoalProgress(goal, ctx(done('2026-01-02', 10)), '2026-01-05')
    expect(requiredPerDay(p)).toBeNull()
  })

  it('reports done once the target is met', () => {
    const p = computeGoalProgress(goal, ctx(done('2026-01-02', 10)), '2026-01-05')
    expect(p.pace).toBe('done')
    expect(p.ratio).toBe(1)
  })
})
