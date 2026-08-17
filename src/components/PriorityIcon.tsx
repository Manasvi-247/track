'use client'

import type { Priority } from '@/lib/types'

/**
 * Priority as a signal-strength glyph, in the manner of Linear.
 *
 * Three ascending bars fill from the left as priority rises, so the level is
 * readable from the silhouette alone — no colour vision and no label needed.
 * Urgent breaks the pattern deliberately: it is not "more bars", it is a
 * different kind of thing, so it gets a solid block and a mark.
 */
const FILLED: Record<Priority, number> = { low: 1, medium: 2, high: 3, urgent: 3 }

const TONE: Record<Priority, string> = {
  low: 'var(--muted)',
  medium: 'var(--info-soft-fg)',
  high: 'var(--warn-soft-fg)',
  urgent: 'var(--danger)',
}

export const PRIORITY_LABEL: Record<Priority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
}

export function PriorityIcon({ priority, size = 14 }: { priority: Priority; size?: number }) {
  const tone = TONE[priority]

  if (priority === 'urgent') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden className="shrink-0">
        <rect x="1" y="1" width="14" height="14" rx="4" fill={tone} />
        <rect x="7" y="4" width="2" height="5.5" rx="1" fill="var(--danger-fg)" />
        <rect x="7" y="11" width="2" height="2" rx="1" fill="var(--danger-fg)" />
      </svg>
    )
  }

  const bars = [
    { x: 1, h: 5 },
    { x: 6, h: 9 },
    { x: 11, h: 13 },
  ]

  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden className="shrink-0">
      {bars.map((b, i) => {
        const on = i < FILLED[priority]
        return (
          <rect
            key={b.x}
            x={b.x}
            y={14 - b.h}
            width="3.5"
            height={b.h}
            rx="1.25"
            fill={on ? tone : 'var(--border)'}
          />
        )
      })}
    </svg>
  )
}
