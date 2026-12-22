'use client'

import { useMemo, useState } from 'react'
import { Button, InputNumber, Popconfirm, Progress, Segmented, Tooltip } from 'antd'
import { Archive, Check, Pencil, Plus, Target, Trash2, X } from 'lucide-react'
import { Page } from '@/components/AppShell'
import { GoalForm } from '@/components/goals/GoalForm'
import { GoalFigure } from '@/components/figures/Figures'
import {
  useFocusSessions,
  useGoals,
  useSettings,
  useTaskCompletions,
  useTrackerEntries,
  useTrackers,
  useTablesLoaded,
} from '@/hooks/useData'
import { CardGridSkeleton } from '@/components/Skeletons'
import { repo } from '@/lib/repo'
import { useToast } from '@/hooks/useToast'
import {
  computeGoalProgress,
  PACE_LABEL,
  requiredPerDay,
  suggestedStatus,
  type GoalContext,
} from '@/domain/goals'
import { prettyDate, today } from '@/lib/date'
import type { Goal, GoalStatus, Tracker } from '@/lib/types'

type Filter = 'active' | 'settled'

const PACE_TONE: Record<string, string> = {
  ahead: 'bg-success-soft text-success-soft-fg',
  'on-track': 'bg-success-soft text-success-soft-fg',
  behind: 'bg-warn-soft text-warn-soft-fg',
  done: 'bg-success text-success-fg',
  'not-started': 'bg-surface-2 text-muted',
}

const STATUS_TONE: Record<GoalStatus, string> = {
  active: 'bg-primary-soft text-primary-soft-fg',
  achieved: 'bg-success text-success-fg',
  missed: 'bg-danger-soft text-danger-soft-fg',
  archived: 'bg-surface-2 text-muted',
}

/**
 * Goals.
 *
 * A goal is a target and a window; progress is read from what you have already
 * logged rather than typed in again. The page's job is to answer "will I make
 * it at this rate", which is a different question from "how far have I got".
 */
export default function GoalsPage() {
  const settings = useSettings()
  const goals = useGoals()
  const trackers = useTrackers()
  const completions = useTaskCompletions()
  const sessions = useFocusSessions()
  const trackerEntries = useTrackerEntries()
  const loaded = useTablesLoaded('goals', 'trackers', 'taskCompletions', 'focusSessions', 'trackerEntries')
  const toast = useToast()

  const date = today(settings.dayStartHour)
  const [filter, setFilter] = useState<Filter>('active')
  const [editing, setEditing] = useState<Goal | null>(null)
  const [formOpen, setFormOpen] = useState(false)

  const ctx: GoalContext = useMemo(
    () => ({ completions, sessions, trackerEntries, dayStartHour: settings.dayStartHour }),
    [completions, sessions, trackerEntries, settings.dayStartHour],
  )

  const shown = goals.filter((g) =>
    filter === 'active' ? g.status === 'active' : g.status !== 'active',
  )

  const activeCount = goals.filter((g) => g.status === 'active').length

  return (
    <Page
      title="Goals"
      subtitle="Targets over a window, measured from what you have already logged"
      actions={
        <div className="flex items-center gap-2">
          <Segmented
            value={filter}
            onChange={(v) => setFilter(v as Filter)}
            options={[
              { label: `Active (${activeCount})`, value: 'active' },
              { label: `Settled (${goals.length - activeCount})`, value: 'settled' },
            ]}
          />
          <Button
            type="primary"
            shape="round"
            icon={<Plus size={14} />}
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            New goal
          </Button>
        </div>
      }
    >
      {!loaded ? (
        <CardGridSkeleton count={4} rows={3} className="grid gap-4 md:grid-cols-2" />
      ) : shown.length === 0 ? (
        <EmptyState
          filter={filter}
          onCreate={() => {
            setEditing(null)
            setFormOpen(true)
          }}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {shown.map((goal) => (
            <GoalCard
              key={goal.id}
              goal={goal}
              ctx={ctx}
              date={date}
              trackers={trackers}
              onEdit={() => {
                setEditing(goal)
                setFormOpen(true)
              }}
              toast={toast}
            />
          ))}
        </div>
      )}

      <GoalForm
        goal={editing}
        trackers={trackers}
        open={formOpen}
        onClose={() => setFormOpen(false)}
        dayStartHour={settings.dayStartHour}
      />
    </Page>
  )
}

function EmptyState({ filter, onCreate }: { filter: Filter; onCreate: () => void }) {
  return (
    <div className="card flex flex-col items-center gap-3 py-16 text-center" data-tone="yellow">
      <GoalFigure size={112} />
      <p className="text-[15px] font-medium">
        {filter === 'active' ? 'No active goals' : 'Nothing settled yet'}
      </p>
      <p className="max-w-[50ch] text-[13px] text-muted">
        {filter === 'active'
          ? 'Set a target and a deadline — “300 LeetCode problems by December” — and progress is counted from your trackers and sessions automatically.'
          : 'Goals you achieve, miss or archive collect here.'}
      </p>
      {filter === 'active' && (
        <Button type="primary" shape="round" icon={<Plus size={14} />} onClick={onCreate}>
          Set a goal
        </Button>
      )}
    </div>
  )
}

