'use client'

import Link from 'next/link'
import { Button } from 'antd'
import { ArrowRight } from 'lucide-react'
import { Popper } from './Reveal'

/**
 * Opening statement.
 *
 * Big and light rather than big and bold — at 76px, weight reads as shouting.
 * Everything animates in on load in one short sequence, then holds still.
 */
export function Hero() {
  return (
    <header className="relative mx-auto max-w-[860px] px-5 pb-14 pt-[136px] text-center md:pb-20 md:pt-[176px]">
      <span
        className="animate-rise inline-block rounded-full bg-primary-soft px-3.5 py-1.5
                   text-[11px] font-semibold uppercase tracking-[0.14em] text-primary-soft-fg"
      >
        Local-first study tracker
      </span>

      <h1
        className="display animate-rise relative mx-auto mt-6 text-[44px] md:text-[76px]"
        style={{ animationDelay: '.08s' }}
      >
        Plan it. Track it.
        <br />
        <span className="relative inline-block">
          <em
            className="animate-sheen not-italic"
            style={{
              backgroundImage:
                'linear-gradient(90deg, var(--grad-b) 0%, var(--grad-p) 30%, var(--grad-g) 62%, var(--grad-b) 100%)',
              backgroundSize: '250% 100%',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
              fontWeight: 400,
            }}
          >
            Actually do it.
          </em>

          <Popper
            delay={0.5}
            rotate={-14}
            className="absolute -right-12 -top-4 hidden text-[26px] md:block"
          >
            ✦
          </Popper>
        </span>
      </h1>

      <p
        className="animate-rise mx-auto mt-6 max-w-[54ch] text-[15px] leading-relaxed text-muted md:text-[17px]"
        style={{ animationDelay: '.16s' }}
      >
        Tasks, a focus timer, LeetCode-style trackers, deadlines and streaks — one calm place
        that works offline and keeps every byte on your own machine.
      </p>

      <div
        className="animate-rise mt-9 flex flex-wrap items-center justify-center gap-3"
        style={{ animationDelay: '.24s' }}
      >
        <Link href="/app">
          <Button type="primary" size="large" shape="round" className="!h-[46px] !px-8 !font-semibold">
            Open the app <ArrowRight size={15} className="ml-1 inline" />
          </Button>
        </Link>
        <a href="#insights">
          <Button size="large" shape="round" className="!h-[46px] !px-8 !font-semibold">
            See what's inside
          </Button>
        </a>
      </div>

      <p
        className="animate-rise mt-6 flex items-center justify-center gap-2 text-[12.5px] text-muted"
        style={{ animationDelay: '.32s' }}
      >
        <span className="h-2 w-2 rounded-full bg-success" />
        No signup, no account, no cloud — your data never leaves your device
      </p>
    </header>
  )
}
