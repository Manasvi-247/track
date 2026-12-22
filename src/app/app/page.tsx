'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Button, Input, Progress, Select, Tooltip } from 'antd'
import {
  ArrowRight,
  BriefcaseBusiness,
  CalendarClock,
  Flame,
  Plus,
  RotateCcw,
  Timer,
} from 'lucide-react'
import { Page } from '@/components/AppShell'
import { ProfileCard } from '@/components/ProfileCard'
import {
  GoalFigure,
  IntervalLadder,
  RevisionFigure,
  TasksFigure,
} from '@/components/figures/Figures'
import { useToast } from '@/hooks/useToast'
import { StreakHeatmap } from '@/components/StreakHeatmap'
import { TaskRow } from '@/components/TaskRow'
import {
  useDayMarks,
  useDistractions,
  useFocusSessions,
  useGoals,
  useNotices,
  useRevisionItems,
  useSettings,
  useBadges,
  useTaskCategories,
  useTaskCompletions,
  useTasks,
  useTrackerEntries,
  useWorlds,
  useXpEvents,
  useTablesLoaded,
} from '@/hooks/useData'
import { useTimer } from '@/store/timer'
import { formatClock, formatMinutes, instantToISODate, prettyDate, today } from '@/lib/date'
import { buildDayActivity, computeStreaks, excusedDates } from '@/domain/streaks'
import { levelFromXp, totalXp } from '@/domain/xp'
import { computeGoalProgress, PACE_LABEL } from '@/domain/goals'
import { dueCount } from '@/domain/revision'
import { findDayMark, tasksForDate, toggleDayMark } from '@/domain/today'
import { categoryMap, sortCategories } from '@/domain/categories'
import { createTask } from '@/domain/taskDetail'
import { DAY_MARK_LABELS, type Priority, type TaskCategory } from '@/lib/types'
import { NoticeStrip } from '@/components/NoticeStrip'
import { DeadlinesCard } from '@/components/dashboard/DeadlinesCard'
import { WeekCard } from '@/components/dashboard/WeekCard'
import { WorldCards } from '@/components/dashboard/WorldCard'
import { CardSkeleton, ListSkeleton, SkeletonLine } from '@/components/Skeletons'

/**
 * Home.
 *
 * Answers four questions at a glance: what's on today, am I focused right now,
 * is the streak alive, and are my goals on pace. Everything below the fold is
 * detail — this screen is the summary.
 */