function GoalCard({
  goal,
  ctx,
  date,
  trackers,
  onEdit,
  toast,
}: {
  goal: Goal
  ctx: GoalContext
  date: string
  trackers: Tracker[]
  onEdit: () => void
  toast: ReturnType<typeof useToast>
}) {
  const progress = computeGoalProgress(goal, ctx, date)
  const suggestion = suggestedStatus(goal, progress, date)
  const perDay = requiredPerDay(progress)
  const isManual = goal.metric.kind === 'manual'
  const tracker = trackers.find((t) => t.id === goal.metric.trackerId)

  const strokeColor =
    progress.pace === 'done'
      ? 'var(--success)'
      : progress.pace === 'behind'
        ? 'var(--warn)'
        : 'var(--primary)'

  async function settle(status: GoalStatus) {
    await repo.goals.update(goal.id, { status })
    toast.success(
      status === 'achieved'
        ? `“${goal.title}” marked achieved`
        : status === 'missed'
          ? `“${goal.title}” closed as missed`
          : `“${goal.title}” archived`,
    )
  }

  return (
    <div className="card p-4" data-tone={progress.pace === 'behind' ? 'yellow' : 'green'}>
      <div className="mb-2 flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[15px] font-semibold">{goal.title}</h3>
          <p className="mt-0.5 text-[11.5px] text-muted">
            {prettyDate(goal.start)} → {prettyDate(goal.end)}
            {tracker && ` · ${tracker.name}`}
          </p>
        </div>
        <span className={`chip shrink-0 ${STATUS_TONE[goal.status]}`}>{goal.status}</span>
      </div>

      <div className="mb-1.5 flex items-baseline gap-2">
        <span className="tnum text-[24px] font-semibold leading-none">{progress.value}</span>
        <span className="text-[13px] text-muted">of {progress.target}</span>
        <span className="flex-1" />
        <span className={`chip ${PACE_TONE[progress.pace]}`}>{PACE_LABEL[progress.pace]}</span>
      </div>

      <Progress
        percent={Math.round(progress.ratio * 100)}
        showInfo={false}
        strokeColor={strokeColor}
        size="small"
      />

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-muted">
        <span>
          {progress.daysLeft} day{progress.daysLeft === 1 ? '' : 's'} left
        </span>
        {perDay !== null && goal.status === 'active' && (
          <span>
            · {perDay} a day to finish
          </span>
        )}
        <span>· {Math.round(progress.timeElapsed * 100)}% of the window gone</span>
      </div>

      {isManual && goal.status === 'active' && (
        <div className="mt-3 flex items-center gap-2">
          <span className="text-[11.5px] text-muted">Count so far</span>
          <InputNumber
            size="small"
            min={0}
            value={goal.manualValue ?? 0}
            onChange={(v) => repo.goals.update(goal.id, { manualValue: v ?? 0 })}
            style={{ width: 96 }}
          />
        </div>
      )}

      {suggestion && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[10px] border border-border bg-surface-2 px-3 py-2">
          <span className="flex-1 text-[12px]">
            {suggestion === 'achieved'
              ? 'Target reached — close it out?'
              : 'The window has closed short of the target.'}
          </span>
          <Button
            size="small"
            type="primary"
            shape="round"
            icon={suggestion === 'achieved' ? <Check size={12} /> : <X size={12} />}
            onClick={() => settle(suggestion)}
          >
            Mark {suggestion}
          </Button>
        </div>
      )}

      <div className="mt-3 flex items-center gap-1 border-t border-border pt-2.5">
        <Tooltip title="Edit">
          <Button size="small" type="text" icon={<Pencil size={13} />} onClick={onEdit} />
        </Tooltip>
        {goal.status === 'active' && (
          <Tooltip title="Archive — keeps it without counting it">
            <Button
              size="small"
              type="text"
              icon={<Archive size={13} />}
              onClick={() => settle('archived')}
            />
          </Tooltip>
        )}
        {goal.status !== 'active' && (
          <Tooltip title="Reopen">
            <Button
              size="small"
              type="text"
              icon={<Target size={13} />}
              onClick={() => settle('active')}
            />
          </Tooltip>
        )}
        <span className="flex-1" />
        <Popconfirm
          title="Delete this goal?"
          okText="Delete"
          okButtonProps={{ danger: true }}
          onConfirm={async () => {
            await repo.goals.remove(goal.id)
            toast.success('Goal deleted')
          }}
        >
          <Button size="small" type="text" danger icon={<Trash2 size={13} />} />
        </Popconfirm>
      </div>
    </div>
  )
}
