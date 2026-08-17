'use client'

import { useEffect, useState } from 'react'
import { Play, Square, X, Zap } from 'lucide-react'
import { useTimer } from '@/store/timer'
import { repo } from '@/lib/repo'
import { now } from '@/lib/id'
import { awardXp } from '@/lib/awards'
import { xpForFocusSeconds } from '@/domain/xp'
import { formatClock } from '@/lib/date'
import { DISTRACTION_REASONS, type DistractionReason } from '@/lib/types'

const REASON_LABELS: Record<DistractionReason, string> = {
  phone: 'Phone',
  social: 'Social',
  people: 'People',
  snack: 'Snack',
  daydream: 'Daydream',
  other: 'Other',
}

/**
 * The always-available focus timer.
 *
 * Distractions are logged without stopping the clock — the whole point is to
 * notice the pull without giving in to it.
 */
export function TimerWidget() {
  const { session, elapsedSec, tick, start, stop } = useTimer()
  const [label, setLabel] = useState('')
  const [showStart, setShowStart] = useState(false)
  const [showDistract, setShowDistract] = useState(false)
  const [logged, setLogged] = useState<string | null>(null)

  useEffect(() => {
    if (!session) return
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [session, tick])

  async function handleStart() {
    await start({ label })
    setLabel('')
    setShowStart(false)
  }

  async function handleStop() {
    const finished = await stop()
    setShowDistract(false)
    if (finished) await awardXp('focus-time', xpForFocusSeconds(finished.durationSec), finished.id)
  }

  async function logDistraction(reason: DistractionReason) {
    await repo.distractions.create({ sessionId: session?.id ?? null, at: now(), reason })
    setShowDistract(false)
    setLogged(REASON_LABELS[reason])
    window.setTimeout(() => setLogged(null), 1600)
  }

  const wrapper =
    'fixed right-4 bottom-[76px] z-40 md:bottom-4 flex flex-col items-end gap-2'

  if (!session) {
    return (
      <div className={wrapper}>
        {showStart && (
          <div className="card w-[260px] animate-rise p-3">
            <label className="field-label" htmlFor="focus-label">
              What are you working on?
            </label>
            <input
              id="focus-label"
              className="input"
              placeholder="e.g. DSA · graphs"
              value={label}
              autoFocus
              onChange={(e) => setLabel(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleStart()}
            />
            <div className="mt-2.5 flex gap-2">
              <button className="btn-primary btn-sm flex-1" onClick={handleStart}>
                Start
              </button>
              <button className="btn-ghost btn-sm" onClick={() => setShowStart(false)}>
                Cancel
              </button>
            </div>
          </div>
        )}
        <button
          className="btn-primary shadow-lift"
          onClick={() => (showStart ? handleStart() : setShowStart(true))}
        >
          <Play size={14} fill="currentColor" />
          Start focus
        </button>
      </div>
    )
  }

  return (
    <div className={wrapper}>
      {showDistract && (
        <div className="card w-[228px] animate-rise p-3">
          <p className="card-label mb-2">What pulled you away?</p>
          <div className="flex flex-wrap gap-1.5">
            {DISTRACTION_REASONS.map((r) => (
              <button
                key={r}
                className="chip bg-surface-2 text-foreground hover:bg-warn hover:text-warn-fg transition-colors"
                onClick={() => logDistraction(r)}
              >
                {REASON_LABELS[r]}
              </button>
            ))}
          </div>
          <button
            className="mt-2 text-[11px] text-muted hover:text-foreground"
            onClick={() => setShowDistract(false)}
          >
            Never mind
          </button>
        </div>
      )}

      {logged && (
        <span className="chip animate-rise bg-warn text-warn-fg shadow-card">
          <Zap size={11} /> {logged} logged
        </span>
      )}

      <div className="card flex items-center gap-2.5 py-2 pl-3.5 pr-2 shadow-lift">
        <span className="h-2 w-2 shrink-0 animate-softPulse rounded-full bg-info" />
        <div className="min-w-0">
          <div className="tnum text-[15px] font-bold leading-none">{formatClock(elapsedSec)}</div>
          {session.label && (
            <div className="mt-0.5 max-w-[130px] truncate text-[10.5px] text-muted">
              {session.label}
            </div>
          )}
        </div>
        <button
          className="rounded-lg p-1.5 text-muted transition-colors hover:bg-warn-soft hover:text-warn-fg"
          onClick={() => setShowDistract((v) => !v)}
          aria-label="Log a distraction"
          title="Log a distraction"
        >
          <X size={14} />
        </button>
        <button className="btn-danger btn-sm" onClick={handleStop}>
          <Square size={11} fill="currentColor" />
          Stop
        </button>
      </div>
    </div>
  )
}
