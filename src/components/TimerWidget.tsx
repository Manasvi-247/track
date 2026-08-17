'use client'

import { useEffect, useState } from 'react'
import { Button, Popconfirm } from 'antd'
import { Play, Square, Trash2, X, Zap } from 'lucide-react'
import { useTimer } from '@/store/timer'
import { repo } from '@/lib/repo'
import { now } from '@/lib/id'
import { useToast } from '@/hooks/useToast'
import { xpForFocusSeconds } from '@/domain/xp'
import { formatClock, formatMinutes } from '@/lib/date'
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
  const { session, elapsedSec, tick, start, stop, discard } = useTimer()
  const [label, setLabel] = useState('')
  const [showStart, setShowStart] = useState(false)
  const [showDistract, setShowDistract] = useState(false)
  const toast = useToast()

  useEffect(() => {
    if (!session) return
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [session, tick])

  async function handleStart() {
    const what = label.trim()
    await start({ label: what })
    toast.success(what ? `Focusing on ${what}` : 'Focus session started')
    setLabel('')
    setShowStart(false)
  }

  async function handleStop() {
    const finished = await stop()
    setShowDistract(false)
    if (!finished) return
    const xp = xpForFocusSeconds(finished.durationSec)
    toast.success(
      `Logged ${formatMinutes(finished.durationSec / 60)} of focus${xp > 0 ? ` · +${xp} XP` : ''}`,
    )
  }

  async function handleDiscard() {
    await discard()
    setShowDistract(false)
    toast.info('Session discarded — nothing was logged')
  }

  async function logDistraction(reason: DistractionReason) {
    await repo.distractions.create({ sessionId: session?.id ?? null, at: now(), reason })
    setShowDistract(false)
    toast.open({
      type: 'warning',
      content: `${REASON_LABELS[reason]} logged — back to it`,
      icon: <Zap size={14} />,
    })
  }

  const wrapper = 'fixed right-4 bottom-[76px] z-40 md:bottom-4 flex flex-col items-end gap-2'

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
              <Button
                type="primary"
                size="small"
                shape="round"
                className="flex-1"
                onClick={handleStart}
              >
                Start
              </Button>
              <Button size="small" shape="round" onClick={() => setShowStart(false)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
        <Button
          type="primary"
          shape="round"
          className="shadow-lift !font-semibold"
          icon={<Play size={13} fill="currentColor" />}
          onClick={() => (showStart ? handleStart() : setShowStart(true))}
        >
          Start focus
        </Button>
      </div>
    )
  }

  return (
    <div className={wrapper}>
      {showDistract && (
        <div className="card w-[232px] animate-rise p-3">
          <p className="card-label mb-2">What pulled you away?</p>
          <div className="flex flex-wrap gap-1.5">
            {DISTRACTION_REASONS.map((r) => (
              <button
                key={r}
                className="chip bg-surface-2 text-foreground transition-colors hover:bg-warn hover:text-warn-fg"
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

      <div className="card flex items-center gap-2 py-2 pl-3.5 pr-2 shadow-lift">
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
          className="rounded-lg p-1.5 text-muted transition-colors hover:bg-warn-soft hover:text-warn-soft-fg"
          onClick={() => setShowDistract((v) => !v)}
          aria-label="Log a distraction"
          title="Log a distraction"
        >
          <X size={14} />
        </button>

        {/*
          The escape hatch for a timer started by mistake. Stop always writes
          the session into the log and the streak, so discarding is the only
          way to undo a misfire — and it confirms first, since the time is
          gone for good.
        */}
        <Popconfirm
          title="Discard this session?"
          description="It won't be logged or counted."
          okText="Discard"
          okButtonProps={{ danger: true }}
          cancelText="Keep"
          onConfirm={handleDiscard}
        >
          <button
            className="rounded-lg p-1.5 text-muted transition-colors hover:bg-danger-soft hover:text-danger-soft-fg"
            aria-label="Discard this session without logging it"
            title="Discard without logging"
          >
            <Trash2 size={14} />
          </button>
        </Popconfirm>

        <Button
          danger
          type="primary"
          size="small"
          shape="round"
          icon={<Square size={10} fill="currentColor" />}
          onClick={handleStop}
        >
          Stop
        </Button>
      </div>
    </div>
  )
}
