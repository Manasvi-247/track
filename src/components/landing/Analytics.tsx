'use client'

import { useState } from 'react'
import { Segmented } from 'antd'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Reveal } from './Reveal'

/**
 * Insights section.
 *
 * Charts are the product here, so they get real design attention: smooth
 * curves, one saturated hue per series, a dark tooltip pill, and faint dashed
 * gridlines that stay out of the data's way.
 */
export function Analytics() {
  return (
    <section id="insights" className="mx-auto max-w-[1120px] px-5 py-24">
      <Reveal>
        <h2 className="display mx-auto max-w-[16ch] text-center text-[34px] md:text-[54px]">
          See where your hours <em className="not-italic text-primary-soft-fg">actually</em> go
        </h2>
      </Reveal>
      <Reveal delay={0.08}>
        <p className="mx-auto mt-5 max-w-[52ch] text-center text-[15px] text-muted">
          Every session, every solved problem and every missed day rolls up into charts that tell
          you the truth — not just the days you felt productive.
        </p>
      </Reveal>

      <Reveal delay={0.14}>
        <div className="mt-12 grid gap-4 lg:grid-cols-2">
          <FocusChart />
          <MomentumPanel />
        </div>
      </Reveal>
    </section>
  )
}

/** Dark rounded pill, matching the reference's tooltip treatment. */
function PillTooltip({
  active,
  payload,
  suffix = '',
}: {
  active?: boolean
  payload?: { value?: number }[]
  suffix?: string
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-full bg-foreground px-2.5 py-1 text-[11px] font-semibold text-background shadow-lg">
      {payload[0].value}
      {suffix}
    </div>
  )
}

const FOCUS_DATA = [
  { m: 'Mar', h: 26 },
  { m: 'Apr', h: 41 },
  { m: 'May', h: 33 },
  { m: 'Jun', h: 58 },
  { m: 'Jul', h: 49 },
  { m: 'Aug', h: 72 },
  { m: 'Sep', h: 64 },
  { m: 'Oct', h: 88 },
]

function FocusChart() {
  return (
    <div className="card p-5">
      <div className="mb-1 flex items-baseline gap-3">
        <h3 className="text-[17px] font-semibold tracking-[-0.01em]">Focus hours</h3>
        <span className="flex-1" />
        <span className="chip bg-success-soft text-success-soft-fg">+38% vs. last term</span>
      </div>
      <p className="mb-4 text-[12.5px] text-muted">Total logged hours per month</p>

      <div className="h-[220px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={FOCUS_DATA} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
            <defs>
              <linearGradient id="focusFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.32} />
                <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--border)" strokeDasharray="4 6" vertical={false} />
            <XAxis
              dataKey="m"
              tickLine={false}
              axisLine={false}
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
              dy={6}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
              width={44}
            />
            <Tooltip
              content={<PillTooltip suffix="h" />}
              cursor={{ stroke: 'var(--border)', strokeDasharray: '4 4' }}
            />
            <Area
              type="monotone"
              dataKey="h"
              stroke="var(--primary)"
              strokeWidth={3}
              fill="url(#focusFill)"
              dot={false}
              activeDot={{
                r: 5,
                fill: 'var(--primary)',
                stroke: 'var(--surface)',
                strokeWidth: 3,
              }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

const RANGES = ['1 week', '1 month', '3 months', '1 year'] as const
type Range = (typeof RANGES)[number]

const SERIES: Record<Range, { x: string; v: number }[]> = {
  '1 week': [
    { x: 'Mon', v: 4 },
    { x: 'Tue', v: 7 },
    { x: 'Wed', v: 3 },
    { x: 'Thu', v: 9 },
    { x: 'Fri', v: 6 },
    { x: 'Sat', v: 12 },
    { x: 'Sun', v: 8 },
  ],
  '1 month': [
    { x: 'W1', v: 21 },
    { x: 'W2', v: 34 },
    { x: 'W3', v: 28 },
    { x: 'W4', v: 46 },
  ],
  '3 months': [
    { x: 'Aug', v: 84 },
    { x: 'Sep', v: 102 },
    { x: 'Oct', v: 141 },
  ],
  '1 year': [
    { x: 'Q1', v: 180 },
    { x: 'Q2', v: 244 },
    { x: 'Q3', v: 327 },
    { x: 'Q4', v: 412 },
  ],
}

function MomentumPanel() {
  const [range, setRange] = useState<Range>('1 week')
  const data = SERIES[range]
  const peak = data.reduce((a, b) => (b.v > a.v ? b : a), data[0])

  return (
    <div className="card p-5">
      <div className="mb-4 flex items-baseline gap-3">
        <h3 className="text-[17px] font-semibold tracking-[-0.01em]">Momentum</h3>
        <span className="flex-1" />
        <Segmented
          size="small"
          value={range}
          onChange={(v) => setRange(v as Range)}
          options={RANGES as unknown as string[]}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-[150px_1fr]">
        <div className="grid content-start gap-3">
          <StatTile label="Consistency" value="+59%" tone="warn" />
          <StatTile label="Problems solved" value="+67%" tone="success" />
        </div>

        <div className="h-[186px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 14, right: 10, left: -26, bottom: 0 }}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="4 6" vertical={false} />
              <XAxis
                dataKey="x"
                tickLine={false}
                axisLine={false}
                tick={{ fill: 'var(--muted)', fontSize: 11 }}
                dy={6}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                tick={{ fill: 'var(--muted)', fontSize: 11 }}
                width={40}
              />
              <ReferenceLine
                x={peak.x}
                stroke="var(--border)"
                strokeDasharray="4 4"
                label={{
                  value: `peak ${peak.v}`,
                  position: 'top',
                  fill: 'var(--muted)',
                  fontSize: 10,
                }}
              />
              <Tooltip
                content={<PillTooltip />}
                cursor={{ stroke: 'var(--border)', strokeDasharray: '4 4' }}
              />
              <Line
                type="monotone"
                dataKey="v"
                stroke="var(--grad-g)"
                strokeWidth={3}
                dot={{ r: 3, fill: 'var(--grad-g)', strokeWidth: 0 }}
                activeDot={{ r: 5, stroke: 'var(--surface)', strokeWidth: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  )
}

function StatTile({
  label,
  value,
  tone,
}: {
  label: string
  value: string
  tone: 'warn' | 'success'
}) {
  const bg = tone === 'warn' ? 'var(--warn)' : 'var(--success)'
  const fg = tone === 'warn' ? 'var(--warn-fg)' : 'var(--success-fg)'
  return (
    <div className="rounded-[14px] px-3.5 py-3" style={{ background: bg, color: fg }}>
      <div className="text-[11px] font-semibold opacity-80">{label}</div>
      <div className="mt-1 text-[26px] font-light leading-none tracking-[-0.02em]">{value}</div>
    </div>
  )
}
