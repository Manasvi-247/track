'use client'

import { useCallback, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { repo } from '@/lib/repo'
import { solvedOf } from '@/domain/worlds'
import { useToast } from '@/hooks/useToast'
import { useRevisionItems, useSettings } from '@/hooks/useData'
import { addRevisionItem } from '@/domain/revisionActions'
import { today } from '@/lib/date'
import type { DayLoad, TrackerEntry, World } from '@/lib/types'
import { LOAD_LABEL } from './NewWorldModal'

/**
 * One colour per day load, used for the pill, the roadmap's edge and the
 * legend, so "heavy" looks the same wherever it appears.
 */
export const LOAD_STYLE: Record<DayLoad, { chip: string; color: string }> = {
  light: { chip: 'bg-success-soft text-success-soft-fg', color: 'var(--success)' },
  heavy: { chip: 'bg-warn-soft text-warn-soft-fg', color: 'var(--warn)' },
  revision: { chip: 'bg-info-soft text-info-soft-fg', color: 'var(--info)' },
}

export function LoadPill({ load }: { load: DayLoad }) {
  return <span className={`chip ${LOAD_STYLE[load].chip}`}>{LOAD_LABEL[load]}</span>
}

/** A hairline progress bar; antd's Progress is too heavy for table cells. */
export function ThinBar({ ratio, color }: { ratio: number; color: string }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
      <div
        className="h-full rounded-full transition-[width]"
        style={{ width: `${Math.round(Math.min(1, Math.max(0, ratio)) * 100)}%`, background: color }}
      />
    </div>
  )
}

export function problemName(world: World, e: TrackerEntry): string {
  const v = e.values[world.problemColumnId]
  return typeof v === 'string' && v.trim() ? v : 'Untitled problem'
}

/**
 * Ticking a problem writes straight to its tracker row.
 *
 * A row being written is held in a busy set, so a double click cannot flip
 * it twice from the same stale value.
 *
 * Solving a problem also puts it on the revision ladder, since a problem
 * solved once and never seen again is mostly forgotten by the exam. Unticking
 * leaves the revision item alone: it may already have reviews on it.
 */
export function useSolvedToggle(world: World | undefined) {
  const toast = useToast()
  const pending = useRef(new Set<string>())
  const revisionItems = useRevisionItems()
  const settings = useSettings()
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set())

  const toggle = useCallback(
    async (entry: TrackerEntry) => {
      if (!world || pending.current.has(entry.id)) return
      pending.current.add(entry.id)
      setBusy(new Set(pending.current))
      try {
        const solving = !solvedOf(world, entry)
        await repo.trackerEntries.update(entry.id, {
          values: { ...entry.values, [world.solvedColumnId]: solving },
        })
        const tracked = revisionItems.some((r) => !r.deletedAt && r.trackerEntryId === entry.id)
        if (solving && !tracked) {
          const link = Object.values(entry.values).find(
            (v): v is string => typeof v === 'string' && /^https?:\/\//.test(v),
          )
          await addRevisionItem(problemName(world, entry), settings.revisionIntervals, today(), {
            trackerEntryId: entry.id,
            sourceUrl: link,
          })
        }
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Could not save that.')
      } finally {
        pending.current.delete(entry.id)
        setBusy(new Set(pending.current))
      }
    },
    [world, toast, revisionItems, settings.revisionIntervals],
  )

  return { toggle, busy }
}

/** A problem with its checkbox; the trailing slot holds per-view actions. */
export function ProblemRow({
  world,
  entry,
  busy,
  onToggle,
  trailing,
}: {
  world: World
  entry: TrackerEntry
  busy: boolean
  onToggle: (e: TrackerEntry) => void
  trailing?: React.ReactNode
}) {
  const solved = solvedOf(world, entry)
  return (
    <div className="group flex min-h-9 items-center gap-2.5 rounded-[9px] px-2 py-1 hover:bg-surface-2">
      <button
        type="button"
        role="checkbox"
        aria-checked={solved}
        aria-label={solved ? 'Mark as not solved' : 'Mark as solved'}
        disabled={busy}
        onClick={() => onToggle(entry)}
        className={`flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors disabled:opacity-50 ${
          solved ? 'border-transparent bg-success text-success-fg' : 'border-border bg-surface hover:border-primary'
        }`}
      >
        {solved && <Check size={12} strokeWidth={3} />}
      </button>
      <span
        className={`min-w-0 flex-1 truncate text-[13px] ${solved ? 'text-muted line-through' : ''}`}
        title={problemName(world, entry)}
      >
        {problemName(world, entry)}
      </span>
      {trailing}
    </div>
  )
}
