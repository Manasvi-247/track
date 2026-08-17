'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Button, Empty, Input, Progress, Select, Tooltip } from 'antd'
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
import { StreakHeatmap } from '@/components/StreakHeatmap'
import { TaskRow } from '@/components/TaskRow'
import {
  useDayMarks,
  useFocusSessions,
  useGoals,
  useNotices,
  useRevisionItems,
  useSettings,
  useTaskCompletions,
  useTasks,
  useTrackerEntries,
  useXpEvents,
} from '@/hooks/useData'
import { repo } from '@/lib/repo'
import { useTimer } from '@/store/timer'
import { formatClock, formatMinutes, instantToISODate, prettyDate, today } from '@/lib/date'
import { buildDayActivity, computeStreaks, excusedDates } from '@/domain/streaks'
import { levelFromXp, totalXp } from '@/domain/xp'
import { computeGoalProgress, PACE_LABEL } from '@/domain/goals'
import { dueCount } from '@/domain/revision'
import { findDayMark, tasksForDate, toggleDayMark } from '@/domain/today'
import { DAY_MARK_LABELS, type Priority, type TaskType } from '@/lib/types'
import { NoticeStrip } from '@/components/NoticeStrip'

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

  return (
    <Page
      title={greeting()}
      subtitle={prettyDate(date)}
      actions={
        <div className="flex items-center gap-2">
          <OfficeDayButton
            marked={!!mark}
            label={mark ? DAY_MARK_LABELS[mark.kind] : 'Mark office day'}
            onToggle={() => toggleDayMark(dayMarks, date, 'office')}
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

      <NoticeStrip notices={notices} today={date} />

      <div className="grid gap-4 lg:grid-cols-3">
        <TimerCard minutes={todayMinutes} sessions={sessionsToday} />

        <div className="card p-4 lg:col-span-2">
          <div className="card-label mb-2 flex items-center gap-2">
            Today
            <span className="flex-1" />
            <span className="chip bg-primary-soft text-primary">
              {done} of {dayTasks.length || 0} done
            </span>
          </div>

          {dayTasks.length === 0 ? (
            <QuickAddEmpty date={date} />
          ) : (
            <>
              <div className="-mx-1">
                {dayTasks.map((entry) => (
                  <TaskRow key={entry.task.id} entry={entry} date={date} />
                ))}
              </div>
              <QuickAdd date={date} compact />
            </>
          )}
        </div>

        <SummaryCard
          icon={<RotateCcw size={15} />}
          tone="info"
          label="Revision due"
          value={revisionDue}
          hint={revisionDue ? 'items waiting for review' : 'nothing due — nicely kept up'}
          href="/app/revision"
          cta="Start reviewing"
        />

        <div className="card p-4 lg:col-span-2">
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

        <div className="card p-4 lg:col-span-3">
          <div className="card-label mb-3 flex items-center gap-2">
            Goals
            <span className="flex-1" />
            <Link href="/app/goals" className="text-[11px] font-medium text-primary hover:underline">
              All goals →
            </Link>
          </div>

          {activeGoals.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                <span className="text-[13px] text-muted">
                  No active goals. Set one and the dashboard tracks your pace against it.
                </span>
              }
            >
              <Link href="/app/goals">
                <Button type="primary" size="small" shape="round">
                  Create a goal
                </Button>
              </Link>
            </Empty>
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
    </Page>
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
    <div
      className="card p-4"
      style={{ backgroundImage: 'linear-gradient(150deg, var(--info-soft), var(--surface) 72%)' }}
    >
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

function SummaryCard({
  icon,
  label,
  value,
  hint,
  href,
  cta,
}: {
  icon: React.ReactNode
  tone: 'info' | 'success'
  label: string
  value: number
  hint: string
  href: string
  cta: string
}) {
  return (
    <div className="card flex flex-col p-4">
      <div className="card-label mb-2 flex items-center gap-2">
        {icon} {label}
      </div>
      <div className="text-[32px] font-light leading-none">{value}</div>
      <p className="mb-3 mt-1.5 flex-1 text-[11.5px] text-muted">{hint}</p>
      <Link href={href}>
        <Button size="small" shape="round" disabled={value === 0}>
          {cta} <ArrowRight size={12} className="ml-0.5 inline" />
        </Button>
      </Link>
    </div>
  )
}

/* ------------------------------------------------------------ quick add */

const TYPE_OPTIONS: { value: TaskType; label: string }[] = [
  { value: 'dsa', label: 'DSA' },
  { value: 'reading', label: 'Reading' },
  { value: 'homework', label: 'Homework' },
  { value: 'essay', label: 'Essay' },
  { value: 'exam-prep', label: 'Exam prep' },
  { value: 'project', label: 'Project' },
  { value: 'other', label: 'Other' },
]

const PRIORITY_OPTIONS: { value: Priority; label: string }[] = [
  { value: 'urgent', label: 'Urgent' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
]

function QuickAdd({ date, compact = false }: { date: string; compact?: boolean }) {
  const [title, setTitle] = useState('')
  const [type, setType] = useState<TaskType>('dsa')
  const [priority, setPriority] = useState<Priority>('medium')

  async function add() {
    const t = title.trim()
    if (!t) return
    await repo.tasks.create({
      title: t,
      type,
      status: 'todo',
      priority,
      horizon: 'daily',
      scheduledDate: date,
    })
    setTitle('')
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
      <Select value={type} onChange={setType} options={TYPE_OPTIONS} style={{ width: 118 }} />
      <Select
        value={priority}
        onChange={setPriority}
        options={PRIORITY_OPTIONS}
        style={{ width: 104 }}
      />
      <Button type="primary" icon={<Plus size={14} />} onClick={add} disabled={!title.trim()}>
        Add
      </Button>
    </div>
  )
}

function QuickAddEmpty({ date }: { date: string }) {
  return (
    <div className="py-2">
      <div className="mb-3 flex items-center gap-2 text-[13px] text-muted">
        <CalendarClock size={15} />
        Nothing scheduled for today. Add the first thing you want to get done.
      </div>
      <QuickAdd date={date} />
    </div>
  )
}
