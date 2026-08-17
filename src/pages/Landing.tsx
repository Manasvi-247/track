import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Clock, Flame, Pause, Play, Table2 } from 'lucide-react'
import { Logo } from '@/components/AppShell'
import { ThemeToggle } from '@/components/ThemeToggle'
import { formatClock } from '@/lib/date'

/**
 * The front door.
 *
 * The hero demos the product rather than describing it: a timer that really
 * runs and tasks that really tick, so the feel of the app lands before anyone
 * clicks through. Nothing here touches the database.
 */
export function Landing() {
  return (
    <div className="relative min-h-dvh overflow-hidden bg-background">
      <AmbientBlobs />

      <div className="relative z-10 mx-auto max-w-[1100px] px-5">
        <nav className="flex items-center gap-5 py-5">
          <Logo />
          <div className="ml-2 hidden gap-5 text-[13px] text-muted sm:flex">
            <a href="#features" className="hover:text-foreground">
              Features
            </a>
            <a href="#privacy" className="hover:text-foreground">
              Privacy
            </a>
          </div>
          <div className="flex-1" />
          <ThemeToggle />
          <Link to="/app" className="btn-primary btn-sm">
            Open the app
          </Link>
        </nav>

        <section className="grid items-start gap-8 pb-6 pt-10 md:grid-cols-[1.05fr_.95fr] md:pt-14">
          <div>
            <span className="animate-rise inline-block rounded-full bg-primary-soft px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-primary">
              Local-first study tracker
            </span>

            <h1
              className="animate-rise mt-4 text-[38px] font-bold leading-[1.05] tracking-[-0.03em] md:text-[52px]"
              style={{ animationDelay: '.07s' }}
            >
              Plan it. Track it.{' '}
              <em
                className="animate-sheen not-italic"
                style={{
                  backgroundImage:
                    'linear-gradient(90deg, var(--primary) 0%, var(--grad-b) 35%, var(--grad-g) 65%, var(--primary) 100%)',
                  backgroundSize: '250% 100%',
                  WebkitBackgroundClip: 'text',
                  backgroundClip: 'text',
                  color: 'transparent',
                }}
              >
                Actually do it.
              </em>
            </h1>

            <p
              className="animate-rise mt-4 max-w-[46ch] text-[15px] text-muted"
              style={{ animationDelay: '.14s' }}
            >
              Tasks, a focus timer, LeetCode-style trackers, goals and a streak heatmap — in one
              calm place that works offline.
            </p>

            <div
              className="animate-rise mt-6 flex flex-wrap items-center gap-4"
              style={{ animationDelay: '.21s' }}
            >
              <Link to="/app" className="btn-primary shadow-lift">
                Open the app
                <ArrowRight size={15} />
              </Link>
              <span id="privacy" className="flex items-center gap-2 text-[12.5px] text-muted">
                <span className="h-2 w-2 rounded-full bg-success" />
                No signup — your data never leaves your device
              </span>
            </div>

            <div
              className="animate-rise mt-6 flex flex-wrap gap-2"
              style={{ animationDelay: '.28s' }}
            >
              <span className="chip bg-primary-soft text-primary">Daily · weekly · monthly</span>
              <span className="chip bg-info-soft text-info-soft-fg">Focus sessions</span>
              <span className="chip bg-success-soft text-success-soft-fg">Streaks &amp; XP</span>
            </div>
          </div>

          <div className="grid gap-3">
            <DemoTimer />
            <DemoTasks />
          </div>
        </section>

        <section id="features" className="grid gap-3.5 pb-16 pt-4 sm:grid-cols-3">
          <FeatureCard
            accent="info"
            icon={<Clock size={15} />}
            title="Focus timer"
            body="Start, stop, every session logged — with the distractions that interrupted it."
            delay=".48s"
          />
          <FeatureCard
            accent="primary"
            icon={<Table2 size={15} />}
            title="Trackers"
            body="Spreadsheet-style grids for LeetCode, Take U Forward and anything else, with charts."
            delay=".58s"
          />
          <FeatureCard
            accent="success"
            icon={<Flame size={15} />}
            title="Streaks & goals"
            body="A yearly heatmap and paced goals that tell you honestly whether you're on track."
            delay=".68s"
          />
        </section>

        <footer className="border-t border-border py-6 text-[12.5px] text-muted">
          Trackr — built for one person: you.
        </footer>
      </div>
    </div>
  )
}

/** Slow-drifting colour fields that keep the page from feeling flat. */
function AmbientBlobs() {
  const base = 'ambient-blob'
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden">
      <div
        className={`${base} animate-drift1`}
        style={{ width: 380, height: 380, top: -140, right: -90, background: 'var(--primary)' }}
      />
      <div
        className={`${base} animate-drift2`}
        style={{ width: 320, height: 320, top: 180, left: -110, background: 'var(--info)' }}
      />
      <div
        className={`${base} animate-drift3`}
        style={{ width: 300, height: 300, bottom: 40, left: '42%', background: 'var(--success)' }}
      />
    </div>
  )
}

