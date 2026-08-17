import { repo } from '@/lib/repo'
import { awardXp } from '@/lib/awards'
import { XP_REVISION_REVIEW } from './xp'
import { applyReview, intervalForStage, nextStage } from './revision'
import { addDaysISO } from '@/lib/date'
import type { ISODate, RevisionItem, ReviewResult } from '@/lib/types'

/**
 * Records a review and reschedules the item.
 *
 * History is appended rather than replaced — the record of how often something
 * was forgotten is the most useful thing this table holds, and an item that
 * keeps returning to stage zero is telling you to go relearn it properly.
 */
export async function reviewItem(
  item: RevisionItem,
  result: ReviewResult,
  intervals: number[],
  onDate: ISODate,
): Promise<void> {
  const outcome = applyReview(item, result, intervals, onDate)

  await repo.revisionItems.update(item.id, {
    stage: outcome.stage,
    nextDueDate: outcome.nextDueDate,
    history: [...item.history, { date: onDate, result }],
  })

  // Only a real recall earns XP. Rewarding "again" would pay for the click
  // rather than the remembering.
  if (result !== 'again') {
    await awardXp('revision-review', XP_REVISION_REVIEW, item.id)
  }
}

/** What each button will do, so the choice can be made with its cost visible. */
export function previewIntervals(
  item: Pick<RevisionItem, 'stage'>,
  intervals: number[],
): Record<ReviewResult, number> {
  const days = (result: ReviewResult) =>
    intervalForStage(nextStage(item.stage, result, intervals.length), intervals)
  return { again: days('again'), ok: days('ok'), easy: days('easy') }
}

export async function addRevisionItem(
  title: string,
  intervals: number[],
  onDate: ISODate,
  extra?: { sourceUrl?: string; trackerEntryId?: string; noteId?: string; resourceId?: string },
): Promise<RevisionItem | null> {
  const trimmed = title.trim()
  if (!trimmed) return null
  return repo.revisionItems.create({
    title: trimmed,
    sourceUrl: extra?.sourceUrl,
    trackerEntryId: extra?.trackerEntryId ?? null,
    noteId: extra?.noteId ?? null,
    resourceId: extra?.resourceId ?? null,
    stage: 0,
    // A brand new item comes back on the first rung, not immediately.
    nextDueDate: addDaysISO(onDate, intervals[0] ?? 1),
    history: [],
  })
}

/** How much of the ladder an item has climbed, 0–1. */
export function ladderProgress(item: RevisionItem, intervals: number[]): number {
  const top = Math.max(1, intervals.length - 1)
  return Math.min(1, item.stage / top)
}

export interface ReviewStats {
  reviews: number
  lapses: number
  /** Share of reviews that were not "again". */
  recallRate: number
}

export function statsFor(items: RevisionItem[]): ReviewStats {
  let reviews = 0
  let lapses = 0
  for (const item of items) {
    for (const h of item.history) {
      reviews++
      if (h.result === 'again') lapses++
    }
  }
  return {
    reviews,
    lapses,
    recallRate: reviews === 0 ? 0 : Math.round(((reviews - lapses) / reviews) * 100),
  }
}
