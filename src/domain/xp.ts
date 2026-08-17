import type { Priority, XpEvent, XpReason } from '@/lib/types'

/**
 * XP is an append-only ledger — totals are always recomputed from events, so
 * they stay auditable and can never drift out of sync with what happened.
 */

export const XP_FOR_PRIORITY: Record<Priority, number> = {
  low: 5,
  medium: 10,
  high: 15,
  urgent: 25,
}

/** One XP per five minutes of logged focus. */
export const XP_PER_FOCUS_MINUTE = 1 / 5
export const XP_REVISION_REVIEW = 5
export const XP_TRACKER_ENTRY = 2
export const XP_STREAK_BONUS = 10

export function xpForFocusSeconds(seconds: number): number {
  return Math.floor((seconds / 60) * XP_PER_FOCUS_MINUTE)
}

export function xpForReason(reason: XpReason, priority?: Priority): number {
  switch (reason) {
    case 'task-completed':
      return XP_FOR_PRIORITY[priority ?? 'medium']
    case 'revision-review':
      return XP_REVISION_REVIEW
    case 'tracker-entry':
      return XP_TRACKER_ENTRY
    case 'streak-bonus':
      return XP_STREAK_BONUS
    default:
      return 0
  }
}

/** Total XP required to *reach* a level. Level 1 starts at zero. */
export function xpThreshold(level: number): number {
  if (level <= 1) return 0
  return Math.round(100 * Math.pow(level - 1, 1.5))
}

export interface LevelInfo {
  level: number
  xp: number
  /** XP at the start of the current level. */
  floor: number
  /** XP needed for the next level. */
  ceiling: number
  /** 0–1 progress through the current level. */
  progress: number
  toNext: number
}

export function levelFromXp(xp: number): LevelInfo {
  const total = Math.max(0, Math.floor(xp))
  let level = 1
  // Levels grow super-linearly; a bounded loop is plenty and avoids float drift.
  while (level < 999 && xpThreshold(level + 1) <= total) level++

  const floor = xpThreshold(level)
  const ceiling = xpThreshold(level + 1)
  const span = Math.max(1, ceiling - floor)
  return {
    level,
    xp: total,
    floor,
    ceiling,
    progress: Math.min(1, (total - floor) / span),
    toNext: Math.max(0, ceiling - total),
  }
}

export function totalXp(events: XpEvent[]): number {
  return events.reduce((sum, e) => sum + e.amount, 0)
}