function DemoTimer() {
  const [secs, setSecs] = useState(0)
  const [running, setRunning] = useState(false)
  const ref = useRef<number | null>(null)

  useEffect(() => {
    if (!running) return
    ref.current = window.setInterval(() => setSecs((s) => s + 1), 1000)
    return () => {
      if (ref.current) window.clearInterval(ref.current)
    }
  }, [running])

  return (
    <div
      className="card animate-rise p-4"
      style={{
        animationDelay: '.28s',
        backgroundImage: 'linear-gradient(150deg, var(--info-soft), var(--surface) 70%)',
      }}
    >
      <div className="card-label mb-2.5 flex items-center gap-2">
        <span
          className={`h-2 w-2 rounded-full bg-info ${running ? 'animate-softPulse' : 'opacity-40'}`}
        />
        Try the timer
        <span className="flex-1" />
        <span className="chip bg-info text-info-fg">live demo</span>
      </div>

      <div className="tnum text-[34px] font-bold leading-none tracking-[-0.02em]">
        {formatClock(secs)}
      </div>
      <p className="mb-3 mt-1 text-[11.5px] text-muted">
        It really counts — this is the app's timer.
      </p>

      <button className="btn-primary btn-sm" onClick={() => setRunning((r) => !r)}>
        {running ? <Pause size={12} fill="currentColor" /> : <Play size={12} fill="currentColor" />}
        {running ? 'Pause' : secs > 0 ? 'Resume' : 'Start focus'}
      </button>
    </div>
  )
}

const DEMO_TASKS = [
  { title: 'Solve 2 LeetCode mediums', tag: 'DSA', tone: 'primary' },
  { title: 'Take U Forward · Step 8.3', tag: 'Reading', tone: 'info' },
  { title: 'Revise OS notes', tag: 'Exam prep', tone: 'success' },
] as const

function DemoTasks() {
  const [done, setDone] = useState<boolean[]>([false, false, false])
  const [pops, setPops] = useState<Record<number, boolean>>({})

  const xp = done.filter(Boolean).length * 10
  const complete = xp >= 30

  function toggle(i: number) {
    setDone((prev) => {
      const next = [...prev]
      next[i] = !next[i]
      if (next[i]) {
        setPops((p) => ({ ...p, [i]: true }))
        window.setTimeout(() => setPops((p) => ({ ...p, [i]: false })), 900)
      }
      return next
    })
  }

  return (
    <div className="card animate-rise p-4" style={{ animationDelay: '.4s' }}>
      <div className="card-label mb-2 flex items-center gap-2">
        Check one off
        <span className="flex-1" />
        <span
          className={`chip transition-colors ${
            complete ? 'bg-success text-success-fg' : 'bg-primary-soft text-primary'
          }`}
        >
          {complete ? '30 XP · day complete' : `${xp} XP`}
        </span>
      </div>

      {DEMO_TASKS.map((t, i) => (
        <button
          key={t.title}
          onClick={() => toggle(i)}
          className="relative flex w-full items-center gap-2.5 border-b border-dashed border-border
                     py-2 text-left text-[12.5px] last:border-0 hover:opacity-90"
        >
          <span
            className={`flex h-[16px] w-[16px] shrink-0 items-center justify-center rounded-[5px]
                        border-[1.5px] transition-colors ${
                          done[i]
                            ? 'animate-pop border-success bg-success'
                            : 'border-border bg-transparent'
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
                ? 'bg-primary-soft text-primary'
                : t.tone === 'info'
                  ? 'bg-info-soft text-info-soft-fg'
                  : 'bg-success-soft text-success-soft-fg'
            }`}
          >
            {t.tag}
          </span>

          {pops[i] && (
            <span className="animate-floatUp pointer-events-none absolute right-1 top-0 text-[10px] font-extrabold text-success-fg">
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

function FeatureCard({
  accent,
  icon,
  title,
  body,
  delay,
}: {
  accent: 'primary' | 'info' | 'success'
  icon: React.ReactNode
  title: string
  body: string
  delay: string
}) {
  const iconTone = {
    primary: 'bg-primary-soft text-primary',
    info: 'bg-info-soft text-info-soft-fg',
    success: 'bg-success-soft text-success-soft-fg',
  }[accent]

  return (
    <div
      className="card animate-rise group p-4 transition-all duration-200 hover:-translate-y-1"
      style={
        {
          animationDelay: delay,
          '--glow': `var(--${accent})`,
        } as React.CSSProperties
      }
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = `var(--${accent})`
        e.currentTarget.style.boxShadow = `0 12px 28px -6px color-mix(in srgb, var(--${accent}) 45%, transparent)`
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = ''
        e.currentTarget.style.boxShadow = ''
      }}
    >
      <span className={`mb-2.5 flex h-7 w-7 items-center justify-center rounded-[9px] ${iconTone}`}>
        {icon}
      </span>
      <b className="mb-1 block text-[13.5px]">{title}</b>
      <span className="block text-[12px] leading-[1.5] text-muted">{body}</span>
    </div>
  )
}
