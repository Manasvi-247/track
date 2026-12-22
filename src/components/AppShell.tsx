'use client'

import { useId } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  ClipboardList,
  Globe,
  LayoutDashboard,
  ListChecks,
  RotateCcw,
  Settings as SettingsIcon,
  Table2,
  Target,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { AccountMenu, type SessionUser } from './AccountMenu'
import { ThemeToggle } from './ThemeToggle'
import { TimerWidget } from './TimerWidget'
import { ClientOnly } from './ClientOnly'
import { useTablesLoaded, useWorlds } from '@/hooks/useData'
import { SkeletonLine } from './Skeletons'
import { TONE_VAR } from '@/domain/categories'

interface NavEntry {
  href: string
  label: string
  icon: LucideIcon
  /** Also shown in the mobile tab bar. */
  primary?: boolean
}

const WORLDS_HREF = '/app/worlds'

const NAV: NavEntry[] = [
  { href: '/app', label: 'Dashboard', icon: LayoutDashboard, primary: true },
  { href: WORLDS_HREF, label: 'Worlds', icon: Globe, primary: true },
  { href: '/app/tasks', label: 'Tasks', icon: ListChecks, primary: true },
  { href: '/app/notices', label: 'Notice board', icon: ClipboardList, primary: true },
  { href: '/app/calendar', label: 'Calendar', icon: CalendarDays },
  { href: '/app/trackers', label: 'Trackers', icon: Table2, primary: true },
  { href: '/app/goals', label: 'Goals', icon: Target },
  { href: '/app/revision', label: 'Revision', icon: RotateCcw },
  { href: '/app/library', label: 'Library', icon: BookOpen },
  { href: '/app/insights', label: 'Insights', icon: BarChart3 },
]

const linkClass = (active: boolean) =>
  `flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[13px] transition-colors ${
    active
      ? 'bg-primary-soft text-primary-soft-fg font-semibold'
      : 'text-muted hover:bg-surface-2 hover:text-foreground'
  }`

/**
 * Trackr's mark: a 3×3 grid of days filled in like a streak, the done days
 * rising to the latest. The same drawing is the favicon (`src/app/icon.svg`),
 * so the tab and the sidebar match.
 */
const STREAK_DONE = [[0, 2], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]] as const
const STREAK_TODO = [[0, 0], [0, 1], [1, 0]] as const

