'use client'

import Link from 'next/link'
import { Button } from 'antd'
import { ArrowRight, ArrowUpRight, BriefcaseBusiness, Clock, Table2 } from 'lucide-react'
import { DropIn, Popper, Reveal, SplitText } from './Reveal'

/**
 * A single word at display scale, punctuated by objects that spring in around
 * it. Used once, as a beat between the dense sections.
 */
export function BigWord() {
  return (
    <section className="relative overflow-hidden py-28 md:py-40">
      <div className="relative mx-auto max-w-[1120px] px-5 text-center">
        <Popper
          delay={0.15}
          rotate={-18}
          className="absolute left-[8%] top-2 flex h-11 w-11 items-center justify-center rounded-[13px] bg-warn text-warn-fg md:h-14 md:w-14"
        >
          <Clock size={22} />
        </Popper>

        <Popper
          delay={0.3}
          rotate={14}
          className="absolute right-[10%] top-0 flex h-11 w-11 items-center justify-center rounded-[13px] bg-info text-info-fg md:h-14 md:w-14"
        >
          <Table2 size={22} />
        </Popper>

        <Popper
          delay={0.45}
          rotate={-9}
          className="absolute bottom-4 left-[18%] flex h-11 w-11 items-center justify-center rounded-[13px] bg-success text-success-fg md:h-14 md:w-14"
        >
          <BriefcaseBusiness size={20} />
        </Popper>

        <h2 className="display text-[52px] md:text-[124px]">
          <SplitText text="Consistency" stagger={0.045} />
        </h2>
        <Reveal delay={0.1}>
          <p className="mx-auto mt-6 max-w-[46ch] text-[15px] text-muted md:text-[16.5px]">
            Not heroics. The whole app is built around showing up again tomorrow — and forgiving
            the days you genuinely can't.
          </p>
        </Reveal>
      </div>
    </section>
  )
}

const STEPS = [
  {
    lead: 'Log what you actually did',
    label: 'Trackers',
    n: '01',
    bg: 'var(--warn)',
    fg: 'var(--warn-fg)',
    icon: <Table2 size={26} />,
    offset: 'md:mt-14',
  },
  {
    lead: 'Guard the time you set aside',
    label: 'Focus timer',
    n: '02',
    bg: 'var(--primary)',
    fg: 'var(--primary-fg)',
    icon: <Clock size={26} />,
    offset: '',
  },
  {
    lead: 'Never lose a deadline again',
    label: 'Notice board',
    n: '03',
    bg: 'var(--grad-b)',
    fg: '#ffffff',
    icon: <ArrowUpRight size={26} />,
    offset: 'md:mt-20',
  },
]

