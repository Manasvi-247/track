import { occursOn } from './recurrence'
import { repo } from '@/lib/repo'
import { now } from '@/lib/id'
import { awardXp, revokeXp } from '@/lib/awards'
import { XP_FOR_PRIORITY } from './xp'
import type {
  DayMark,
  DayMarkKind,
  ISODate,
  Task,
  TaskCompletion,
  TaskStatus,
} from '@/lib/types'

/** A task as it appears on one particular day, with that day's status. */
export interface DayTask {
  task: Task
  status: TaskStatus
  completion?: TaskCompletion
}

/**
 * Which tasks land on a given date, and what their status is *that day*.
 *
 * Completion lives per-occurrence rather than on the task, so ticking off
 * Tuesday's run of a recurring task leaves Wednesday's untouched.
 */
export function tasksForDate(
  tasks: Task[],
  completions: TaskCompletion[],
  date: ISODate,
): DayTask[] {
  const byTask = new Map<string, TaskCompletion>()
  for (const c of completions) {
    if (!c.deletedAt && c.date === date) byTask.set(c.taskId, c)
  }

  return tasks
    .filter((t) => !t.deletedAt && occursOn(t, date))
    .map((task) => {
      const completion = byTask.get(task.id)
      return {
        task,
        // A recurring task has no meaningful standalone status — only the
        // occurrence does.
        status: completion?.status ?? (task.recurrence ? 'todo' : task.status),
        completion,
      }
    })
    .sort(byPriorityThenTime)
}

const PRIORITY_ORDER = { urgent: 0, high: 1, medium: 2, low: 3 } as const

function byPriorityThenTime(a: DayTask, b: DayTask): number {
  // Finished work sinks to the bottom; it's no longer actionable.
  const doneA = a.status === 'done' || a.status === 'skipped'
  const doneB = b.status === 'done' || b.status === 'skipped'
  if (doneA !== doneB) return doneA ? 1 : -1

  const ta = a.task.scheduledTime
  const tb = b.task.scheduledTime
  if (ta && tb && ta !== tb) return ta < tb ? -1 : 1
  if (ta && !tb) return -1
  if (!ta && tb) return 1

  return PRIORITY_ORDER[a.task.priority] - PRIORITY_ORDER[b.task.priority]
}

/**
 * Set a task's status for one day.
 *
 * Completion rows are the single source of truth for "what happened on date
 * X" — streaks, goals and XP all read them. One-off tasks additionally mirror
 * their status onto the task itself so the task list reads correctly without
 * a date in hand.
 */
export async function setTaskStatusOn(
  entry: DayTask,
  date: ISODate,
  status: TaskStatus,
): Promise<void> {
  const { task, completion } = entry
  const completedAt = status === 'done' ? now() : null
  // XP follows the *transition*, not the write. Re-asserting a status the
  // occurrence already has (a status dropdown re-selecting its current value,
  // a bulk "mark all done" over a list that already contains finished rows)
  // must not stack a second award onto the same completion.
  const wasDone = entry.status === 'done'

  let completionId: string
  if (completion) {
    await repo.taskCompletions.update(completion.id, { status, completedAt })
    completionId = completion.id
  } else {
    const created = await repo.taskCompletions.create({
      taskId: task.id,
      date,
      status,
      completedAt,
    })
    completionId = created.id
  }

  if (!task.recurrence) {
    await repo.tasks.update(task.id, { status, completedAt })
  }

  // XP is keyed to the occurrence, so un-ticking gives it back.
  if (status === 'done' && !wasDone) {
    await awardXp('task-completed', XP_FOR_PRIORITY[task.priority], completionId)
  } else if (status !== 'done' && wasDone) {
    await revokeXp('task-completed', completionId)
  }
}

export async function toggleTaskDone(entry: DayTask, date: ISODate): Promise<void> {
  await setTaskStatusOn(entry, date, entry.status === 'done' ? 'todo' : 'done')
}

/* ------------------------------------------------------------- day marks */

export function findDayMark(marks: DayMark[], date: ISODate): DayMark | undefined {
  return marks.find((m) => !m.deletedAt && m.date === date)
}

/**
 * Flag or unflag a day as excused.
 *
 * Calling with the kind already set clears it, so one control toggles.
 *
 * `date` is uniquely indexed, and a soft-deleted row still owns its key — so
 * re-marking a day that was previously un-marked has to revive that row
 * rather than insert a second one, which would throw a ConstraintError.
 */
export async function toggleDayMark(
  marks: DayMark[],
  date: ISODate,
  kind: DayMarkKind,
  note?: string,
): Promise<void> {
  const live = findDayMark(marks, date)

  if (live) {
    if (live.kind === kind) await repo.dayMarks.remove(live.id)
    else await repo.dayMarks.update(live.id, { kind, note })
    return
  }

  const buried = (await repo.dayMarks.allIncludingDeleted()).find((m) => m.date === date)
  if (buried) {
    await repo.dayMarks.update(buried.id, { kind, note, deletedAt: null })
    return
  }

  await repo.dayMarks.create({ date, kind, note })
}
