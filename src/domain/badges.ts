import type { DayActivity } from './streaks'
import type { FocusSession, RevisionItem, TaskCompletion, TrackerEntry } from '@/lib/types'

export interface BadgeDef {
  key: string
  name: string
  description: string
  icon: string
  earned(ctx: BadgeContext): boolean
}

export interface BadgeContext {
  sessions: FocusSession[]
  completions: TaskCompletion[]
  trackerEntries: TrackerEntry[]
  revisionItems: RevisionItem[]
  activity: DayActivity
  currentStreak: number
  longestStreak: number
  totalFocusMinutes: number
}

const reviewsDone = (items: RevisionItem[]) =>
  items.reduce((n, i) => n + i.history.length, 0)

/** Minutes of focus in the best rolling 7-day window. */
function bestWeekMinutes(activity: DayActivity): number {
  const days = Object.keys(activity).sort()
  let best = 0
  for (let i = 0; i < days.length; i++) {
    let sum = 0
    for (let j = i; j < days.length; j++) {
      const gap = (new Date(days[j]).getTime() - new Date(days[i]).getTime()) / 86_400_000
      if (gap > 6) break
      sum += activity[days[j]].focusMinutes
    }
    best = Math.max(best, sum)
  }
  return best
}

function sessionsStartedBetween(sessions: FocusSession[], fromHour: number, toHour: number) {
  return sessions.filter((s) => {
    const h = new Date(s.startedAt).getHours()
    return fromHour <= toHour ? h >= fromHour && h < toHour : h >= fromHour || h < toHour
  }).length
}

export const BADGES: BadgeDef[] = [
  {
    key: 'first-session',
    name: 'First light',
    description: 'Log your first focus session',
    icon: '🌱',
    earned: (c) => c.sessions.some((s) => s.endedAt),
  },
  {
    key: 'streak-7',
    name: 'One week strong',
    description: 'Keep a 7-day streak',
    icon: '🔥',
    earned: (c) => c.longestStreak >= 7,
  },
  {
    key: 'streak-30',
    name: 'Month of momentum',
    description: 'Keep a 30-day streak',
    icon: '🌟',
    earned: (c) => c.longestStreak >= 30,
  },
  {
    key: 'streak-100',
    name: 'Unbreakable',
    description: 'Keep a 100-day streak',
    icon: '💎',
    earned: (c) => c.longestStreak >= 100,
  },
  {
    key: 'tracker-100',
    name: 'Century',
    description: 'Log 100 tracker rows',
    icon: '💯',
    earned: (c) => c.trackerEntries.length >= 100,
  },
  {
    key: 'week-10h',
    name: 'Deep work',
    description: '10 hours of focus in a single week',
    icon: '🧠',
    earned: (c) => bestWeekMinutes(c.activity) >= 600,
  },
  {
    key: 'night-owl',
    name: 'Night owl',
    description: 'Start 10 sessions after 10 PM',
    icon: '🦉',
    earned: (c) => sessionsStartedBetween(c.sessions, 22, 4) >= 10,
  },
  {
    key: 'early-bird',
    name: 'Early bird',
    description: 'Start 10 sessions before 7 AM',
    icon: '🐦',
    earned: (c) => sessionsStartedBetween(c.sessions, 4, 7) >= 10,
  },
  {
    key: 'revision-50',
    name: 'Nothing forgotten',
    description: 'Complete 50 revision reviews',
    icon: '🔁',
    earned: (c) => reviewsDone(c.revisionItems) >= 50,
  },
  {
    key: 'focus-100h',
    name: 'Hundred hours',
    description: 'Log 100 hours of focus in total',
    icon: '🏔️',
    earned: (c) => c.totalFocusMinutes >= 6000,
  },
  {
    key: 'tasks-100',
    name: 'Getting things done',
    description: 'Complete 100 tasks',
    icon: '✅',
    earned: (c) => c.completions.filter((x) => x.status === 'done').length >= 100,
  },
]

export function evaluateBadges(ctx: BadgeContext): string[] {
  return BADGES.filter((b) => b.earned(ctx)).map((b) => b.key)
}

export function badgeByKey(key: string): BadgeDef | undefined {
  return BADGES.find((b) => b.key === key)
}
