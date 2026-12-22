'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Button } from 'antd'
import { Logo } from '@/components/AppShell'
import { ThemeToggle } from '@/components/ThemeToggle'

const LINKS: [string, string][] = [
  ['Features', '#features'],
  ['Insights', '#insights'],
  ['Why Trackr', '#why'],
]

/**
 * Floating nav.
 *
 * Stays pinned over every section, including the full-bleed showcase, so the
 * way back is never more than one glance away. Gains a backdrop once the page
 * has moved, so it reads against both the plain hero and the colour behind it.
 */
export function Nav() {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <nav className="pointer-events-none fixed inset-x-0 top-0 z-50 px-5">
      <div
        className={`pointer-events-auto mx-auto flex max-w-[1160px] items-center gap-4 rounded-full
                    px-3 py-2 transition-[margin,background-color,border-color,box-shadow] duration-300 ${
                      scrolled
                        ? 'mt-3 border border-border bg-surface/90 shadow-card backdrop-blur-md'
                        : 'mt-4 border border-transparent'
                    }`}
      >
        <Link href="/" className="pl-1.5">
          <Logo />
        </Link>

        <div className="flex-1" />

        <div className="hidden items-center gap-1 rounded-full border border-border bg-surface-2/70 px-1.5 py-1 backdrop-blur md:flex">
          {LINKS.map(([label, href]) => (
            <a
              key={href}
              href={href}
              className="rounded-full px-3.5 py-1.5 text-[13px] text-muted transition-colors
                         hover:bg-surface hover:text-foreground"
            >
              {label}
            </a>
          ))}
        </div>

        <div className="flex-1" />

        <ThemeToggle />
        <Link href="/app">
          <Button type="primary" shape="round" className="!font-semibold">
            Open the app
          </Button>
        </Link>
      </div>
    </nav>
  )
}
