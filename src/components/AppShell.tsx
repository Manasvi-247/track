import { NavLink, Outlet } from 'react-router-dom'
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  LayoutDashboard,
  ListChecks,
  RotateCcw,
  Settings as SettingsIcon,
  Table2,
  Target,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ThemeToggle } from './ThemeToggle'
import { TimerWidget } from './TimerWidget'

interface NavEntry {
  to: string
  label: string
  icon: LucideIcon
  /** Shown in the mobile tab bar too. */
  primary?: boolean
}

const NAV: NavEntry[] = [
  { to: '/app', label: 'Dashboard', icon: LayoutDashboard, primary: true },
  { to: '/app/tasks', label: 'Tasks', icon: ListChecks, primary: true },
  { to: '/app/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/app/trackers', label: 'Trackers', icon: Table2, primary: true },
  { to: '/app/goals', label: 'Goals', icon: Target },
  { to: '/app/revision', label: 'Revision', icon: RotateCcw, primary: true },
  { to: '/app/library', label: 'Library', icon: BookOpen },
  { to: '/app/insights', label: 'Insights', icon: BarChart3 },
]

const linkClass = (isActive: boolean) =>
  `flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[13px] transition-colors ${
    isActive
      ? 'bg-primary-soft text-primary font-semibold'
      : 'text-muted hover:bg-surface-2 hover:text-foreground'
  }`

export function Logo({ withWordmark = true }: { withWordmark?: boolean }) {
  return (
    <span className="flex items-center gap-2 font-bold tracking-[-0.01em]">
      <span
        className="inline-block h-5 w-5 rounded-md"
        style={{ background: 'linear-gradient(135deg, var(--primary), var(--info))' }}
      />
      {withWordmark && <span className="text-[15px]">Trackr</span>}
    </span>
  )
}

export function AppShell() {
  return (
    <div className="min-h-dvh md:flex">
      {/* Desktop sidebar */}
      <aside
        className="sticky top-0 hidden h-dvh w-[188px] shrink-0 flex-col gap-0.5
                   border-r border-border bg-surface p-2.5 md:flex"
      >
        <div className="px-2.5 pb-3.5 pt-1">
          <Logo />
        </div>

        <nav className="flex flex-col gap-0.5">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/app'} className={({ isActive }) => linkClass(isActive)}>
              <Icon size={15} strokeWidth={2} />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="flex-1" />

        <div className="flex items-center gap-2 px-1 pb-1">
          <ThemeToggle />
          <NavLink
            to="/app/settings"
            className={({ isActive }) => `${linkClass(isActive)} flex-1`}
          >
            <SettingsIcon size={15} strokeWidth={2} />
            Settings
          </NavLink>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header
        className="sticky top-0 z-30 flex items-center gap-3 border-b border-border
                   bg-surface px-4 py-3 md:hidden"
      >
        <Logo />
        <div className="flex-1" />
        <ThemeToggle />
        <NavLink to="/app/settings" aria-label="Settings" className="text-muted hover:text-foreground">
          <SettingsIcon size={18} />
        </NavLink>
      </header>

      <main className="min-w-0 flex-1 pb-24 md:pb-10">
        <Outlet />
      </main>

      {/* Mobile tab bar */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 flex items-stretch justify-around
                   border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {NAV.filter((n) => n.primary).map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/app'}
            className={({ isActive }) =>
              `flex flex-1 flex-col items-center gap-1 py-2 text-[10px] font-medium transition-colors ${
                isActive ? 'text-primary' : 'text-muted'
              }`
            }
          >
            <Icon size={18} strokeWidth={2} />
            {label}
          </NavLink>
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
