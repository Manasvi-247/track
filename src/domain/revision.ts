import { addDaysISO, today } from '@/lib/date'
import type { ISODate, RevisionItem, ReviewResult } from '@/lib/types'

/**
 * Spaced repetition over a fixed interval ladder (default 1 / 3 / 7 / 21 days).
 *
 *   again → back to the start
 *   ok    → next rung
 *   easy  → skip a rung
 *
 * Past the top of the ladder, the last interval repeats.
 */
export function nextStage(stage: number, result: ReviewResult, ladderLength: number): number {
  const max = Math.max(0, ladderLength - 1)
  if (result === 'again') return 0
  const step = result === 'easy' ? 2 : 1
  return Math.min(max, stage + step)
}

export function intervalForStage(stage: number, intervals: number[]): number {
  if (intervals.length === 0) return 1
  return intervals[Math.min(stage, intervals.length - 1)]
}

export interface ReviewOutcome {
  stage: number
  nextDueDate: ISODate
}

export function applyReview(
  item: Pick<RevisionItem, 'stage'>,
  result: ReviewResult,
  intervals: number[],
  from: ISODate = today(),
): ReviewOutcome {
  const stage = nextStage(item.stage, result, intervals.length)
  return { stage, nextDueDate: addDaysISO(from, intervalForStage(stage, intervals)) }
}

/**
 * The queue for a given day: everything due or overdue, oldest first, capped
 * so a week away doesn't return to an un-clearable wall of cards.
 */
export function dueQueue(
  items: RevisionItem[],
  onDate: ISODate,
  dailyLimit: number,
): RevisionItem[] {
  return items
    .filter((i) => !i.deletedAt && i.nextDueDate <= onDate)
    .sort((a, b) => (a.nextDueDate < b.nextDueDate ? -1 : a.nextDueDate > b.nextDueDate ? 1 : 0))
    .slice(0, Math.max(1, dailyLimit))
}

export function dueCount(items: RevisionItem[], onDate: ISODate): number {
  return items.filter((i) => !i.deletedAt && i.nextDueDate <= onDate).length
}
