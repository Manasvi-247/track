import { describe, expect, it, vi } from 'vitest'

// The sync rules are pure; keep the storage layer out of a node test run.
vi.mock('@/lib/repo', () => ({ repo: {} }))
vi.mock('./taskDetail', () => ({ createTask: vi.fn() }))
vi.mock('./today', () => ({ setTaskStatusOn: vi.fn() }))

import type { Task, TaskCompletion, TrackerEntry, World } from '@/lib/types'
import { dayTaskChanges, dayTaskTitle } from './worldTasks'

const world: World = {
  id: 'w', createdAt: '', updatedAt: '', name: 'DSA world', tone: 'primary',
  start: '2027-01-01', end: '2027-01-02', trackerId: 't', problemColumnId: 'p', solvedColumnId: 's',
  goalId: null, archived: false,
  days: [
    { id: 'd1', date: '2027-01-01', load: 'light', topic: 'Arrays', taskId: 'task1' },
    { id: 'd2', date: '2027-01-02', load: 'revision', topic: 'Revise', taskId: 'task2' },
  ],
}
const task = (id: string, status: Task['status'] = 'todo'): Task => ({
  id, createdAt: '', updatedAt: '', ref: 'TRK-1', title: id, categoryId: 'c', status,
  priority: 'medium', horizon: 'daily', scheduledDate: id === 'task1' ? '2027-01-01' : '2027-01-02',
})
const row = (id: string, solved: boolean): TrackerEntry => ({
  id, createdAt: '', updatedAt: '', trackerId: 't', date: '2027-01-01', values: { p: id, s: solved },
})

describe('dayTaskTitle', () => {
  it('names the world, topic and problem count', () => {
    expect(dayTaskTitle(world, { topic: 'Arrays' }, 6)).toBe('DSA world: Arrays (6 problems)')
    expect(dayTaskTitle(world, { topic: 'Revise' }, 0)).toBe('DSA world: Revise')
  })
})

describe('dayTaskChanges', () => {
  const tasks = [task('task1'), task('task2')]

  it('ticks a day task once every problem that day is solved', () => {
    const r1 = dayTaskChanges([world], [row('a', true), row('b', false)], tasks, [], new Map())
    expect(r1.changes).toEqual([])
    const r2 = dayTaskChanges([world], [row('a', true), row('b', true)], tasks, [], r1.next)
    expect(r2.changes.map((c) => [c.task.id, c.to])).toEqual([['task1', 'done']])
  })

  it('catches up on first look when the day is already solved', () => {
    const r = dayTaskChanges([world], [row('a', true)], tasks, [], new Map())
    expect(r.changes.map((c) => c.to)).toEqual(['done'])
  })

  it('reopens the task when a solved day loses a tick', () => {
    const done = [task('task1', 'done'), task('task2')]
    const prev = new Map([['w:2027-01-01', true]])
    const r = dayTaskChanges([world], [row('a', false)], done, [], prev)
    expect(r.changes.map((c) => [c.task.id, c.to])).toEqual([['task1', 'todo']])
  })

  it('leaves a hand-ticked task alone while its problems do not change', () => {
    const done = [task('task1', 'done'), task('task2', 'done')]
    const r = dayTaskChanges([world], [row('a', false)], done, [], new Map([['w:2027-01-01', false]]))
    expect(r.changes).toEqual([])
  })

  it('reads the day\'s completion row before the task\'s own status', () => {
    const completion: TaskCompletion = { id: 'c', createdAt: '', updatedAt: '', taskId: 'task1', date: '2027-01-01', status: 'done' }
    const r = dayTaskChanges([world], [row('a', true)], tasks, [completion], new Map())
    expect(r.changes).toEqual([])
  })

  it('never ticks a day that has no problems', () => {
    const r = dayTaskChanges([world], [], tasks, [], new Map())
    expect(r.changes).toEqual([])
  })
})
