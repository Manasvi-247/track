'use client'

import { useMemo, useState } from 'react'
import { Segmented, Tooltip as AntTooltip } from 'antd'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  ComposedChart,
} from 'recharts'
import { Flame, Sparkles, Timer, Zap } from 'lucide-react'
import { Page } from '@/components/AppShell'
import { StreakHeatmap } from '@/components/StreakHeatmap'
import { CelebrateFigure } from '@/components/figures/Figures'
import {
  useBadges,
  useDayMarks,
  useDistractions,
  useFocusSessions,
  useRevisionItems,
  useSettings,
  useTaskCategories,
  useTaskCompletions,
  useTasks,
  useTrackerEntries,
  useXpEvents,
  useTablesLoaded,
} from '@/hooks/useData'
import { CardSkeleton } from '@/components/Skeletons'
import { useBadgeAwards } from '@/hooks/useBadgeAwards'
import {
  completionsByCategory,
  dailySeries,
  distractionsByReason,
  focusByHour,
  goldenHour,
  headline,
  rangeBounds,
  RANGES,
  rollingAverage,
  weeklySummary,
  type RangeKey,
} from '@/domain/insights'
import { buildDayActivity, computeStreaks, excusedDates } from '@/domain/streaks'
import { levelFromXp, totalXp } from '@/domain/xp'
import { BADGES, badgeByKey } from '@/domain/badges'
import { CHART_COLORS } from '@/domain/trackers'
import { formatMinutes, today } from '@/lib/date'

const axis = { tickLine: false, axisLine: false, tick: { fill: 'var(--muted)', fontSize: 11 } }

function PillTooltip({
  active,
  payload,
  label,
  suffix = '',
}: {
  active?: boolean
  payload?: { value?: number; name?: string; color?: string }[]
  label?: string
  suffix?: string
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg bg-foreground px-2.5 py-1.5 text-[11px] font-semibold text-background shadow-lg">
      {label && <div className="mb-0.5 opacity-70">{label}</div>}
      {payload.map((p, i) => (
        <div key={i}>
          {p.name && p.name !== 'value' ? `${p.name}: ` : ''}
          {p.value}
          {suffix}
        </div>
      ))}
    </div>
  )
}

/**
 * Insights.
 *
 * Answers the questions the dashboard is too small for: when do I actually
 * work, what pulls me away, and is any of this trending anywhere. Every chart
 * is bounded by the window selector, so nothing on screen is drawn from data
 * the axis does not cover.
 */