export default function DashboardPage() {
  const settings = useSettings()
  const tasks = useTasks()
  const completions = useTaskCompletions()
  const sessions = useFocusSessions()
  const goals = useGoals()
  const notices = useNotices()
  const revision = useRevisionItems()
  const dayMarks = useDayMarks()
  const xpEvents = useXpEvents()
  const trackerEntries = useTrackerEntries()
  const worlds = useWorlds()
  const badges = useBadges()
  const distractions = useDistractions()
  const categories = useTaskCategories()
  const catMap = useMemo(() => categoryMap(categories), [categories])
  const worldsLoaded = useTablesLoaded('worlds', 'trackerEntries')
  const loaded = useTablesLoaded(
    'tasks',
    'taskCompletions',
    'taskCategories',
    'focusSessions',
    'goals',
    'notices',
    'revisionItems',
    'dayMarks',
    'xpEvents',
    'trackerEntries',
    'badges',
    'distractions',
  )

  const date = today(settings.dayStartHour)
  const dayTasks = useMemo(
    () => tasksForDate(tasks, completions, date),
    [tasks, completions, date],
  )

  const activity = useMemo(
    () => buildDayActivity(sessions, completions, settings.dayStartHour),
    [sessions, completions, settings.dayStartHour],
  )
  const excused = useMemo(() => excusedDates(dayMarks), [dayMarks])
  const streak = useMemo(
    () => computeStreaks(activity, settings.streakMinMinutes, settings.dayStartHour, excused),
    [activity, settings.streakMinMinutes, settings.dayStartHour, excused],
  )

  const level = levelFromXp(totalXp(xpEvents))
  const todayMinutes = activity[date]?.focusMinutes ?? 0
  const sessionsToday = sessions.filter(
    (s) => s.endedAt && instantToISODate(s.startedAt, settings.dayStartHour) === date,
  ).length
  const revisionDue = dueCount(revision, date)
  const mark = findDayMark(dayMarks, date)

  const activeGoals = goals.filter((g) => g.status === 'active').slice(0, 3)
  const goalCtx = { completions, sessions, trackerEntries, dayStartHour: settings.dayStartHour }

  const done = dayTasks.filter((t) => t.status === 'done').length
  const toast = useToast()

  return (
    <Page
      title={`${greeting()}${settings.displayName.trim() ? `, ${settings.displayName.trim()}` : ''}`}
      subtitle={prettyDate(date)}
      actions={
        <div className="flex items-center gap-2">
          <OfficeDayButton
            marked={!!mark}
            label={mark ? DAY_MARK_LABELS[mark.kind] : 'Mark office day'}
            onToggle={async () => {
              const wasMarked = !!mark
              await toggleDayMark(dayMarks, date, 'office')
              toast.success(
                wasMarked
                  ? 'Office day removed — today counts again'
                  : "Office day marked — your streak won't break today",
              )
            }}
          />
          <LevelChip level={level.level} xp={level.xp} progress={level.progress} />
        </div>
      }
    >
      {mark && (
        <div className="mb-4 flex items-center gap-2.5 rounded-card border border-border bg-warn-soft px-4 py-2.5 text-[13px] text-warn-soft-fg">
          <BriefcaseBusiness size={15} />
          <b className="font-semibold">{DAY_MARK_LABELS[mark.kind]}</b>
          <span className="opacity-80">
            — today is excused. Your streak steps over it instead of breaking.
          </span>
        </div>
      )}

      {loaded && <NoticeStrip notices={notices} today={date} />}

      <WorldCards worlds={worlds} entries={trackerEntries} date={date} loading={!worldsLoaded} />

      {!loaded ? (
        <DashboardSkeleton />
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <ProfileCard
            name={settings.displayName}
            level={level}
            streak={streak.current}
            longest={streak.longest}
            badgeKeys={badges.map((b) => b.key)}
            focusToday={formatMinutes(todayMinutes)}
          />

          <TimerCard minutes={todayMinutes} sessions={sessionsToday} />

          <DeadlinesCard notices={notices} today={date} />

          <div className="card p-4 lg:col-span-2" data-tone="pink">
            <div className="card-label mb-2 flex items-center gap-2">
              Today
              <span className="flex-1" />
              <span className="chip bg-primary-soft text-primary-soft-fg">
                {done} of {dayTasks.length || 0} done
              </span>
            </div>

            {dayTasks.length === 0 ? (
              <QuickAddEmpty date={date} categories={categories} />
            ) : (
              <>
                <div className="-mx-1">
                  {dayTasks.map((entry) => (
                    <TaskRow
                      key={entry.task.id}
                      entry={entry}
                      date={date}
                      categories={catMap}
                    />
                  ))}
                </div>
                <QuickAdd date={date} categories={categories} compact />
              </>
            )}
          </div>

          <RevisionCard due={revisionDue} intervals={settings.revisionIntervals} />

          <div className="card p-4 lg:col-span-2" data-tone="green">
            <div className="card-label mb-3 flex items-center gap-2">
              <Flame size={13} /> Streak
              <span className="flex-1" />
              <span className="chip bg-success-soft text-success-soft-fg">
                {streak.current} day{streak.current === 1 ? '' : 's'} · best {streak.longest}
              </span>
            </div>
            <StreakHeatmap
              activity={activity}
              excused={excused}
              streakMinMinutes={settings.streakMinMinutes}
              dayStartHour={settings.dayStartHour}
            />
            {streak.excusedInStreak > 0 && (
              <p className="mt-2 text-[11.5px] text-muted">
                {streak.excusedInStreak} excused day{streak.excusedInStreak === 1 ? '' : 's'} stepped
                over in the current run.
              </p>
            )}
          </div>

          <WeekCard
            activity={activity}
            distractions={distractions}
            today={date}
            dayStartHour={settings.dayStartHour}
          />

          <div className="card p-4 lg:col-span-3" data-tone="yellow">
            <div className="card-label mb-3 flex items-center gap-2">
              Goals
              <span className="flex-1" />
              <Link href="/app/goals" className="text-[11px] font-medium text-primary-soft-fg hover:underline">
                All goals →
              </Link>
            </div>

            {activeGoals.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-6 text-center">
                <GoalFigure size={104} />
                <p className="max-w-[42ch] text-[13px] text-muted">
                  No active goals yet. Set one and the dashboard will tell you honestly whether
                  you're on pace.
                </p>
                <Link href="/app/goals">
                  <Button type="primary" size="small" shape="round">
                    Create a goal
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-3">
                {activeGoals.map((g) => {
                  const p = computeGoalProgress(g, goalCtx, date)
                  return (
                    <div key={g.id}>
                      <div className="mb-1.5 flex items-baseline gap-2 text-[12.5px]">
                        <b className="truncate font-semibold">{g.title}</b>
                        <span className="flex-1" />
                        <span className="tnum text-muted">
                          {p.value} / {p.target}
                        </span>
                      </div>
                      <Progress
                        percent={Math.round(p.ratio * 100)}
                        showInfo={false}
                        size="small"
                        strokeColor={
                          p.pace === 'behind'
                            ? 'var(--warn)'
                            : p.pace === 'done'
                              ? 'var(--success)'
                              : 'var(--primary)'
                        }
                      />
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted">
                        <span
                          className={`chip ${
                            p.pace === 'behind'
                              ? 'bg-warn-soft text-warn-soft-fg'
                              : p.pace === 'done'
                                ? 'bg-success-soft text-success-soft-fg'
                                : 'bg-success-soft text-success-soft-fg'
                          }`}
                        >
                          {PACE_LABEL[p.pace]}
                        </span>
                        {p.daysLeft} day{p.daysLeft === 1 ? '' : 's'} left
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </Page>
  )
}

/** The dashboard grid's shape, card for card, while its tables load. */
function DashboardSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-3" aria-busy aria-label="Loading">
      <CardSkeleton avatar rows={3} />
      <CardSkeleton rows={2} />
      <CardSkeleton rows={3} />
      <ListSkeleton rows={4} className="lg:col-span-2" />
      <CardSkeleton rows={2} />
      <div className="card p-4 lg:col-span-2" aria-hidden>
        <SkeletonLine width={120} height={14} className="mb-4" />
        <SkeletonLine width="100%" height={96} />
      </div>
      <CardSkeleton rows={3} />
      <CardSkeleton rows={2} className="lg:col-span-3" />
    </div>
  )
}

function greeting(): string {
  const h = new Date().getHours()
  if (h < 5) return 'Still up?'
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

function LevelChip({
  level,
  xp,
  progress,
}: {
  level: number
  xp: number
  progress: number
}) {
  return (
    <Tooltip title={`${xp} XP total`}>
      <div className="flex items-center gap-2.5 rounded-full border border-border bg-surface py-1 pl-1 pr-3 shadow-card">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-fg">
          {level}
        </span>
        <span className="text-[11.5px] font-medium">Level {level}</span>
        <span className="h-[5px] w-[58px] overflow-hidden rounded-full bg-surface-2">
          <span
            className="block h-full rounded-full bg-primary transition-[width] duration-500"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </span>
      </div>
    </Tooltip>
  )
}

function OfficeDayButton({
  marked,
  label,
  onToggle,
}: {
  marked: boolean
  label: string
  onToggle: () => void
}) {
  return (
    <Tooltip
      title={
        marked
          ? 'Today is excused — click to undo'
          : 'Stuck at the office? Excuse today so it does not break your streak'
      }
    >
      <Button
        shape="round"
        onClick={onToggle}
        icon={<BriefcaseBusiness size={14} />}
        className={marked ? '!border-warn !bg-warn-soft !text-warn-soft-fg' : ''}
      >
        {label}
      </Button>
    </Tooltip>
  )
}

function TimerCard({ minutes, sessions }: { minutes: number; sessions: number }) {
  const { session, elapsedSec, start, stop } = useTimer()
  const [label, setLabel] = useState('')

  return (
    <div className="card p-4" data-tone="blue">
      <div className="card-label mb-2 flex items-center gap-2">
        <span
          className={`h-2 w-2 rounded-full bg-info ${session ? 'animate-softPulse' : 'opacity-40'}`}
        />
        <Timer size={13} /> Focus
      </div>

      <div className="tnum text-[34px] font-light leading-none tracking-[-0.025em]">
        {session ? formatClock(elapsedSec) : formatMinutes(minutes)}
      </div>
      <p className="mb-3 mt-1.5 text-[11.5px] text-muted">
        {session
          ? session.label || 'in progress'
          : `${formatMinutes(minutes)} today · ${sessions} session${sessions === 1 ? '' : 's'}`}
      </p>

      {session ? (
        <Button danger type="primary" size="small" shape="round" onClick={() => void stop()}>
          Stop session
        </Button>
      ) : (
        <div className="flex gap-2">
          <Input
            size="small"
            placeholder="What are you working on?"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            onPressEnter={() => {
              void start({ label })
              setLabel('')
            }}
          />
          <Button
            type="primary"
            size="small"
            shape="round"
            onClick={() => {
              void start({ label })
              setLabel('')
            }}
          >
            Start
          </Button>
        </div>
      )}
    </div>
  )
}

/**
 * The revision panel.
 *
 * Topped with the fanned cards and footed with the actual interval ladder, so
 * the space earns its keep: the footer tells you how spacing works rather than
 * padding the card out.
 */
function RevisionCard({ due, intervals }: { due: number; intervals: number[] }) {
  return (
    <div className="card flex flex-col overflow-hidden p-4" data-tone="lav">
      <div className="card-label mb-1 flex items-center gap-2">
        <RotateCcw size={13} /> Revision due
      </div>

      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-[36px] font-light leading-none">{due}</div>
          <p className="mt-1.5 text-[11.5px] text-muted">
            {due ? 'items waiting for review' : 'nothing due — nicely kept up'}
          </p>
        </div>
        <RevisionFigure size={92} className="-mr-1 shrink-0" />
      </div>

      <div className="flex-1" />

      <div className="mt-4">
        <p className="card-label mb-1.5">Spacing ladder</p>
        <IntervalLadder intervals={intervals} />
      </div>

      <Link href="/app/revision" className="mt-3">
        <Button size="small" shape="round" block disabled={due === 0}>
          Start reviewing <ArrowRight size={12} className="ml-0.5 inline" />
        </Button>
      </Link>
    </div>
  )
}

/* ------------------------------------------------------------ quick add */

const PRIORITY_OPTIONS: { value: Priority; label: string }[] = [
  { value: 'urgent', label: 'Urgent' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
]

function QuickAdd({
  date,
  categories,
  compact = false,
}: {
  date: string
  categories: TaskCategory[]
  compact?: boolean
}) {
  const ordered = sortCategories(categories.filter((c) => !c.archived))
  const [title, setTitle] = useState('')
  const [categoryId, setCategoryId] = useState<string | undefined>()
  const [priority, setPriority] = useState<Priority>('medium')
  const [saving, setSaving] = useState(false)
  const toast = useToast()

  async function add() {
    const t = title.trim()
    // `saving` guards the Enter-then-click double submit.
    if (!t || saving) return
    setSaving(true)
    try {
      await createTask({
        title: t,
        categoryId: categoryId ?? ordered[0]?.id ?? '',
        status: 'todo',
        priority,
        horizon: 'daily',
        scheduledDate: date,
      })
      setTitle('')
      toast.success(`Added "${t}"`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={`flex flex-wrap gap-2 ${compact ? 'mt-3' : ''}`}>
      <Input
        placeholder="Add a task for today…"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onPressEnter={add}
        className="!min-w-[180px] !flex-1"
      />
      <Select
        value={categoryId ?? ordered[0]?.id}
        onChange={setCategoryId}
        options={ordered.map((c) => ({ value: c.id, label: c.name }))}
        style={{ width: 132 }}
        placeholder="Category"
      />
      <Select
        value={priority}
        onChange={setPriority}
        options={PRIORITY_OPTIONS}
        style={{ width: 104 }}
      />
      <Button
        type="primary"
        icon={<Plus size={14} />}
        onClick={add}
        loading={saving}
        disabled={!title.trim()}
      >
        Add
      </Button>
    </div>
  )
}

function QuickAddEmpty({ date, categories }: { date: string; categories: TaskCategory[] }) {
  return (
    <div className="py-2">
      <div className="mb-4 flex items-center gap-4">
        <TasksFigure size={84} className="shrink-0" />
        <div>
          <p className="text-[13.5px] font-medium">Nothing scheduled yet</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-muted">
            <CalendarClock size={13} />
            Add the first thing you want to get done today.
          </p>
        </div>
      </div>
      <QuickAdd date={date} categories={categories} />
    </div>
  )
}
