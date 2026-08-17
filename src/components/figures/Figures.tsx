'use client'

/**
 * Inline SVG figures.
 *
 * Drawn from the palette tokens rather than shipped as images, so they re-tint
 * with the theme, cost no network request, and stay crisp at any size. Simple
 * geometry on purpose — these punctuate the page, they don't star in it.
 */

type FigureProps = { size?: number; className?: string }

/** Books and a lamp — sits at the foot of the sidebar. */
export function StudyDeskFigure({ size = 132, className = '' }: FigureProps) {
  return (
    <svg
      width={size}
      height={size * 0.82}
      viewBox="0 0 160 132"
      fill="none"
      aria-hidden
      className={className}
    >
      <ellipse cx="80" cy="118" rx="62" ry="9" fill="var(--surface-2)" />

      {/* stacked books */}
      <rect x="24" y="92" width="76" height="14" rx="4" fill="var(--pink)" />
      <rect x="30" y="78" width="66" height="14" rx="4" fill="var(--primary)" />
      <rect x="36" y="64" width="58" height="14" rx="4" fill="var(--warn)" />
      <rect x="41" y="68" width="4" height="6" rx="2" fill="var(--warn-fg)" opacity=".45" />
      <rect x="35" y="82" width="4" height="6" rx="2" fill="var(--primary-fg)" opacity=".4" />
      <rect x="29" y="96" width="4" height="6" rx="2" fill="var(--pink-fg)" opacity=".4" />

      {/* plant */}
      <path
        d="M124 106c0-14 6-24 14-28-4 12-4 20-4 28"
        stroke="var(--success)"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path
        d="M124 106c-6-10-14-14-22-14 6 8 10 12 14 18"
        stroke="var(--success)"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path d="M112 106h26l-4 14h-18z" fill="var(--info)" />

      {/* mug */}
      <rect x="60" y="40" width="24" height="20" rx="6" fill="var(--info)" />
      <path d="M84 46h6a5 5 0 0 1 0 10h-6" stroke="var(--info)" strokeWidth="4" fill="none" />
      <path
        d="M68 32c0-4 4-4 4-8M76 32c0-4 4-4 4-8"
        stroke="var(--muted)"
        strokeWidth="3"
        strokeLinecap="round"
        opacity=".5"
      />
    </svg>
  )
}

/** A target with a planted flag — the empty state for goals. */
export function GoalFigure({ size = 112, className = '' }: FigureProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-hidden className={className}>
      <circle cx="54" cy="66" r="40" fill="var(--warn)" opacity=".35" />
      <circle cx="54" cy="66" r="27" fill="var(--pink)" opacity=".55" />
      <circle cx="54" cy="66" r="14" fill="var(--primary)" />
      <circle cx="54" cy="66" r="5" fill="var(--surface)" />
      <path
        d="M54 66 96 24"
        stroke="var(--success-soft-fg)"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path d="M96 24l-2 16 18-8z" fill="var(--success)" />
    </svg>
  )
}

/** A checklist — the empty state for tasks. */
export function TasksFigure({ size = 112, className = '' }: FigureProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-hidden className={className}>
      <rect x="24" y="16" width="72" height="90" rx="12" fill="var(--surface-2)" />
      <rect x="46" y="8" width="28" height="16" rx="8" fill="var(--primary)" />
      {[
        { y: 42, tone: 'var(--success)', done: true },
        { y: 62, tone: 'var(--pink)', done: false },
        { y: 82, tone: 'var(--warn)', done: false },
      ].map((r) => (
        <g key={r.y}>
          <rect x="36" y={r.y - 7} width="14" height="14" rx="4" fill={r.tone} />
          {r.done && (
            <path
              d="M39.5 0.2 42.4 3 47 -2"
              transform={`translate(0 ${r.y})`}
              stroke="var(--success-fg)"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          )}
          <rect x="56" y={r.y - 4} width="30" height="8" rx="4" fill="var(--border)" />
        </g>
      ))}
    </svg>
  )
}