/** Three steps, deliberately unaligned so the row reads as a rhythm. */
export function NumberedSteps() {
  return (
    <section id="features" className="mx-auto max-w-[1120px] px-5 py-20">
      <Reveal>
        <h2 className="display mx-auto max-w-[18ch] text-center text-[34px] md:text-[54px]">
          Three habits, one app
        </h2>
      </Reveal>

      <div className="mt-14 grid gap-5 md:grid-cols-3">
        {STEPS.map((s, i) => (
          <Reveal key={s.n} delay={i * 0.12} className={s.offset}>
            <div className="card p-4">
              <p className="mb-4 px-1 pt-1 text-[14.5px] font-medium leading-snug">{s.lead}</p>
              <div
                className="relative overflow-hidden rounded-[16px] px-4 pb-4 pt-3.5"
                style={{ background: s.bg, color: s.fg }}
              >
                <div className="text-[11.5px] font-semibold opacity-85">{s.label}</div>
                <div className="mt-1 text-[54px] font-light leading-none tracking-[-0.04em]">
                  {s.n}
                </div>
                <span className="absolute right-3.5 top-3.5 opacity-30">{s.icon}</span>
                <span
                  className="absolute bottom-3.5 right-3.5 flex h-7 w-7 items-center justify-center
                             rounded-full bg-black/15"
                >
                  <ArrowRight size={13} />
                </span>
              </div>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  )
}

const STATS = [
  {
    value: '365',
    pill: 'days at a glance',
    pillBg: 'var(--success)',
    pillFg: 'var(--success-fg)',
    rotate: -7,
    body: 'A full year of effort in one grid. Every square is a day, shaded by how much you put in — so a rough patch is obvious long before it becomes a habit.',
    tone: 'var(--success)',
  },
  {
    value: '0 KB',
    pill: 'leaves your device',
    pillBg: 'var(--info)',
    pillFg: 'var(--info-fg)',
    rotate: 6,
    body: 'No account, no server, no telemetry. Everything lives in your browser, works on a plane, and exports to a single JSON file whenever you want a backup.',
    tone: 'var(--info)',
  },
  {
    value: '1·3·7·21',
    pill: 'day revision ladder',
    pillBg: 'var(--primary)',
    pillFg: 'var(--primary-fg)',
    rotate: -5,
    body: 'Send a hard problem or a note to the revision queue and it comes back on a spaced ladder — right when you were about to forget it.',
    tone: 'var(--primary)',
  },
]

/** Oversized figures with a rotated label crossing them, as in the reference. */
export function StatRows() {
  return (
    <section className="mx-auto max-w-[1120px] px-5 py-20">
      {STATS.map((s, i) => (
        <Reveal key={s.value} delay={i * 0.08}>
          <div className="grid items-center gap-6 border-t border-border py-10 md:grid-cols-[240px_1fr_1fr] md:gap-10">
            <div
              className="flex h-[132px] items-center justify-center rounded-[18px]"
              style={{
                background: `linear-gradient(140deg, ${s.tone}, color-mix(in srgb, ${s.tone} 40%, var(--surface)))`,
              }}
            >
              <span className="text-[13px] font-semibold uppercase tracking-[0.14em] text-white/85">
                Trackr
              </span>
            </div>

            <div className="relative">
              <span className="display block text-[56px] md:text-[76px]">
                <SplitText text={s.value} stagger={0.05} />
              </span>
              <DropIn
                delay={0.35}
                rotate={s.rotate}
                className="absolute left-4 top-1 rounded-full px-3 py-1 text-[11px] font-semibold shadow-card"
                style={{ background: s.pillBg, color: s.pillFg }}
              >
                {s.pill}
              </DropIn>
            </div>

            <p className="text-[13.5px] leading-relaxed text-muted">{s.body}</p>
          </div>
        </Reveal>
      ))}
    </section>
  )
}

export function FinalCta() {
  return (
    <section id="why" className="mx-auto max-w-[1120px] px-5 pb-8">
      <Reveal>
        <div
          className="relative overflow-hidden rounded-[26px] px-6 py-16 text-center md:px-16 md:py-24"
          style={{
            background:
              'linear-gradient(135deg, var(--primary) 0%, var(--grad-p) 34%, var(--grad-b) 68%, var(--grad-g) 100%)',
          }}
        >
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(60% 60% at 50% 0%, rgba(255,255,255,.3), transparent 70%)',
            }}
          />
          <div className="relative">
            <h2 className="display mx-auto max-w-[20ch] text-[34px] text-white md:text-[58px]">
              Built for one person: you.
            </h2>
            <p className="mx-auto mt-5 max-w-[48ch] text-[14.5px] text-white/85 md:text-[16px]">
              No teams, no seats, no sync conflicts. Open it and start tracking.
            </p>
            <Link href="/app" className="mt-9 inline-block">
              <Button
                size="large"
                shape="round"
                className="!h-[48px] !border-white/70 !bg-transparent !px-9 !font-semibold !text-white
                           hover:!border-white hover:!bg-white/10"
              >
                Open the app <ArrowRight size={15} className="ml-1 inline" />
              </Button>
            </Link>
          </div>
        </div>
      </Reveal>
    </section>
  )
}

export function Footer() {
  return (
    <footer className="mx-auto max-w-[1120px] px-5 py-10">
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3 border-t border-border pt-7 text-[13px]">
        <a href="#features" className="text-muted hover:text-foreground">
          Features
        </a>
        <a href="#insights" className="text-muted hover:text-foreground">
          Insights
        </a>
        <a href="#why" className="text-muted hover:text-foreground">
          Why Trackr
        </a>
        <span className="flex-1" />
        <span className="text-muted">Trackr — plan it, track it, actually do it.</span>
      </div>
    </footer>
  )
}
