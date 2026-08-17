'use client'

import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { Button } from 'antd'
import { useScrollProgress } from '@/hooks/useReveal'
import { formatClock } from '@/lib/date'

/**
 * The scroll-driven showcase.
 *
 * A tall section holds a sticky stage; scrolling drives the stage from an
 * inset, rounded card out to full bleed. Because the growth is tied to scroll
 * position rather than a timer, the visual tracks the wheel exactly — which,
 * combined with the page's inertial scrolling, is what makes it feel weighted
 * under the cursor in both directions.
 */
export function PinnedShowcase() {
  const { ref, progress } = useScrollProgress<HTMLDivElement>()

  // Grow over the first 62% of the section, then hold at full bleed so the
  // finished state is legible before the next panel slides up.
  const t = Math.min(1, progress / 0.62)
  const eased = 1 - Math.pow(1 - t, 3)

  const scale = 0.66 + 0.34 * eased
  const radius = 30 - 30 * eased
  const inset = 24 * (1 - eased)

  return (
    <section ref={ref} className="relative h-[260vh]">
      <div className="sticky top-0 flex h-dvh items-center justify-center overflow-hidden px-5">
        <div
          className="relative h-full w-full max-w-[1400px] overflow-hidden"
          style={{
            transform: `scale(${scale})`,
            borderRadius: `${radius}px`,
            marginTop: `${inset}px`,
            marginBottom: `${inset}px`,
            background:
              'linear-gradient(135deg, var(--primary) 0%, var(--grad-p) 34%, var(--grad-b) 68%, var(--grad-g) 100%)',
            willChange: 'transform',
          }}
        >
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(70% 55% at 50% 0%, rgba(255,255,255,.32), transparent 72%)',
            }}
          />

          <StageContent reveal={eased} />
        </div>
      </div>
    </section>
  )
}

/** The app cards riding on the gradient stage; they fade up as it grows. */
function StageContent({ reveal }: { reveal: number }) {
  const shown = reveal > 0.42
  const style = (i: number): React.CSSProperties => ({
    opacity: shown ? 1 : 0,
    transform: shown ? 'none' : 'translateY(26px)',
    transition: `opacity .6s ease ${i * 0.08}s, transform .7s cubic-bezier(.16,1,.3,1) ${i * 0.08}s`,
  })

  return (
    <div className="relative flex h-full items-center justify-center p-5 md:p-10">
      <div className="grid w-full max-w-[940px] gap-4 md:grid-cols-2 md:items-start">
        <div className="grid gap-4">
          <div style={style(0)}>
            <LiveTimer />
          </div>
          <div style={style(2)} className="hidden md:block">
            <StreakStrip />
          </div>
        </div>
        <div className="grid gap-4 md:mt-10">
          <div style={style(1)}>
            <TodayList />
          </div>
          <div style={style(3)} className="hidden md:block">
            <GoalBars />
          </div>
        </div>
      </div>
    </div>
  )
}

const stageCard = 'rounded-[18px] bg-surface p-4 shadow-[0_24px_50px_-16px_rgba(0,0,0,.4)]'

function LiveTimer() {
  const [secs, setSecs] = useState(0)
  const [running, setRunning] = useState(false)
  const timer = useRef<number | null>(null)

  useEffect(() => {
    if (!running) return
    timer.current = window.setInterval(() => setSecs((s) => s + 1), 1000)
    return () => {
      if (timer.current) window.clearInterval(timer.current)
    }
  }, [running])

  return (
    <div className={stageCard}>
      <div className="card-label mb-2.5 flex items-center gap-2">
        <span
          className={`h-2 w-2 rounded-full bg-info ${running ? 'animate-softPulse' : 'opacity-40'}`}
        />
        Focus session
        <span className="flex-1" />
        <span className="chip bg-info-soft text-info-soft-fg">try it</span>
      </div>
      <div className="tnum text-[40px] font-light leading-none tracking-[-0.03em]">
        {formatClock(secs)}
      </div>
      <p className="mb-3.5 mt-1.5 text-[11.5px] text-muted">
        It really counts — this is the app's timer.
      </p>
      <Button
        type="primary"
        size="small"
        shape="round"
        onClick={() => setRunning((r) => !r)}
        icon={running ? <Pause size={11} fill="currentColor" /> : <Play size={11} fill="currentColor" />}
      >
        {running ? 'Pause' : secs > 0 ? 'Resume' : 'Start focus'}
      </Button>
    </div>
  )
}

const TASKS = [
  { title: 'Solve 2 LeetCode mediums', tag: 'DSA', tone: 'primary' },
  { title: 'Take U Forward · Step 8.3', tag: 'Reading', tone: 'info' },
  { title: 'Revise OS notes', tag: 'Exam prep', tone: 'success' },
] as const