export function LogoMark({ size = 20 }: { size?: number }) {
  // One id per copy: the sidebar and the mobile header both draw the mark, and
  // a gradient referenced from a hidden copy would render as nothing.
  const gradient = `trackr-mark-${useId().replace(/:/g, '')}`
  const cell = ([c, r]: readonly [number, number], faint: boolean) => (
    <rect
      key={`${c}${r}`}
      x={12 + c * 14}
      y={12 + r * 14}
      width="12"
      height="12"
      rx="3.5"
      fill="#14263a"
      opacity={faint ? 0.18 : 1}
    />
  )
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="shrink-0">
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--primary)" />
          <stop offset="0.5" stopColor="var(--pink)" />
          <stop offset="1" stopColor="var(--warn)" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${gradient})`} />
      {STREAK_TODO.map((p) => cell(p, true))}
      {STREAK_DONE.map((p) => cell(p, false))}
    </svg>
  )
}

export function Logo({ withWordmark = true }: { withWordmark?: boolean }) {
  return (
    <span className="flex items-center gap-2 font-bold tracking-[-0.01em]">
      <LogoMark />
      {withWordmark && <span className="text-[15px]">Trackr</span>}
    </span>
  )
}

function useIsActive() {
  const pathname = usePathname()
  return (href: string) => (href === '/app' ? pathname === '/app' : pathname.startsWith(href))
}

function WorldsLink({ active }: { active: boolean }) {
  return (
    <Link href={WORLDS_HREF} className={linkClass(active)}>
      <Globe size={15} strokeWidth={2} />
      Worlds
    </Link>
  )
}

/**
 * The Worlds entry plus one indented link per world.
 *
 * Its own component because it reads data: hooks here mount after
 * `DataBootstrap` has picked the store, and they re-render when it flips. The
 * parent is highlighted only when no child is, so a world's page never lights
 * up two rows at once.
 */
function WorldsNav() {
  const pathname = usePathname()
  const worlds = useWorlds()
  const loaded = useTablesLoaded('worlds')
  const listed = worlds
    .filter((w) => !w.archived)
    .sort((a, b) => a.start.localeCompare(b.start))
  const onChild = listed.some((w) => pathname.startsWith(`${WORLDS_HREF}/${w.id}`))
  const parentActive = !onChild && pathname.startsWith(WORLDS_HREF)

  return (
    <>
      <WorldsLink active={parentActive} />
      {/* One faint line while the list loads, so the links below don't jump twice. */}
      {!loaded && (
        <div className="ml-[18px] px-2.5 py-1.5" aria-hidden>
          <SkeletonLine width="70%" height={12} />
        </div>
      )}
      {listed.map((w) => {
        const href = `${WORLDS_HREF}/${w.id}`
        const active = pathname.startsWith(href)
        return (
          <Link
            key={w.id}
            href={href}
            title={w.name}
            className={`ml-[18px] flex items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-[12.5px] transition-colors ${
              active
                ? 'bg-primary-soft text-primary-soft-fg font-semibold'
                : 'text-muted hover:bg-surface-2 hover:text-foreground'
            }`}
          >
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: TONE_VAR[w.tone] }} />
            <span className="truncate">{w.name}</span>
          </Link>
        )
      })}
    </>
  )
}

export function AppShell({
  children,
  user = null,
}: {
  children: React.ReactNode
  user?: SessionUser | null
}) {
  const isActive = useIsActive()

  return (
    <div className="min-h-dvh md:flex">
      <aside
        className="sticky top-0 hidden h-dvh w-[194px] shrink-0 flex-col gap-0.5
                   border-r border-border bg-surface p-2.5 md:flex"
      >
        <div className="px-2.5 pb-3.5 pt-1">
          <Link href="/">
            <Logo />
          </Link>
        </div>

        <nav className="flex flex-col gap-0.5">
          {NAV.map(({ href, label, icon: Icon }) =>
            href === WORLDS_HREF ? (
              // The world list reads local data, so it waits for the client;
              // until then the plain link stands in.
              <ClientOnly key={href} fallback={<WorldsLink active={isActive(href)} />}>
                <WorldsNav />
              </ClientOnly>
            ) : (
              <Link key={href} href={href} className={linkClass(isActive(href))}>
                <Icon size={15} strokeWidth={2} />
                {label}
              </Link>
            ),
          )}
        </nav>

        <div className="flex-1" />

        <div className="mb-1 border-t border-border pt-1.5">
          <AccountMenu user={user} />
        </div>

        <div className="flex items-center gap-2 px-1 pb-1">
          <ThemeToggle />
          <Link href="/app/settings" className={`${linkClass(isActive('/app/settings'))} flex-1`}>
            <SettingsIcon size={15} strokeWidth={2} />
            Settings
          </Link>
        </div>
      </aside>

      <header
        className="sticky top-0 z-30 flex items-center gap-3 border-b border-border
                   bg-surface px-4 py-3 md:hidden"
      >
        <Link href="/">
          <Logo />
        </Link>
        <div className="flex-1" />
        <ThemeToggle />
        <Link href="/app/settings" aria-label="Settings" className="text-muted hover:text-foreground">
          <SettingsIcon size={18} />
        </Link>
      </header>

      <main className="min-w-0 flex-1 pb-24 md:pb-10">{children}</main>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 flex items-stretch justify-around
                   border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {NAV.filter((n) => n.primary).map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className={`flex flex-1 flex-col items-center gap-1 py-2 text-[10px] font-medium transition-colors ${
              isActive(href) ? 'text-primary-soft-fg' : 'text-muted'
            }`}
          >
            <Icon size={18} strokeWidth={2} />
            {label}
          </Link>
        ))}
      </nav>

      <TimerWidget />
    </div>
  )
}

/** Standard page frame: title, optional actions, consistent gutters. */
export function Page({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string
  subtitle?: string
  actions?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className="mx-auto max-w-[1200px] px-4 py-5 md:px-7 md:py-6">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="min-w-0">
          <h1 className="text-[20px] font-bold tracking-[-0.02em] md:text-[22px]">{title}</h1>
          {subtitle && <p className="mt-0.5 text-[13px] text-muted">{subtitle}</p>}
        </div>
        <div className="flex-1" />
        {actions}
      </div>
      {children}
    </div>
  )
}
