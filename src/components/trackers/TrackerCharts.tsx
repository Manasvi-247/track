'use client'

import { PieChart as PieChartIcon } from 'lucide-react'
import {
  Bar,
  BarChart,
  Cell,
  CartesianGrid,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  breakdownFor,
  CHART_COLORS,
  deriveCharts,
  hasOnlyRhythm,
  summarise,
  weeklySeries,
  type ChartSpec,
} from '@/domain/trackers'
import type { Tracker, TrackerEntry } from '@/lib/types'

/** Dark rounded pill, matching the tooltip treatment used on the landing page. */
function PillTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean
  payload?: { value?: number; name?: string }[]
  label?: string
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg bg-foreground px-2.5 py-1 text-[11px] font-semibold text-background shadow-lg">
      {label && <span className="mr-1.5 opacity-70">{label}</span>}
      {payload[0].name && payload[0].name !== 'value' && (
        <span className="mr-1.5 opacity-70">{payload[0].name}</span>
      )}
      {payload[0].value}
    </div>
  )
}

const axis = { tickLine: false, axisLine: false, tick: { fill: 'var(--muted)', fontSize: 11 } }

/**
 * Charts for a tracker.
 *
 * The set is derived from the column types rather than configured, so a
 * tracker starts producing insight the moment it has rows — no chart-building
 * step between logging data and learning something from it.
 */
export function TrackerCharts({
  tracker,
  entries,
}: {
  tracker: Tracker
  entries: TrackerEntry[]
}) {
  const specs = deriveCharts(tracker)
  const summaries = summarise(tracker, entries)

  if (entries.length === 0) return null

  return (
    <div className="mt-4 space-y-4">
      {summaries.length > 0 && (
        <div className="flex flex-wrap gap-2.5">
          {summaries.map((s, i) => (
            <div
              key={s.column.id}
              className="min-w-[120px] flex-1 rounded-[12px] px-3.5 py-2.5"
              style={{
                background: `color-mix(in srgb, ${CHART_COLORS[i % CHART_COLORS.length]} 18%, transparent)`,
              }}
            >
              <div className="text-[11px] text-muted">
                {s.column.name} · {s.aggregate}
              </div>
              <div className="mt-0.5 text-[20px] font-semibold leading-none tracking-[-0.01em]">
                {s.label}
              </div>
            </div>
          ))}
        </div>
      )}

      {hasOnlyRhythm(tracker) && (
        <div className="card flex flex-wrap items-center gap-3 p-4" data-tone="yellow">
          <PieChartIcon size={18} className="shrink-0 text-warn-soft-fg" />
          <p className="min-w-0 flex-1 text-[12.5px]">
            <b className="font-semibold">Want a breakdown donut?</b>{' '}
            <span className="text-muted">
              Charts follow your columns. Add a <b className="font-medium">Choice</b> column
              (like Difficulty) for a donut, a <b className="font-medium">Tickbox</b> for a
              done-versus-not split, or give a <b className="font-medium">Number</b> column a sum
              or average for a weekly trend.
            </span>
          </p>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {specs.map((spec, i) => (
          <ChartCard
            key={spec.id}
            spec={spec}
            tracker={tracker}
            entries={entries}
            color={CHART_COLORS[i % CHART_COLORS.length]}
          />
        ))}
      </div>
    </div>
  )
}

function ChartCard({
  spec,
  tracker,
  entries,
  color,
}: {
  spec: ChartSpec
  tracker: Tracker
  entries: TrackerEntry[]
  color: string
}) {
  /*
   * A breakdown gets a legend beside the ring rather than labels on the
   * slices. At this size slice labels collide and clip, and the legend can
   * carry the exact count and share — which is what the chart is for.
   */
  if (spec.kind === 'select-breakdown') {
    const column = tracker.columns.find((c) => c.id === spec.columnId)
    const slices = column ? breakdownFor(column, entries) : []
    const total = slices.reduce((n, s) => n + s.value, 0)

    return (
      <div className="card p-4">
        <p className="card-label mb-3">{spec.title}</p>
        <div className="flex flex-wrap items-center gap-4">
          {/* The hole is the obvious place for the total, and a thicker ring
              at this size reads as a chart rather than a coloured hairline. */}
          <div className="relative h-[200px] w-[200px] shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={slices}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={58}
                  outerRadius={95}
                  paddingAngle={3}
                  cornerRadius={5}
                  stroke="var(--surface)"
                  strokeWidth={2}
                  isAnimationActive={false}
                >
                  {slices.map((s, idx) => (
                    <Cell key={s.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip content={<PillTooltip />} />
              </PieChart>
            </ResponsiveContainer>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="tnum text-[28px] font-semibold leading-none tracking-[-0.02em]">
                {total}
              </span>
              <span className="mt-1 text-[10.5px] uppercase tracking-[0.08em] text-muted">
                {total === 1 ? 'entry' : 'entries'}
              </span>
            </div>
          </div>

          <ul className="min-w-[150px] flex-1 space-y-2">
            {slices.map((s, idx) => {
              const pct = total ? Math.round((s.value / total) * 100) : 0
              const tone = CHART_COLORS[idx % CHART_COLORS.length]
              return (
                <li key={s.name} className="text-[12px]">
                  <div className="mb-1 flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ background: tone }}
                    />
                    <span className="min-w-0 flex-1 truncate font-medium">{s.name}</span>
                    <span className="tnum font-semibold">{s.value}</span>
                    <span className="tnum w-[34px] text-right text-muted">{pct}%</span>
                  </div>
                  {/* A bar under each row gives the comparison the ring can
                      only approximate once slices get close in size. */}
                  <div className="h-[5px] overflow-hidden rounded-full bg-surface-2">
                    <div
                      className="h-full rounded-full transition-[width] duration-500"
                      style={{ width: `${pct}%`, background: tone }}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    )
  }

  return (
    <div className="card p-4">
      <p className="card-label mb-3">{spec.title}</p>
      <div className="h-[180px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          {spec.kind === 'numeric-over-time' ? (
            <LineChart
              data={weeklySeries(entries, (e) => {
                const v = e.values[spec.columnId!]
                return typeof v === 'number' ? v : 0
              })}
              margin={{ top: 6, right: 8, left: -24, bottom: 0 }}
            >
              <CartesianGrid stroke="var(--border)" strokeDasharray="4 6" vertical={false} />
              <XAxis dataKey="label" {...axis} dy={6} />
              <YAxis {...axis} width={40} />
              <Tooltip content={<PillTooltip />} cursor={{ stroke: 'var(--border)' }} />
              <Line
                type="monotone"
                dataKey="value"
                stroke={color}
                strokeWidth={3}
                dot={{ r: 3, fill: color, strokeWidth: 0 }}
                activeDot={{ r: 5, stroke: 'var(--surface)', strokeWidth: 3 }}
              />
            </LineChart>
          ) : (
            <BarChart
              data={weeklySeries(entries, () => 1)}
              margin={{ top: 6, right: 8, left: -24, bottom: 0 }}
            >
              <CartesianGrid stroke="var(--border)" strokeDasharray="4 6" vertical={false} />
              <XAxis dataKey="label" {...axis} dy={6} />
              <YAxis {...axis} width={40} allowDecimals={false} />
              <Tooltip content={<PillTooltip />} cursor={{ fill: 'var(--surface-2)' }} />
              <Bar dataKey="value" fill={color} radius={[6, 6, 3, 3]} maxBarSize={38} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  )
}