function TodayList() {
  const [done, setDone] = useState([false, false, false])
  const [pops, setPops] = useState<Record<number, boolean>>({})
  const xp = done.filter(Boolean).length * 10
  const complete = xp >= 30

  const toggle = (i: number) =>
    setDone((prev) => {
      const next = [...prev]
      next[i] = !next[i]
      if (next[i]) {
        setPops((p) => ({ ...p, [i]: true }))
        window.setTimeout(() => setPops((p) => ({ ...p, [i]: false })), 900)
      }
      return next
    })

  return (
    <div className={stageCard}>
      <div className="card-label mb-1.5 flex items-center gap-2">
        Today
        <span className="flex-1" />
        <span
          className={`chip transition-colors ${
            complete ? 'bg-success text-success-fg' : 'bg-primary-soft text-primary-soft-fg'
          }`}
        >
          {complete ? '30 XP · day complete' : `${xp} XP`}
        </span>
      </div>

      {TASKS.map((t, i) => (
        <button
          key={t.title}
          onClick={() => toggle(i)}
          className="relative flex w-full items-center gap-2.5 border-b border-dashed border-border
                     py-2 text-left text-[12.5px] last:border-0 hover:opacity-90"
        >
          <span
            className={`flex h-[16px] w-[16px] shrink-0 items-center justify-center rounded-[5px]
                        border-[1.5px] transition-colors ${
                          done[i] ? 'animate-pop border-success bg-success' : 'border-border'
                        }`}
          >
            {done[i] && (
              <svg width="9" height="9" viewBox="0 0 10 10" aria-hidden>
                <path
                  d="M1 5.2 3.6 8 9 2"
                  fill="none"
                  stroke="var(--success-fg)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </span>
          <span className={`flex-1 truncate ${done[i] ? 'text-muted line-through' : ''}`}>
            {t.title}
          </span>
          <span
            className={`chip ${
              t.tone === 'primary'
                ? 'bg-primary-soft text-primary-soft-fg'
                : t.tone === 'info'
                  ? 'bg-info-soft text-info-soft-fg'
                  : 'bg-success-soft text-success-soft-fg'
            }`}
          >
            {t.tag}
          </span>
          {pops[i] && (
            <span className="animate-floatUp pointer-events-none absolute right-1 top-0 text-[10px] font-extrabold text-success-soft-fg">
              +10 XP
            </span>
          )}
        </button>
      ))}

      <div className="mt-3 h-[7px] overflow-hidden rounded-full bg-surface-2">
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-500"
          style={{ width: `${(xp / 30) * 100}%` }}
        />
      </div>
    </div>
  )
}

function StreakStrip() {
  const cells = Array.from({ length: 7 * 26 }, (_, i) => {
    const n = Math.sin(i * 12.9898) * 43758.5453
    const v = n - Math.floor(n)
    const quiet = Math.floor(i / 7) % 7 === 3
    const s = quiet ? v * 0.4 : v
    return s > 0.82 ? 4 : s > 0.62 ? 3 : s > 0.44 ? 2 : s > 0.26 ? 1 : 0
  })

  return (
    <div className={stageCard}>
      <div className="card-label mb-2.5 flex items-center gap-2">
        Streak
        <span className="flex-1" />
        <span className="chip bg-success-soft text-success-soft-fg">12 days · best 23</span>
      </div>
      <div
        className="grid grid-flow-col gap-[3px]"
        style={{ gridTemplateRows: 'repeat(7, 9px)', gridAutoColumns: '9px' }}
      >
        {cells.map((lvl, i) => (
          <span key={i} className="rounded-[2.5px]" style={{ background: `var(--heat-${lvl})` }} />
        ))}
      </div>
      <p className="mt-2.5 text-[11px] text-muted">
        Office days step over the streak instead of breaking it.
      </p>
    </div>
  )
}

function GoalBars() {
  const goals = [
    { label: '300 LeetCode by Dec 31', value: '184 / 300', pct: 61, tone: 'var(--primary)' },
    { label: 'Finish TUF course', value: '38%', pct: 38, tone: 'var(--info)' },
  ]
  return (
    <div className={stageCard}>
      <div className="card-label mb-3 flex items-center gap-2">
        Goals
        <span className="flex-1" />
        <span className="chip bg-success-soft text-success-soft-fg">on pace</span>
      </div>
      {goals.map((g) => (
        <div key={g.label} className="mb-3 last:mb-0">
          <div className="mb-1.5 flex justify-between text-[12px]">
            <b className="font-semibold">{g.label}</b>
            <span className="text-muted">{g.value}</span>
          </div>
          <div className="h-[7px] overflow-hidden rounded-full bg-surface-2">
            <div className="h-full rounded-full" style={{ width: `${g.pct}%`, background: g.tone }} />
          </div>
        </div>
      ))}
    </div>
  )
}
