'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { Button, Progress, Skeleton } from 'antd'
import { SkeletonLine } from '@/components/Skeletons'
import { AlertTriangle, ArrowRight } from 'lucide-react'
import { TONE_VAR } from '@/domain/categories'
import { summarise, type WorldSummary } from '@/domain/worlds'
import { LOAD_LABEL } from '@/components/worlds/NewWorldModal'
import { daysBetween } from '@/lib/date'
import type { AccentTone, ISODate, TrackerEntry, World } from '@/lib/types'

/** `.card[data-tone]` only knows five washes, so each accent borrows the nearest. */
export const CARD_TONE: Record<AccentTone, string> = {
  primary: 'lav',
  info: 'blue',
  success: 'green',
  warn: 'yellow',
  pink: 'pink',
  danger: 'pink',
  neutral: 'blue',
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** Where today sits in the world's calendar, in words: "Day 4 of 52", "Starts in 3 days", "Ended". */
export function dayLabel(world: World, date: ISODate): string {
  if (date < world.start) {
    const n = daysBetween(date, world.start)
    return n === 1 ? 'Starts tomorrow' : `Starts in ${n} days`
  }
  if (date > world.end) return 'Ended'
  return `Day ${daysBetween(world.start, date) + 1} of ${daysBetween(world.start, world.end) + 1}`
}

/**
 * The pace verdict as a plain sentence plus a chip colour.
 *
 * Only earlier days count against you — today's problems are still in reach —
 * so "behind" always comes with how many problems it would take to catch up.
 */
export function paceLine(s: WorldSummary): { text: string; className: string } {
  switch (s.pace) {
    case 'done':
      return { text: 'Every problem solved', className: 'bg-success text-success-fg' }
    case 'ahead':
      return { text: 'Ahead of plan', className: 'bg-success-soft text-success-soft-fg' }
    case 'on-track':
      return { text: 'On track', className: 'bg-success-soft text-success-soft-fg' }
    case 'behind':
      return {
        text: `Behind — ${plural(s.backlog, 'problem')} from earlier days`,
        className: 'bg-warn-soft text-warn-soft-fg',
      }
    case 'not-started':
      return { text: 'Not started yet', className: 'bg-surface-2 text-muted' }
    case 'ended':
      return { text: `Ended with ${s.solved} of ${s.total} solved`, className: 'bg-surface-2 text-muted' }
  }
}

/** Worlds worth a dashboard slot: running today, or starting within a week. */
function isCurrent(world: World, date: ISODate): boolean {
  if (world.archived || date > world.end) return false
  return date >= world.start || daysBetween(date, world.start) <= 7
}

/**
 * "Today in <world>" cards for the dashboard.
 *
 * One compact card per running world: the topic, how heavy the day is, how
 * much of it is done, and whether earlier days left anything behind. Renders
 * nothing when no world is running, so the dashboard is unchanged for anyone
 * who has never made one.
 *
 * While `loading`, holds a single placeholder card instead — most people who
 * have a world have one running, so the dashboard keeps its shape rather than
 * pushing everything down when the rows arrive.
 */
export function WorldCards({
  worlds,
  entries,
  date,
  loading = false,
}: {
  worlds: World[]
  entries: TrackerEntry[]
  date: ISODate
  loading?: boolean
}) {
  const current = useMemo(
    () =>
      worlds
        .filter((w) => isCurrent(w, date))
        .sort((a, b) => a.start.localeCompare(b.start))
        .map((w) => ({ world: w, summary: summarise(w, entries, date) })),
    [worlds, entries, date],
  )

  if (loading) {
    return (
      <div className="mb-4 grid gap-4 md:grid-cols-2">
        <WorldCardSkeleton />
      </div>
    )
  }

  if (current.length === 0) return null

  return (
    <div className="mb-4 grid gap-4 md:grid-cols-2">
      {current.map(({ world, summary }) => (
        <WorldCard key={world.id} world={world} summary={summary} date={date} />
      ))}
    </div>
  )
}

function WorldCard({ world, summary, date }: { world: World; summary: WorldSummary; date: ISODate }) {
  const day = summary.current
  const isToday = day?.day.date === date
  const colour = TONE_VAR[world.tone]

  return (
    <div className="card p-4" data-tone={CARD_TONE[world.tone]}>
      <div className="card-label mb-2 flex items-center gap-2">
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: colour }} />
        <span className="truncate">Today in {world.name}</span>
        <span className="flex-1" />
        <span className="shrink-0 normal-case tracking-normal text-muted">{dayLabel(world, date)}</span>
      </div>

      {day ? (
        <>
          <p className="text-[11.5px] text-muted">{isToday ? "Today's topic" : 'Next up'}</p>
          <div className="flex flex-wrap items-baseline gap-2">
            <b className="text-[16px] font-semibold">{day.day.topic || 'Untitled day'}</b>
            <span className="chip bg-surface-2 text-muted">{LOAD_LABEL[day.day.load]}</span>
          </div>

          {day.total > 0 && (
            <div className="mt-2.5">
              <Progress
                percent={Math.round((day.solved / day.total) * 100)}
                showInfo={false}
                size="small"
                strokeColor={colour}
              />
              <p className="mt-0.5 text-[12px] text-muted">
                {day.solved} of {plural(day.total, 'problem')} done
              </p>
            </div>
          )}
        </>
      ) : (
        <p className="text-[13px] text-muted">No more days planned.</p>
      )}

      {summary.backlog > 0 && (
        <p className="mt-2 flex items-center gap-1.5 text-[12px] text-warn-soft-fg">
          <AlertTriangle size={13} />
          {plural(summary.backlog, 'problem')} left over from earlier days
        </p>
      )}

      <Link href={`/app/worlds/${world.id}`} className="mt-3 inline-block">
        <Button size="small" shape="round">
          Open <ArrowRight size={12} className="ml-0.5 inline" />
        </Button>
      </Link>
    </div>
  )
}

/** Stands in for a world card while the worlds and their tracker load. */
export function WorldCardSkeleton() {
  return (
    <div className="card p-4" aria-hidden>
      <div className="mb-3 flex items-center gap-2">
        <Skeleton.Avatar active size={8} shape="circle" />
        <SkeletonLine width={150} height={12} />
        <span className="flex-1" />
        <SkeletonLine width={70} height={12} />
      </div>
      <SkeletonLine width={80} height={11} />
      <SkeletonLine width="55%" height={18} className="mt-1.5" />
      <SkeletonLine width="100%" height={6} className="mt-3" />
      <Skeleton.Button active size="small" shape="round" className="mt-3" style={{ width: 64, minWidth: 0 }} />
    </div>
  )
}
