'use client'

import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { Button } from 'antd'
import { formatClock } from '@/lib/date'
import { Reveal } from './Reveal'

/**
 * The app, laid out as a bento grid: four working cards of different sizes.
 *
 * It scrolls like the rest of the page — no pinned section, nothing tied to
 * the wheel — and the cards fade up as the grid comes into view. Two of them
 * carry the brand gradient so the colour reads as an accent, not a backdrop.
 */
export function Showcase() {
  return (
    <section className="mx-auto max-w-[1120px] px-5 pb-10 pt-4 md:pb-16">
      <div className="grid gap-4 md:grid-cols-3">
        <Reveal className="md:col-span-2">
          <StreakStrip />
        </Reveal>
        <Reveal delay={0.08} className="md:row-span-2">
          <LiveTimer />
        </Reveal>
        <Reveal delay={0.16}>
          <TodayList />
        </Reveal>
        <Reveal delay={0.24}>
          <GoalBars />
        </Reveal>
      </div>
    </section>
  )
}

const card = 'h-full rounded-[22px] border border-border bg-surface p-5'

/*
 * The two accent cards. Fixed pastel stops with dark ink rather than theme
 * variables, so they read the same in light and dark and the text keeps its
 * contrast on the colour.
 */
const INK = '#14263a'
const gradientCard = (from: string, to: string): React.CSSProperties => ({
  background: `linear-gradient(140deg, ${from}, ${to})`,
  color: INK,
})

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
    <div
      className="flex h-full min-h-[260px] flex-col rounded-[22px] p-6"
      style={gradientCard('#a9d3f2', '#c9bff3')}
    >
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.1em]">
        <span
          className={`h-2 w-2 rounded-full ${running ? 'animate-softPulse' : 'opacity-40'}`}
          style={{ background: INK }}
        />
        Focus session
        <span className="flex-1" />
        <span className="chip bg-white/55" style={{ color: INK }}>
          try it
        </span>
      </div>
      <div className="flex flex-1 flex-col justify-center py-6">
        <div className="tnum text-[56px] font-light leading-none tracking-[-0.03em]">
          {formatClock(secs)}
        </div>
        <p className="mt-2 text-[12.5px] opacity-70">It really counts. This is the app's timer.</p>
      </div>
      <Button
        shape="round"
        onClick={() => setRunning((r) => !r)}
        icon={running ? <Pause size={12} fill="currentColor" /> : <Play size={12} fill="currentColor" />}
        className="!self-start !border-0 !font-semibold"
        style={{ background: INK, color: '#fff' }}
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
    <div className={card}>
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
  // A year of weeks; the card shows as many as fit, newest on the right.
  const cells = Array.from({ length: 7 * 52 }, (_, i) => {
    const n = Math.sin(i * 12.9898) * 43758.5453
    const v = n - Math.floor(n)
    const quiet = Math.floor(i / 7) % 7 === 3
    const s = quiet ? v * 0.4 : v
    return s > 0.82 ? 4 : s > 0.62 ? 3 : s > 0.44 ? 2 : s > 0.26 ? 1 : 0
  })

  return (
    <div className={card}>
      <div className="card-label mb-3 flex items-center gap-2">
        Streak
        <span className="flex-1" />
        <span className="chip bg-success-soft text-success-soft-fg">12 days · best 23</span>
      </div>
      <div className="flex justify-end overflow-hidden">
        <div
          className="grid shrink-0 grid-flow-col gap-[3px]"
          style={{ gridTemplateRows: 'repeat(7, 10px)', gridAutoColumns: '10px' }}
        >
          {cells.map((lvl, i) => (
            <span key={i} className="rounded-[2.5px]" style={{ background: `var(--heat-${lvl})` }} />
          ))}
        </div>
      </div>
      <p className="mt-2.5 text-[11px] text-muted">
        Office days step over the streak instead of breaking it.
      </p>
    </div>
  )
}

function GoalBars() {
  const goals = [
    { label: '300 LeetCode by Dec 31', value: '184 / 300', pct: 61 },
    { label: 'Finish TUF course', value: '38%', pct: 38 },
  ]
  return (
    <div className="h-full rounded-[22px] p-5" style={gradientCard('#f6c3d8', '#f8dc93')}>
      <div className="mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.1em]">
        Goals
        <span className="flex-1" />
        <span className="chip bg-white/55" style={{ color: INK }}>
          on pace
        </span>
      </div>
      {goals.map((g) => (
        <div key={g.label} className="mb-3 last:mb-0">
          <div className="mb-1.5 flex justify-between text-[12.5px]">
            <b className="font-semibold">{g.label}</b>
            <span className="opacity-70">{g.value}</span>
          </div>
          <div className="h-[7px] overflow-hidden rounded-full bg-white/45">
            <div className="h-full rounded-full" style={{ width: `${g.pct}%`, background: INK }} />
          </div>
        </div>
      ))}
    </div>
  )
}
