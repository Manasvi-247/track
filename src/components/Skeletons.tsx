'use client'

import { Skeleton } from 'antd'

/**
 * Loading placeholders, shaped like the screens they stand in for.
 *
 * Shown only while `useTablesLoaded` is false, so a screen never flashes its
 * empty state before the rows arrive. They are built from antd's Skeleton so
 * the shimmer and its colours come from the theme (see `AntdProvider`) and
 * follow light and dark mode with everything else, and they sit in the same
 * `.card` boxes as the real content so nothing jumps when it swaps in.
 */

/**
 * A bar of the given width — the building block for a line of text.
 *
 * Wrapped in a sized box because antd's element skeletons shrink-wrap their
 * content, so a percentage width on the bar itself resolves to nothing.
 */
export function SkeletonLine({
  width = '100%',
  height = 14,
  className = '',
}: {
  width?: number | string
  height?: number
  className?: string
}) {
  return (
    <div className={`shrink-0 leading-none ${className}`} style={{ width, maxWidth: '100%' }}>
      <Skeleton.Input active block style={{ height, minWidth: 0, minHeight: 0 }} />
    </div>
  )
}

/** A card with a short title bar and a few paragraph lines. */
export function CardSkeleton({
  rows = 3,
  className = '',
  avatar = false,
  height,
}: {
  rows?: number
  className?: string
  avatar?: boolean
  /** Fixes the card's height, for charts and other blocks without lines. */
  height?: number
}) {
  return (
    <div className={`card p-4 ${className}`} style={height ? { minHeight: height } : undefined} aria-hidden>
      <Skeleton active avatar={avatar} title={{ width: '40%' }} paragraph={{ rows }} />
    </div>
  )
}

/** A card holding rows like a task list: a check, a line of text, a chip. */
export function ListSkeleton({
  rows = 5,
  className = '',
  header = true,
}: {
  rows?: number
  className?: string
  header?: boolean
}) {
  return (
    <div className={`card p-4 ${className}`} aria-hidden>
      {header && <SkeletonLine width={140} height={16} className="mb-4" />}
      <div className="flex flex-col gap-3.5">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton.Avatar active size={18} shape="circle" />
            <SkeletonLine width={`${[62, 48, 70, 55, 40, 66][i % 6]}%`} />
            <span className="flex-1" />
            <Skeleton.Button active size="small" style={{ width: 56, minWidth: 0, height: 20 }} />
          </div>
        ))}
      </div>
    </div>
  )
}

/** A responsive grid of cards, for screens that are a wall of tiles. */
export function CardGridSkeleton({
  count = 3,
  rows = 3,
  className = 'grid gap-4 md:grid-cols-2 xl:grid-cols-3',
}: {
  count?: number
  rows?: number
  className?: string
}) {
  return (
    <div className={className} aria-busy aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <CardSkeleton key={i} rows={rows} />
      ))}
    </div>
  )
}

/** A table: a header band and a few rows of cells. */
export function TableSkeleton({
  rows = 6,
  cols = 4,
  className = '',
}: {
  rows?: number
  cols?: number
  className?: string
}) {
  const grid = { gridTemplateColumns: `2fr repeat(${cols - 1}, 1fr)` }
  return (
    <div className={`card overflow-hidden ${className}`} aria-hidden>
      <div className="grid gap-4 bg-surface-2 px-4 py-3" style={grid}>
        {Array.from({ length: cols }, (_, c) => (
          <SkeletonLine key={c} width="60%" height={12} />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="grid gap-4 border-t border-border px-4 py-3" style={grid}>
          {Array.from({ length: cols }, (_, c) => (
            <SkeletonLine key={c} width={c === 0 ? '80%' : '50%'} />
          ))}
        </div>
      ))}
    </div>
  )
}
