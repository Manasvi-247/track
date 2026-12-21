'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Button, Segmented, Skeleton, Space, Tooltip } from 'antd'
import { CalendarDays, ChevronLeft, ChevronRight, Timer } from 'lucide-react'
import { Page } from '@/components/AppShell'
import { CalendarFigure } from '@/components/figures/Figures'
import { SkeletonLine } from '@/components/Skeletons'
import { TaskDetail } from '@/components/tasks/TaskDetail'
import {
  useFocusSessions,
  useSettings,
  useTaskCategories,
  useTaskCompletions,
  useTasks,
  useTrackerEntries,
  useWorlds,
  useTablesLoaded,
} from '@/hooks/useData'
import { dayProgress, type DayProgress } from '@/domain/worlds'
import {
  dayVerdict,
  layoutDay,
  visibleHours,
  weekDays,
  type CalendarDay,
} from '@/domain/calendar'
import { resolveCategory, categoryMap, TONE_VAR } from '@/domain/categories'
import { tasksForDate } from '@/domain/today'
import { addDaysISO, formatMinutes, fromISODate, prettyDate, today } from '@/lib/date'
import { format } from 'date-fns'
import type { ISODate, World } from '@/lib/types'

/** A world's plan for one date, as shown in the calendar's all-day band. */
interface PlanChip {
  world: World
  progress: DayProgress
}

const LOAD_TEXT = { light: 'Light', heavy: 'Heavy', revision: 'Revision' } as const

type View = 'day' | 'week'

/** Pixels per minute — tall enough to read a 20-minute block. */
const PPM = 1.1

/**
 * Calendar.
 *
 * Plan on the left of each day, what actually happened on the right. Overlaying
 * the two would hide exactly the thing worth seeing: where the day you intended
 * and the day you had diverged.
 */