/** Confetti burst — shown when the day is cleared. */
export function CelebrateFigure({ size = 96, className = '' }: FigureProps) {
  const bits = [
    { x: 12, y: 20, r: -20, c: 'var(--pink)' },
    { x: 40, y: 8, r: 15, c: 'var(--warn)' },
    { x: 70, y: 18, r: -8, c: 'var(--primary)' },
    { x: 86, y: 44, r: 28, c: 'var(--success)' },
    { x: 20, y: 52, r: 40, c: 'var(--info)' },
    { x: 58, y: 62, r: -30, c: 'var(--pink)' },
  ]
  return (
    <svg width={size} height={size} viewBox="0 0 108 96" fill="none" aria-hidden className={className}>
      {bits.map((b, i) => (
        <rect
          key={i}
          x={b.x}
          y={b.y}
          width="10"
          height="6"
          rx="3"
          fill={b.c}
          transform={`rotate(${b.r} ${b.x + 5} ${b.y + 3})`}
        />
      ))}
      <path d="M40 84h28l-4-20H44z" fill="var(--warn)" />
      <ellipse cx="54" cy="64" rx="14" ry="5" fill="var(--warn-fg)" opacity=".2" />
    </svg>
  )
}

/** Fanned revision cards — the header of the revision panel. */
export function RevisionFigure({ size = 96, className = '' }: FigureProps) {
  return (
    <svg
      width={size}
      height={size * 0.6}
      viewBox="0 0 120 72"
      fill="none"
      aria-hidden
      className={className}
    >
      <rect
        x="14"
        y="20"
        width="46"
        height="40"
        rx="8"
        fill="var(--pink)"
        transform="rotate(-14 37 40)"
        opacity=".75"
      />
      <rect
        x="58"
        y="20"
        width="46"
        height="40"
        rx="8"
        fill="var(--warn)"
        transform="rotate(12 81 40)"
        opacity=".8"
      />
      <rect x="37" y="16" width="46" height="42" rx="8" fill="var(--info)" />
      <rect x="45" y="27" width="30" height="4" rx="2" fill="var(--info-fg)" opacity=".45" />
      <rect x="45" y="36" width="22" height="4" rx="2" fill="var(--info-fg)" opacity=".3" />
      <rect x="45" y="45" width="26" height="4" rx="2" fill="var(--info-fg)" opacity=".3" />
    </svg>
  )
}

/**
 * The spaced-repetition ladder.
 *
 * Decorative but not arbitrary — it shows the actual interval schedule an item
 * climbs, so the footer explains the feature instead of just filling space.
 */
export function IntervalLadder({
  intervals,
  className = '',
}: {
  intervals: number[]
  className?: string
}) {
  const tones = ['var(--success)', 'var(--info)', 'var(--warn)', 'var(--pink)']
  return (
    <div className={`flex items-center gap-1.5 ${className}`}>
      {intervals.map((d, i) => (
        <span key={d} className="flex flex-1 items-center gap-1.5">
          <span
            className="flex h-[22px] flex-1 items-center justify-center rounded-full text-[10px] font-semibold"
            style={{
              background: `color-mix(in srgb, ${tones[i % tones.length]} 34%, transparent)`,
              color: 'var(--text)',
            }}
          >
            {d}d
          </span>
          {i < intervals.length - 1 && (
            <span className="h-[2px] w-2 rounded-full bg-border" aria-hidden />
          )}
        </span>
      ))}
    </div>
  )
}

/** Calm shapes for the notice board's empty state. */
export function CalendarFigure({ size = 112, className = '' }: FigureProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-hidden className={className}>
      <rect x="18" y="26" width="84" height="76" rx="14" fill="var(--surface-2)" />
      <rect x="18" y="26" width="84" height="20" rx="10" fill="var(--primary)" />
      <rect x="36" y="16" width="8" height="18" rx="4" fill="var(--primary-soft-fg)" />
      <rect x="76" y="16" width="8" height="18" rx="4" fill="var(--primary-soft-fg)" />
      {[0, 1, 2].map((row) =>
        [0, 1, 2, 3].map((col) => {
          const key = `${row}-${col}`
          const accent =
            key === '1-2' ? 'var(--pink)' : key === '2-0' ? 'var(--success)' : 'var(--border)'
          return (
            <rect
              key={key}
              x={30 + col * 17}
              y={56 + row * 15}
              width="11"
              height="9"
              rx="3"
              fill={accent}
            />
          )
        }),
      )}
    </svg>
  )
}
