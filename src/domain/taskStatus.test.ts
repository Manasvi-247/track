import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DayTask } from './today'
import type { Task, TaskCompletion } from '@/lib/types'

/**
 * XP follows the transition, not the write.
 *
 * Re-asserting a status the occurrence already holds must not stack a second
 * award onto the same completion, and must not revoke one that was never
 * granted.
 */

const completions: TaskCompletion[] = []

const repoMock = {
  taskCompletions: {
    create: vi.fn(async (data: Partial<TaskCompletion>) => {
      const row = {
        id: `c${completions.length}`,
        createdAt: '',
        updatedAt: '',
        ...data,
      } as TaskCompletion
      completions.push(row)
      return row
    }),
    update: vi.fn(async (id: string, patch: Partial<TaskCompletion>) => {
      const row = completions.find((c) => c.id === id)
      if (row) Object.assign(row, patch)
    }),
  },
  tasks: { update: vi.fn(async () => {}) },
}

const awardXp = vi.fn(async () => {})
const revokeXp = vi.fn(async () => {})

vi.mock('@/lib/repo', () => ({ repo: repoMock }))
vi.mock('@/lib/awards', () => ({ awardXp, revokeXp }))

const { setTaskStatusOn } = await import('./today')

const task: Task = {
  id: 't1',
  createdAt: '',
  updatedAt: '',
  title: 'Solve 2 mediums',
  ref: 'TRK-1',
  categoryId: 'cat-dsa',
  status: 'todo',
  priority: 'high',
  horizon: 'daily',
  scheduledDate: '2026-08-17',
}

const entry = (status: DayTask['status'], completion?: TaskCompletion): DayTask => ({
  task,
  status,
  completion,
})

describe('setTaskStatusOn', () => {
  beforeEach(() => {
    completions.length = 0
    vi.clearAllMocks()
  })

  it('awards xp when a task becomes done', async () => {
    await setTaskStatusOn(entry('todo'), '2026-08-17', 'done')
    expect(awardXp).toHaveBeenCalledTimes(1)
    expect(awardXp).toHaveBeenCalledWith('task-completed', 15, 'c0')
  })

  it('does not award twice when done is re-asserted', async () => {
    await setTaskStatusOn(entry('todo'), '2026-08-17', 'done')
    const existing = completions[0]
    vi.clearAllMocks()

    // A status dropdown re-selecting "done", or a bulk mark-all-done pass.
    await setTaskStatusOn(entry('done', existing), '2026-08-17', 'done')

    expect(awardXp).not.toHaveBeenCalled()
    expect(revokeXp).not.toHaveBeenCalled()
  })

  it('revokes xp when an already-done task is un-ticked', async () => {
    await setTaskStatusOn(entry('todo'), '2026-08-17', 'done')
    const existing = completions[0]
    vi.clearAllMocks()

    await setTaskStatusOn(entry('done', existing), '2026-08-17', 'todo')

    expect(revokeXp).toHaveBeenCalledTimes(1)
    expect(revokeXp).toHaveBeenCalledWith('task-completed', existing.id)
  })

  it('does not revoke xp that was never awarded', async () => {
    await setTaskStatusOn(entry('todo'), '2026-08-17', 'in-progress')
    expect(awardXp).not.toHaveBeenCalled()
    expect(revokeXp).not.toHaveBeenCalled()
  })

  it('scores by the task priority', async () => {
    await setTaskStatusOn(entry('todo', undefined), '2026-08-17', 'done')
    // 'high' is worth 15.
    expect(awardXp).toHaveBeenCalledWith('task-completed', 15, expect.any(String))
  })
})