export default function CalendarPage() {
  const settings = useSettings()
  const tasks = useTasks()
  const sessions = useFocusSessions()
  const completions = useTaskCompletions()
  const categories = useTaskCategories()
  const worlds = useWorlds()
  const entries = useTrackerEntries()
  const loaded = useTablesLoaded(
    'tasks',
    'focusSessions',
    'taskCompletions',
    'taskCategories',
    'worlds',
    'trackerEntries',
  )

  const todayIso = today(settings.dayStartHour)
  const [view, setView] = useState<View>('week')
  const [anchor, setAnchor] = useState<ISODate>(todayIso)
  const [openTaskId, setOpenTaskId] = useState<string | null>(null)

  const catMap = useMemo(() => categoryMap(categories), [categories])
  const openTask = tasks.find((t) => t.id === openTaskId) ?? null

  const dates = view === 'day' ? [anchor] : weekDays(anchor)
  const days = useMemo(
    () => dates.map((d) => layoutDay(d, tasks, sessions, settings.dayStartHour)),
    [dates.join(), tasks, sessions, settings.dayStartHour],
  )
  // Plan days have no time of day, so they sit in the all-day band like untimed tasks.
  const plans = useMemo(() => {
    const byDate = new Map<ISODate, PlanChip[]>()
    for (const world of worlds) {
      if (world.archived) continue
      for (const progress of dayProgress(world, entries, todayIso)) {
        const list = byDate.get(progress.day.date) ?? []
        list.push({ world, progress })
        byDate.set(progress.day.date, list)
      }
    }
    return byDate
  }, [worlds, entries, todayIso])
  const anyPlans = dates.some((d) => plans.has(d))

  const { from, to } = visibleHours(days)
  const hours = Array.from({ length: to - from }, (_, i) => from + i)
  const gridHeight = (to - from) * 60 * PPM

  const step = view === 'day' ? 1 : 7
  const label =
    view === 'day'
      ? prettyDate(anchor)
      : `${format(fromISODate(days[0].date), 'd MMM')} – ${format(fromISODate(days[days.length - 1].date), 'd MMM')}`

  const totals = days.reduce(
    (acc, d) => ({
      planned: acc.planned + d.plannedMinutes,
      logged: acc.logged + d.loggedMinutes,
    }),
    { planned: 0, logged: 0 },
  )

  return (
    <Page
      title="Calendar"
      subtitle="What you planned, against what you actually did"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={view}
            onChange={(v) => setView(v as View)}
            options={[
              { label: 'Day', value: 'day' },
              { label: 'Week', value: 'week' },
            ]}
          />
          <Space.Compact>
            <Button
              icon={<ChevronLeft size={14} />}
              aria-label="Previous"
              onClick={() => setAnchor(addDaysISO(anchor, -step))}
            />
            <Button onClick={() => setAnchor(todayIso)}>Today</Button>
            <Button
              icon={<ChevronRight size={14} />}
              aria-label="Next"
              onClick={() => setAnchor(addDaysISO(anchor, step))}
            />
          </Space.Compact>
        </div>
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <span className="text-[15px] font-semibold">{label}</span>
        <span className="flex-1" />
        {loaded ? (
          <>
            <span className="chip bg-primary-soft text-primary-soft-fg">
              <CalendarDays size={11} /> {formatMinutes(totals.planned)} planned
            </span>
            <span className="chip bg-success-soft text-success-soft-fg">
              <Timer size={11} /> {formatMinutes(totals.logged)} logged
            </span>
          </>
        ) : (
          <>
            <Skeleton.Button active size="small" shape="round" style={{ width: 96, minWidth: 0 }} />
            <Skeleton.Button active size="small" shape="round" style={{ width: 96, minWidth: 0 }} />
          </>
        )}
      </div>

      {!loaded ? (
        <CalendarSkeleton columns={dates.length} height={gridHeight + 64} />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <div className="flex" style={{ minWidth: view === 'week' ? 860 : 420 }}>
              {/* hour ruler */}
              <div className="w-[52px] shrink-0 border-r border-border bg-surface-2">
                <div className="h-[64px] border-b border-border" />
                <div className="relative" style={{ height: gridHeight }}>
                  {hours.map((h, i) => (
                    <div
                      key={h}
                      className="tnum absolute right-2 text-[10.5px] text-muted"
                      style={{ top: i * 60 * PPM - 6 }}
                    >
                      {String(h).padStart(2, '0')}:00
                    </div>
                  ))}
                </div>
              </div>

              {days.map((day) => (
                <DayColumn
                  key={day.date}
                  day={day}
                  isToday={day.date === todayIso}
                  from={from}
                  hours={hours}
                  gridHeight={gridHeight}
                  catMap={catMap}
                  completions={completions}
                  tasks={tasks}
                  onOpenTask={setOpenTaskId}
                  plans={plans.get(day.date) ?? []}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {loaded && totals.planned === 0 && totals.logged === 0 && !anyPlans && (
        <div className="card mt-4 flex flex-col items-center gap-3 py-12 text-center" data-tone="blue">
          <CalendarFigure size={100} />
          <p className="text-[14px] font-medium">Nothing on this week</p>
          <p className="max-w-[48ch] text-[13px] text-muted">
            Give a task a time on the Tasks page and it appears here. Focus sessions land on the
            right of each day on their own, so you can see the plan against the reality.
          </p>
        </div>
      )}

      <TaskDetail
        task={openTask}
        categories={categories}
        open={!!openTask}
        onClose={() => setOpenTaskId(null)}
      />
    </Page>
  )
}

/** The week grid's outline, with a few blocks standing in for the day's plan. */
function CalendarSkeleton({ columns, height }: { columns: number; height: number }) {
  return (
    <div className="card flex overflow-hidden" style={{ height }} aria-busy aria-label="Loading">
      <div className="w-[52px] shrink-0 border-r border-border bg-surface-2" />
      {Array.from({ length: columns }, (_, i) => (
        <div key={i} className="flex min-w-0 flex-1 flex-col gap-3 border-r border-border p-2 last:border-r-0">
          <SkeletonLine width="60%" height={12} />
          <SkeletonLine width="40%" height={10} />
          <div style={{ marginTop: 24 + ((i * 37) % 80) }}>
            <SkeletonLine width="100%" height={44} />
          </div>
          {i % 2 === 0 && <SkeletonLine width="100%" height={28} />}
        </div>
      ))}
    </div>
  )
}

function DayColumn({
  day,
  isToday,
  from,
  hours,
  gridHeight,
  catMap,
  completions,
  tasks,
  onOpenTask,
  plans,
}: {
  day: CalendarDay
  plans: PlanChip[]
  isToday: boolean
  from: number
  hours: number[]
  gridHeight: number
  catMap: ReturnType<typeof categoryMap>
  completions: ReturnType<typeof useTaskCompletions>
  tasks: ReturnType<typeof useTasks>
  onOpenTask: (id: string) => void
}) {
  // Completion state comes from the occurrence, not the task.
  const statuses = useMemo(
    () => new Map(tasksForDate(tasks, completions, day.date).map((e) => [e.task.id, e.status])),
    [tasks, completions, day.date],
  )

  const offset = (minutes: number) => (minutes - from * 60) * PPM

  return (
    <div className="min-w-0 flex-1 border-r border-border last:border-r-0">
      <div
        className={`flex h-[64px] flex-col justify-center border-b border-border px-2 ${
          isToday ? 'bg-primary-soft' : ''
        }`}
      >
        <div className="flex items-baseline gap-1.5">
          <span className={`text-[12px] font-semibold ${isToday ? 'text-primary-soft-fg' : ''}`}>
            {format(fromISODate(day.date), 'EEE')}
          </span>
          <span className="tnum text-[15px] font-semibold">
            {format(fromISODate(day.date), 'd')}
          </span>
        </div>
        <Tooltip title={dayVerdict(day)}>
          <div className="mt-0.5 flex items-center gap-1 text-[10px] text-muted">
            <span className="tnum">{day.plannedMinutes}m</span>
            <span className="opacity-50">/</span>
            <span className="tnum font-medium text-success-soft-fg">{day.loggedMinutes}m</span>
          </div>
        </Tooltip>
      </div>

      {plans.length > 0 && (
        <div className="flex flex-col gap-1 border-b border-border p-1.5">
          {plans.map(({ world, progress }) => (
            <Link
              key={world.id}
              href={`/app/worlds/${world.id}?day=${day.date}`}
              target="_blank"
              rel="noopener"
              title={`${world.name}: ${progress.day.topic}`}
              className="block min-w-0 rounded-md border-l-[3px] bg-surface-2 px-1.5 py-1 text-[11px] leading-tight hover:bg-primary-soft"
              style={{ borderLeftColor: TONE_VAR[world.tone] }}
            >
              <span className="block truncate font-medium">{progress.day.topic}</span>
              <span className="tnum block text-[10px] text-muted">
                {progress.total > 0
                  ? `${progress.solved}/${progress.total} solved`
                  : LOAD_TEXT[progress.day.load]}
                {progress.done && progress.total > 0 ? ' ✓' : ''}
              </span>
            </Link>
          ))}
        </div>
      )}

      {day.untimed.length > 0 && (
        <div className="flex flex-wrap gap-1 border-b border-border bg-surface-2/60 p-1.5">
          {day.untimed.slice(0, 3).map((t) => {
            const cat = resolveCategory(catMap, t.categoryId)
            const done = statuses.get(t.id) === 'done'
            return (
              <button
                key={t.id}
                onClick={() => onOpenTask(t.id)}
                title={t.title}
                className={`max-w-full truncate rounded px-1.5 py-0.5 text-[10px] ${done ? 'line-through opacity-60' : ''}`}
                style={{
                  background: `color-mix(in srgb, ${TONE_VAR[cat.tone]} 26%, transparent)`,
                }}
              >
                {t.title}
              </button>
            )
          })}
          {day.untimed.length > 3 && (
            <span className="px-1 text-[10px] text-muted">+{day.untimed.length - 3}</span>
          )}
        </div>
      )}

      <div className="relative" style={{ height: gridHeight }}>
        {hours.map((h, i) => (
          <div
            key={h}
            className="absolute inset-x-0 border-t border-border"
            style={{ top: i * 60 * PPM }}
          />
        ))}

        {/* Left lane: the plan. Right lane: what happened. */}
        {day.timed.map(({ task, start, duration }) => {
          const cat = resolveCategory(catMap, task.categoryId)
          const done = statuses.get(task.id) === 'done'
          return (
            <Tooltip key={task.id} title={`${task.title} · ${cat.name}`}>
              <button
                onClick={() => onOpenTask(task.id)}
                className={`absolute left-1 overflow-hidden rounded-[6px] border px-1.5 py-1 text-left text-[10px] leading-tight ${
                  done ? 'opacity-60' : ''
                }`}
                style={{
                  top: offset(start),
                  height: Math.max(18, duration * PPM - 2),
                  width: 'calc(50% - 6px)',
                  background: `color-mix(in srgb, ${TONE_VAR[cat.tone]} 22%, var(--surface))`,
                  borderColor: `color-mix(in srgb, ${TONE_VAR[cat.tone]} 55%, transparent)`,
                }}
              >
                <span className={`block truncate ${done ? 'line-through' : 'font-medium'}`}>
                  {task.title}
                </span>
                {task.scheduledTime && (
                  <span className="tnum block text-[9px] opacity-70">{task.scheduledTime}</span>
                )}
              </button>
            </Tooltip>
          )
        })}

        {day.sessions.map(({ session, start, duration }) => (
          <Tooltip
            key={session.id}
            title={`${session.label ?? 'Focus'} · ${formatMinutes(session.durationSec / 60)}`}
          >
            <div
              className="absolute right-1 overflow-hidden rounded-[6px] border px-1.5 py-1 text-[10px] leading-tight"
              style={{
                top: offset(start),
                height: Math.max(16, duration * PPM - 2),
                width: 'calc(50% - 6px)',
                background: 'color-mix(in srgb, var(--success) 26%, var(--surface))',
                borderColor: 'color-mix(in srgb, var(--success) 60%, transparent)',
              }}
            >
              <span className="block truncate font-medium">{session.label ?? 'Focus'}</span>
              <span className="tnum block text-[9px] opacity-70">
                {Math.round(session.durationSec / 60)}m
              </span>
            </div>
          </Tooltip>
        ))}
      </div>
    </div>
  )
}
