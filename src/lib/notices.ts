import type { Category, NoticeKind } from './types'

export { NOTICE_KIND_LABELS } from './types'

/**
 * Each stream gets its own colour so the board can be read by shape alone,
 * without stopping to parse labels. "Other" takes the quietest hue — it is a
 * catch-all, so it should not compete with the two real programmes.
 */
export const CATEGORY_TONE: Record<Category, string> = {
  BITS: 'bg-pink-soft text-pink-soft-fg',
  SST: 'bg-info-soft text-info-soft-fg',
  Other: 'bg-success-soft text-success-soft-fg',
}

export const CATEGORY_SOLID: Record<Category, { bg: string; fg: string }> = {
  BITS: { bg: 'var(--pink)', fg: 'var(--pink-fg)' },
  SST: { bg: 'var(--info)', fg: 'var(--info-fg)' },
  Other: { bg: 'var(--success)', fg: 'var(--success-fg)' },
}

export const NOTICE_KIND_TONE: Record<NoticeKind, string> = {
  test: 'bg-warn-soft text-warn-soft-fg',
  assignment: 'bg-primary-soft text-primary-soft-fg',
  form: 'bg-success-soft text-success-soft-fg',
  exam: 'bg-danger-soft text-danger-soft-fg',
  other: 'bg-surface-2 text-muted',
}