export default function InsightsPage() {
  const settings = useSettings()
  const sessions = useFocusSessions()
  const completions = useTaskCompletions()
  const distractions = useDistractions()
  const tasks = useTasks()
  const categories = useTaskCategories()
  const dayMarks = useDayMarks()
  const xpEvents = useXpEvents()
  const badges = useBadges()
  const revisionItems = useRevisionItems()
  const trackerEntries = useTrackerEntries()
  const loaded = useTablesLoaded(
    'focusSessions',
    'taskCompletions',
    'distractions',
    'tasks',
    'taskCategories',
    'dayMarks',
    'xpEvents',
    'badges',
    'revisionItems',
    'trackerEntries',
  )

  const [range, setRange] = useState<RangeKey>('30d')
  const date = today(settings.dayStartHour)
  const { from, to } = rangeBounds(range, date)

  const points = useMemo(
    () => dailySeries(sessions, completions, from, to, settings.dayStartHour),
    [sessions, completions, from, to, settings.dayStartHour],
  )
  const avg = useMemo(() => rollingAverage(points, 7), [points])
  const merged = points.map((p, i) => ({ ...p, avg: avg[i]?.avg ?? 0 }))

  const hours = useMemo(() => focusByHour(sessions, from, to), [sessions, from, to])
  const peak = goldenHour(hours)
  const weeks = useMemo(() => weeklySummary(points), [points])
  const reasons = useMemo(() => distractionsByReason(distractions, from, to), [distractions, from, to])
  const byCategory = useMemo(
    () => completionsByCategory(completions, tasks, categories, from, to),
    [completions, tasks, categories, from, to],
  )
  const stats = useMemo(
    () => headline(points, sessions, distractions, from, to, settings.dayStartHour),
    [points, sessions, distractions, from, to, settings.dayStartHour],
  )

  const activity = useMemo(
    () => buildDayActivity(sessions, completions, settings.dayStartHour),
    [sessions, completions, settings.dayStartHour],
  )
  const excused = useMemo(() => excusedDates(dayMarks), [dayMarks])
  const streak = computeStreaks(activity, settings.streakMinMinutes, settings.dayStartHour, excused)
  const level = levelFromXp(totalXp(xpEvents))

  const totalFocusMinutes = sessions.reduce(
    (n, s) => n + (s.endedAt ? s.durationSec / 60 : 0),
    0,
  )
  const badgeCtx = useMemo(
    () => ({
      sessions,
      completions,
      trackerEntries,
      revisionItems,
      activity,
      currentStreak: streak.current,
      longestStreak: streak.longest,
      totalFocusMinutes,
    }),
    [sessions, completions, trackerEntries, revisionItems, activity, streak.current, streak.longest, totalFocusMinutes],
  )
  const earnedKeys = badges.map((b) => b.key)
  // Held until every table is in: judged against half-loaded data, a badge
  // already earned looks unearned and would be granted a second time.
  useBadgeAwards(badgeCtx, earnedKeys, loaded && sessions.length + completions.length > 0)

  const nothingYet = stats.totalMinutes === 0 && stats.totalCompletions === 0

  return (
    <Page
      title="Insights"
      subtitle="When you actually work, and what pulls you away"
      actions={
        <Segmented
          value={range}
          onChange={(v) => setRange(v as RangeKey)}
          options={RANGES.map((r) => ({ label: r.label, value: r.key }))}
        />
      }
    >
      {!loaded ? (
        <div className="space-y-4" aria-busy aria-label="Loading">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <CardSkeleton key={i} rows={1} />
            ))}
          </div>
          <CardSkeleton rows={6} height={280} />
          <div className="grid gap-4 lg:grid-cols-2">
            <CardSkeleton rows={4} />
            <CardSkeleton rows={4} />
          </div>
        </div>
      ) : nothingYet ? (
        <div className="card flex flex-col items-center gap-3 py-16 text-center" data-tone="blue">
          <CelebrateFigure size={104} />
          <p className="text-[15px] font-medium">Nothing logged in this window</p>
          <p className="max-w-[46ch] text-[13px] text-muted">
            Run the focus timer or tick off a task and the charts fill in from there. Try a wider
            range if you have been away.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              icon={<Timer size={14} />}
              label="Focused"
              value={formatMinutes(stats.totalMinutes)}
              hint={`${stats.totalSessions} session${stats.totalSessions === 1 ? '' : 's'}`}
              tone="var(--primary)"
            />
            <Stat
              icon={<Sparkles size={14} />}
              label="Per active day"
              value={formatMinutes(stats.averageOnActiveDays)}
              hint={`${stats.activeDays} day${stats.activeDays === 1 ? '' : 's'} worked`}
              tone="var(--success)"
            />
            <Stat
              icon={<Flame size={14} />}
              label="Streak"
              value={`${streak.current}d`}
              hint={`best ${streak.longest}d · level ${level.level}`}
              tone="var(--warn)"
            />
            <Stat
              icon={<Zap size={14} />}
              label="Interruptions"
              value={String(stats.distractions)}
              hint={`${stats.distractionsPerHour} per focused hour`}
              tone="var(--pink)"
            />
          </div>

          <div className="card p-4" data-tone="blue">
            <div className="card-label mb-3 flex items-center gap-2">
              Focus per day
              <span className="flex-1" />
              <span className="chip bg-primary-soft text-primary-soft-fg">
                7-day average overlaid
              </span>
            </div>
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={merged} margin={{ top: 6, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="4 6" vertical={false} />
                  <XAxis dataKey="label" {...axis} dy={6} minTickGap={24} />
                  <YAxis {...axis} width={46} />
                  <Tooltip
                    content={<PillTooltip suffix="m" />}
                    cursor={{ fill: 'var(--surface-2)' }}
                  />
                  {/*
                    Daily minutes are noisy by nature, so they sit back as bars
                    and the trend line rides on top. Drawing both as curves let
                    the average vanish into the day-to-day scribble.
                  */}
                  <Bar
                    dataKey="minutes"
                    name="minutes"
                    fill="var(--primary)"
                    fillOpacity={0.35}
                    radius={[3, 3, 0, 0]}
                    maxBarSize={14}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="avg"
                    name="7-day avg"
                    stroke="var(--grad-p)"
                    strokeWidth={3}
                    dot={false}
                    activeDot={{ r: 4, stroke: 'var(--surface)', strokeWidth: 2 }}
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="card p-4" data-tone="yellow">
              <div className="card-label mb-3 flex items-center gap-2">
                Golden hours
                <span className="flex-1" />
                {peak && (
                  <span className="chip bg-warn text-warn-fg">
                    peaks at {peak.label}:00
                  </span>
                )}
              </div>
              <div className="h-[190px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={hours} margin={{ top: 6, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="var(--border)" strokeDasharray="4 6" vertical={false} />
                    <XAxis dataKey="label" {...axis} dy={6} interval={2} />
                    <YAxis {...axis} width={46} />
                    <Tooltip content={<PillTooltip suffix="m" />} cursor={{ fill: 'var(--surface-2)' }} />
                    <Bar
                      dataKey="minutes"
                      name="minutes"
                      radius={[5, 5, 2, 2]}
                      maxBarSize={22}
                      isAnimationActive={false}
                    >
                      {hours.map((h) => (
                        <Cell
                          key={h.hour}
                          // The peak hour is the answer to the question this
                          // chart asks, so it gets to stand out.
                          fill={peak && h.hour === peak.hour ? 'var(--warn)' : 'var(--warn-soft)'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-2 text-[11.5px] text-muted">
                {peak
                  ? `You start most of your work around ${peak.label}:00. Protect that hour.`
                  : 'Log a few sessions and your pattern shows up here.'}
              </p>
            </div>

            <div className="card p-4" data-tone="green">
              <p className="card-label mb-3">Tasks done per week</p>
              <div className="h-[190px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weeks} margin={{ top: 6, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="var(--border)" strokeDasharray="4 6" vertical={false} />
                    <XAxis dataKey="label" {...axis} dy={6} />
                    <YAxis {...axis} width={46} allowDecimals={false} />
                    <Tooltip content={<PillTooltip />} cursor={{ fill: 'var(--surface-2)' }} />
                    <Bar
                      dataKey="done"
                      name="tasks"
                      fill="var(--success)"
                      radius={[5, 5, 2, 2]}
                      maxBarSize={34}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <Breakdown
              title="What pulls you away"
              slices={reasons}
              empty="No distractions logged — either impressive focus or an unused button."
              tone="pink"
            />

            <Breakdown
              title="Work by category"
              slices={byCategory}
              empty="Complete a few tasks to see where your effort goes."
              tone="lav"
            />
          </div>

          <div className="card p-4" data-tone="green">
            <div className="card-label mb-3 flex items-center gap-2">
              <Flame size={13} /> A year of effort
              <span className="flex-1" />
              <span className="chip bg-success-soft text-success-soft-fg">
                {streak.current} day streak · best {streak.longest}
              </span>
            </div>
            <StreakHeatmap
              activity={activity}
              excused={excused}
              streakMinMinutes={settings.streakMinMinutes}
              dayStartHour={settings.dayStartHour}
            />
          </div>

          <BadgeShelf earned={earnedKeys} />
        </div>
      )}
    </Page>
  )
}

function Stat({
  icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: React.ReactNode
  label: string
  value: string
  hint: string
  tone: string
}) {
  return (
    <div
      className="rounded-card border border-border p-3.5"
      style={{ background: `color-mix(in srgb, ${tone} 14%, var(--surface))` }}
    >
      <div className="card-label flex items-center gap-1.5">
        {icon}
        {label}
      </div>
      <div className="mt-1.5 text-[24px] font-semibold leading-none tracking-[-0.02em]">
        {value}
      </div>
      <div className="mt-1 text-[11px] text-muted">{hint}</div>
    </div>
  )
}

function Breakdown({
  title,
  slices,
  empty,
  tone,
}: {
  title: string
  slices: { name: string; value: number }[]
  empty: string
  tone: 'pink' | 'lav'
}) {
  const total = slices.reduce((n, s) => n + s.value, 0)

  return (
    <div className="card p-4" data-tone={tone}>
      <p className="card-label mb-3">{title}</p>
      {slices.length === 0 ? (
        <p className="py-10 text-center text-[12.5px] text-muted">{empty}</p>
      ) : (
        <div className="flex flex-wrap items-center gap-4">
          <div className="relative h-[168px] w-[168px] shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={slices}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={48}
                  outerRadius={80}
                  paddingAngle={3}
                  cornerRadius={5}
                  stroke="var(--surface)"
                  strokeWidth={2}
                  isAnimationActive={false}
                >
                  {slices.map((s, i) => (
                    <Cell key={s.name} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip content={<PillTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="tnum text-[24px] font-semibold leading-none">{total}</span>
            </div>
          </div>

          <ul className="min-w-[130px] flex-1 space-y-2">
            {slices.slice(0, 6).map((s, i) => {
              const pct = total ? Math.round((s.value / total) * 100) : 0
              const colour = CHART_COLORS[i % CHART_COLORS.length]
              return (
                <li key={s.name} className="text-[12px]">
                  <div className="mb-1 flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ background: colour }}
                    />
                    <span className="min-w-0 flex-1 truncate">{s.name}</span>
                    <span className="tnum font-semibold">{s.value}</span>
                    <span className="tnum w-[34px] text-right text-muted">{pct}%</span>
                  </div>
                  <div className="h-[5px] overflow-hidden rounded-full bg-surface-2">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${pct}%`, background: colour }}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}

/** Every badge, earned ones lit and the rest showing what they take. */
function BadgeShelf({ earned }: { earned: string[] }) {
  const has = new Set(earned)
  return (
    <div className="card p-4" data-tone="lav">
      <div className="card-label mb-3 flex items-center gap-2">
        Badges
        <span className="flex-1" />
        <span className="chip bg-primary-soft text-primary-soft-fg">
          {earned.length} of {BADGES.length}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        {BADGES.map((b) => {
          const got = has.has(b.key)
          return (
            <AntTooltip key={b.key} title={`${b.name} — ${b.description}`}>
              <span
                className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11.5px] transition-colors ${
                  got
                    ? 'border-primary bg-primary-soft text-primary-soft-fg'
                    : 'border-border bg-surface-2 text-muted opacity-70'
                }`}
              >
                <span className={got ? '' : 'grayscale'}>{b.icon}</span>
                {b.name}
              </span>
            </AntTooltip>
          )
        })}
      </div>
      {earned.length === 0 && (
        <p className="mt-2.5 text-[11.5px] text-muted">
          {badgeByKey('first-session')?.description} — that is the first one.
        </p>
      )}
    </div>
  )
}
