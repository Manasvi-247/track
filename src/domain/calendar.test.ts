import { describe, expect, it } from 'vitest'
import { dayVerdict, layoutDay, minutesFromTime, visibleHours, weekDays } from './calendar'
import type { FocusSession, Task } from '@/lib/types'

const task = (over: Partial<Task> = {}): Task => ({
  id: Math.random().toString(36).slice(2),
  createdAt: '',
  updatedAt: '',
  ref: 'TRK-1',
  title: 'Study',
  categoryId: 'c1',
  status: 'todo',
  priority: 'medium',
  horizon: 'daily',
  scheduledDate: '2026-08-17',
  ...over,
})

const session = (startedAt: string, minutes: number): FocusSession => ({
  id: Math.random().toString(36).slice(2),
  createdAt: '',
  updatedAt: '',
  startedAt,
  endedAt: startedAt,
  durationSec: minutes * 60,
})

describe('time parsing', () => {
  it('converts HH:mm to minutes from midnight', () => {
    expect(minutesFromTime('09:30')).toBe(570)
    expect(minutesFromTime('00:00')).toBe(0)
  })

  it('treats a missing or broken time as untimed', () => {
    expect(minutesFromTime(null)).toBeNull()
    expect(minutesFromTime('')).toBeNull()
    expect(minutesFromTime('nonsense')).toBeNull()
  })
})

describe('day layout', () => {
  it('separates timed tasks from untimed ones', () => {
    const day = layoutDay(
      '2026-08-17',
      [task({ scheduledTime: '10:00' }), task({ scheduledTime: null })],
      [],
      0,
    )
    expect(day.timed).toHaveLength(1)
    expect(day.untimed).toHaveLength(1)
  })

  it('gives a task with no estimate a usable height', () => {
    // A zero-height block cannot be seen or clicked.
    const day = layoutDay('2026-08-17', [task({ scheduledTime: '10:00' })], [], 0)
    expect(day.timed[0].duration).toBeGreaterThan(0)
  })

  it('honours an explicit estimate', () => {
    const day = layoutDay(
      '2026-08-17',
      [task({ scheduledTime: '10:00', estimatedMinutes: 90 })],
      [],
      0,
    )
    expect(day.timed[0].duration).toBe(90)
  })

  it('places sessions by their start time and keeps very short ones visible', () => {
    const day = layoutDay('2026-08-17', [], [session('2026-08-17T14:30:00', 2)], 0)
    expect(day.sessions[0].start).toBe(14 * 60 + 30)
    expect(day.sessions[0].duration).toBeGreaterThanOrEqual(12)
  })

  it('ignores sessions from other days and ones still running', () => {
    const running: FocusSession = { ...session('2026-08-17T10:00:00', 30), endedAt: null }
    const day = layoutDay(
      '2026-08-17',
      [],
      [running, session('2026-08-16T10:00:00', 30)],
      0,
    )
    expect(day.sessions).toHaveLength(0)
  })

  it('expands a recurring task onto every day it lands on', () => {
    const daily = task({
      scheduledDate: '2026-08-10',
      scheduledTime: '08:00',
      recurrence: { freq: 'daily', interval: 1 },
    })
    expect(layoutDay('2026-08-17', [daily], [], 0).timed).toHaveLength(1)
    expect(layoutDay('2026-08-18', [daily], [], 0).timed).toHaveLength(1)
  })

  it('totals planned and logged minutes separately', () => {
    const day = layoutDay(
      '2026-08-17',
      [task({ scheduledTime: '10:00', estimatedMinutes: 60 })],
      [session('2026-08-17T10:00:00', 25)],
      0,
    )
    expect(day.plannedMinutes).toBe(60)
    expect(day.loggedMinutes).toBe(25)
  })
})

describe('visible hours', () => {
  it('keeps a sensible working window when the day is empty', () => {
    const empty = layoutDay('2026-08-17', [], [], 0)
    const { from, to } = visibleHours([empty])
    expect(from).toBeLessThanOrEqual(8)
    expect(to).toBeGreaterThanOrEqual(19)
  })

  it('stretches to cover a late-night session', () => {
    const day = layoutDay('2026-08-17', [], [session('2026-08-17T23:00:00', 30)], 0)
    expect(visibleHours([day]).to).toBe(24)
  })

  it('stretches to cover an early start and never goes below zero', () => {
    const day = layoutDay('2026-08-17', [], [session('2026-08-17T00:15:00', 30)], 0)
    expect(visibleHours([day]).from).toBe(0)
  })
})

describe('week', () => {
  it('runs Monday to Sunday around the anchor', () => {
    const days = weekDays('2026-08-19') // a Wednesday
    expect(days).toHaveLength(7)
    expect(days[0]).toBe('2026-08-17')
    expect(days[6]).toBe('2026-08-23')
  })
})

describe('verdict', () => {
  it('names the gap between planned and logged', () => {
    const day = layoutDay(
      '2026-08-17',
      [task({ scheduledTime: '10:00', estimatedMinutes: 60 })],
      [session('2026-08-17T10:00:00', 30)],
      0,
    )
    expect(dayVerdict(day)).toContain('50%')
  })

  it('is explicit when one side is missing', () => {
    const planned = layoutDay('2026-08-17', [task({ scheduledTime: '10:00' })], [], 0)
    expect(dayVerdict(planned)).toContain('nothing logged')

    const logged = layoutDay('2026-08-17', [], [session('2026-08-17T10:00:00', 30)], 0)
    expect(dayVerdict(logged)).toContain('none of it planned')

    expect(dayVerdict(layoutDay('2026-08-17', [], [], 0))).toBe('nothing planned or logged')
  })
})
