import { repo } from '@/lib/repo'
import type { ID, Task, TaskCategory, TaskCompletion, TaskStatus, TrackerEntry, World, WorldDay } from '@/lib/types'
import { createTask, createTasks } from './taskDetail'
import { setTaskStatusOn } from './today'
import { problemsByDate, solvedOf } from './worlds'

/**
 * Each plan day is mirrored by one ordinary task, so the plan shows up in
 * Tasks, the dashboard's Today list and the calendar like any other work.
 *
 * The task is a reflection, not a second source of truth: the problems decide
 * whether the day is done, and the task follows them.
 */

/**
 * The category new day tasks go in when the user hasn't picked one: "DSA" if
 * the account has it, else the first category. Looked up by name because the
 * built-in ids differ per account on the server.
 */
export function defaultWorldCategory(categories: TaskCategory[]): ID | undefined {
  const live = categories.filter((c) => !c.deletedAt && !c.archived)
  return (live.find((c) => c.name.trim().toLowerCase() === 'dsa') ?? live[0])?.id
}

export function dayTaskTitle(world: Pick<World, 'name'>, day: Pick<WorldDay, 'topic'>, problems: number): string {
  const count = problems > 0 ? ` (${problems} problem${problems === 1 ? '' : 's'})` : ''
  return `${world.name}: ${day.topic}${count}`
}

function dayTaskData(world: Pick<World, 'name'>, day: WorldDay, problems: number, categoryId: ID) {
  return {
    title: dayTaskTitle(world, day, problems),
    description: [
      day.learn && `**Learn first:** ${day.learn}`,
      day.practiceNote && `**Practice:** ${day.practiceNote}`,
      day.notes,
    ]
      .filter(Boolean)
      .join('\n\n') || undefined,
    categoryId,
    status: 'todo' as TaskStatus,
    // Heavy days are the ones worth seeing first in a list of everything else.
    priority: day.load === 'heavy' ? ('high' as const) : ('medium' as const),
    horizon: 'daily' as const,
    scheduledDate: day.date,
    dueDate: day.date,
    labels: [world.name],
  }
}

/** Creates the task for one day and returns its id. */
export async function createDayTask(
  world: Pick<World, 'name'>,
  day: WorldDay,
  problems: number,
  categoryId: ID,
): Promise<ID> {
  const task = await createTask(dayTaskData(world, day, problems, categoryId))
  return task.id
}

/**
 * Creates the tasks for many days in one batch, returning their ids in the
 * same order. Used when a world is made or its days are first added to Tasks.
 */
export async function createDayTasks(
  world: Pick<World, 'name'>,
  days: { day: WorldDay; problems: number }[],
  categoryId: ID,
): Promise<ID[]> {
  const tasks = await createTasks(days.map(({ day, problems }) => dayTaskData(world, day, problems, categoryId)))
  return tasks.map((t) => t.id)
}

/** Brings an existing day task's title, date and notes in line with its day. */
export async function updateDayTask(
  world: Pick<World, 'name'>,
  day: WorldDay,
  problems: number,
): Promise<void> {
  if (!day.taskId) return
  const { title, description, priority, scheduledDate, dueDate } = dayTaskData(world, day, problems, '')
  await repo.tasks.update(day.taskId, { title, description, priority, scheduledDate, dueDate })
}

export async function removeDayTask(day: WorldDay): Promise<void> {
  if (day.taskId) await repo.tasks.remove(day.taskId)
}

/** The category a world's new days should use: whatever its existing day tasks use. */
export function worldCategory(world: World, tasks: Task[], categories: TaskCategory[]): ID {
  const ids = new Set(world.days.map((d) => d.taskId).filter(Boolean))
  return (
    tasks.find((t) => ids.has(t.id) && !t.deletedAt)?.categoryId ??
    defaultWorldCategory(categories) ??
    ''
  )
}

/* ------------------------------------------------------------------ sync */

export interface TaskChange {
  task: Task
  completion?: TaskCompletion
  status: TaskStatus
  to: 'done' | 'todo'
}

/**
 * What the day tasks need, given the problems now and what they were last time.
 *
 * Only a change in the problems moves a task: a day becoming fully solved
 * ticks it, and a solved day losing a tick reopens it. A task ticked or
 * unticked by hand while its problems stay put is left alone. On the first
 * look (`previous` has no entry) a fully solved day still ticks its task, so
 * problems ticked elsewhere catch up.
 */
export function dayTaskChanges(
  worlds: World[],
  entries: TrackerEntry[],
  tasks: Task[],
  completions: TaskCompletion[],
  previous: Map<string, boolean>,
): { changes: TaskChange[]; next: Map<string, boolean> } {
  const next = new Map(previous)
  const changes: TaskChange[] = []
  const taskById = new Map(tasks.filter((t) => !t.deletedAt).map((t) => [t.id, t]))

  for (const world of worlds) {
    if (world.deletedAt || world.archived) continue
    const byDate = problemsByDate(world, entries)
    for (const day of world.days) {
      const task = day.taskId ? taskById.get(day.taskId) : undefined
      if (!task) continue
      const problems = byDate.get(day.date) ?? []
      const solved = problems.length > 0 && problems.every((e) => solvedOf(world, e))
      const key = `${world.id}:${day.date}`
      const was = previous.get(key)
      next.set(key, solved)

      const completion = completions.find(
        (c) => !c.deletedAt && c.taskId === task.id && c.date === day.date,
      )
      const status = completion?.status ?? task.status
      if (solved && was !== true && status !== 'done') {
        changes.push({ task, completion, status, to: 'done' })
      } else if (!solved && was === true && status === 'done') {
        changes.push({ task, completion, status, to: 'todo' })
      }
    }
  }
  return { changes, next }
}

export async function applyTaskChange(change: TaskChange, date: string): Promise<void> {
  await setTaskStatusOn(
    { task: change.task, status: change.status, completion: change.completion },
    date,
    change.to,
  )
}
