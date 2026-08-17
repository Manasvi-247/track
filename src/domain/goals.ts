import { daysBetween, instantToISODate, today } from '@/lib/date'
import type {
  FocusSession,
  Goal,
  GoalStatus,
  ISODate,
  TaskCompletion,
  TrackerEntry,
} from '@/lib/types'

export interface GoalContext {
  completions: TaskCompletion[]
  sessions: FocusSession[]
  trackerEntries: TrackerEntry[]
  dayStartHour: number
}

const inRange = (d: ISODate, goal: Goal) => d >= goal.start && d <= goal.end

/** Current value of a goal's metric. Auto kinds are always derived, never stored. */
export function computeGoalValue(goal: Goal, ctx: GoalContext): number {
  switch (goal.metric.kind) {
    case 'manual':
      return goal.manualValue ?? 0

    case 'tasks-completed':
      return ctx.completions.filter(
        (c) => !c.deletedAt && c.status === 'done' && inRange(c.date, goal),
      ).length

    case 'focus-minutes':
      return Math.round(
        ctx.sessions
          .filter(
            (s) =>
              !s.deletedAt &&
              s.endedAt &&
              inRange(instantToISODate(s.startedAt, ctx.dayStartHour), goal),
          )
          .reduce((sum, s) => sum + s.durationSec, 0) / 60,
      )

    case 'tracker-entries':
      return ctx.trackerEntries.filter(
        (e) => !e.deletedAt && e.trackerId === goal.metric.trackerId && inRange(e.date, goal),
      ).length

    case 'tracker-column-sum': {
      const { trackerId, columnId } = goal.metric
      if (!trackerId || !columnId) return 0
      return ctx.trackerEntries
        .filter((e) => !e.deletedAt && e.trackerId === trackerId && inRange(e.date, goal))
        .reduce((sum, e) => {
          const v = e.values[columnId]
          if (typeof v === 'number') return sum + v
          // A ticked checkbox counts as one — "problems solved" is the common case.
          if (v === true) return sum + 1
          return sum
        }, 0)
    }

    default:
      return 0
  }
}

export type Pace = 'ahead' | 'on-track' | 'behind' | 'done' | 'not-started'

export interface GoalProgress {
  value: number
  target: number
  /** 0–1, clamped. */
  ratio: number
  /** 0–1 of the goal's time window that has elapsed. */
  timeElapsed: number
  pace: Pace
  daysLeft: number
}

export function computeGoalProgress(
  goal: Goal,
  ctx: GoalContext,
  onDate: ISODate = today(ctx.dayStartHour),
): GoalProgress {
  const value = computeGoalValue(goal, ctx)
  const target = Math.max(1, goal.metric.target)
  const ratio = Math.min(1, value / target)

  const totalDays = Math.max(1, daysBetween(goal.start, goal.end) + 1)
  const elapsedDays = Math.min(totalDays, Math.max(0, daysBetween(goal.start, onDate) + 1))
  const timeElapsed = elapsedDays / totalDays
  const daysLeft = Math.max(0, daysBetween(onDate, goal.end))

  let pace: Pace
  if (ratio >= 1) pace = 'done'
  else if (onDate < goal.start) pace = 'not-started'
  else if (ratio >= timeElapsed + 0.05) pace = 'ahead'
  else if (ratio >= timeElapsed - 0.05) pace = 'on-track'
  else pace = 'behind'

  return { value, target, ratio, timeElapsed, pace, daysLeft }
}

/**
 * What the goal's status ought to be, given where it stands.
 *
 * Returned as a suggestion rather than applied automatically: a goal marked
 * missed by a background rule the moment its window closes feels like being
 * told off by the software. The page offers it; the user decides.
 */
export function suggestedStatus(
  goal: Goal,
  progress: GoalProgress,
  onDate: ISODate,
): GoalStatus | null {
  if (goal.status !== 'active') return null
  if (progress.ratio >= 1) return 'achieved'
  if (onDate > goal.end) return 'missed'
  return null
}

/** Target pace per remaining day, or null once the target is met. */
export function requiredPerDay(progress: GoalProgress): number | null {
  if (progress.ratio >= 1) return null
  const remaining = progress.target - progress.value
  // The final day still counts, so never divide by zero.
  return Math.ceil(remaining / Math.max(1, progress.daysLeft + 1))
}

export const PACE_LABEL: Record<Pace, string> = {
  ahead: 'ahead of pace',
  'on-track': 'on pace',
  behind: 'behind pace',
  done: 'achieved',
  'not-started': 'not started',
}
