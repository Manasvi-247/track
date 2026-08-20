'use client'

import { useEffect, useState } from 'react'
import { DatePicker, Input, InputNumber, Modal, Select } from 'antd'
import dayjs from 'dayjs'
import { repo } from '@/lib/repo'
import { useToast } from '@/hooks/useToast'
import { isNumericKind } from '@/domain/trackers'
import { addDaysISO, today } from '@/lib/date'
import type { Goal, GoalMetricKind, ISODate, Tracker } from '@/lib/types'

const METRIC_OPTIONS: { value: GoalMetricKind; label: string; unit: string }[] = [
  { value: 'tracker-column-sum', label: 'Total of a tracker column', unit: '' },
  { value: 'tracker-entries', label: 'Rows logged in a tracker', unit: 'rows' },
  { value: 'tasks-completed', label: 'Tasks completed', unit: 'tasks' },
  { value: 'focus-minutes', label: 'Minutes focused', unit: 'minutes' },
  { value: 'manual', label: 'Something I count myself', unit: '' },
]

/**
 * Create or edit a goal.
 *
 * Metrics that can be computed are computed — only "count it myself" leaves
 * the number in the user's hands, because a goal you have to remember to
 * update is a goal you stop updating.
 */
export function GoalForm({
  goal,
  trackers,
  open,
  onClose,
  dayStartHour,
}: {
  goal: Goal | null
  trackers: Tracker[]
  open: boolean
  onClose: () => void
  dayStartHour: number
}) {
  const toast = useToast()
  const date = today(dayStartHour)

  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<GoalMetricKind>('tracker-column-sum')
  const [target, setTarget] = useState(100)
  const [trackerId, setTrackerId] = useState<string | undefined>()
  const [columnId, setColumnId] = useState<string | undefined>()
  const [start, setStart] = useState<ISODate>(date)
  const [end, setEnd] = useState<ISODate>(addDaysISO(date, 60))
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    if (goal) {
      setTitle(goal.title)
      setKind(goal.metric.kind)
      setTarget(goal.metric.target)
      setTrackerId(goal.metric.trackerId ?? undefined)
      setColumnId(goal.metric.columnId ?? undefined)
      setStart(goal.start)
      setEnd(goal.end)
    } else {
      setTitle('')
      setKind(trackers.length > 0 ? 'tracker-column-sum' : 'tasks-completed')
      setTarget(100)
      setTrackerId(trackers[0]?.id)
      setColumnId(undefined)
      setStart(date)
      setEnd(addDaysISO(date, 60))
    }
  }, [open, goal, trackers, date])

  const tracker = trackers.find((t) => t.id === trackerId)
  // Only columns that can be added up are candidates for a sum.
  const summable = (tracker?.columns ?? []).filter(
    (c) => isNumericKind(c.kind) || c.kind === 'checkbox',
  )
  const needsTracker = kind === 'tracker-column-sum' || kind === 'tracker-entries'
  const needsColumn = kind === 'tracker-column-sum'

  const resolvedColumn = columnId ?? summable[0]?.id
  const valid =
    title.trim().length > 0 &&
    target > 0 &&
    start <= end &&
    (!needsTracker || !!trackerId) &&
    (!needsColumn || !!resolvedColumn)

  async function save() {
    if (!valid || saving) return
    setSaving(true)
    try {
      const metric = {
        kind,
        target,
        trackerId: needsTracker ? trackerId : null,
        columnId: needsColumn ? resolvedColumn : null,
      }
      if (goal) {
        await repo.goals.update(goal.id, { title: title.trim(), metric, start, end })
        toast.success('Goal updated')
      } else {
        await repo.goals.create({
          title: title.trim(),
          metric,
          start,
          end,
          status: 'active',
        })
        toast.success(`“${title.trim()}” set`)
      }
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const unit =
    kind === 'tracker-column-sum'
      ? (summable.find((c) => c.id === resolvedColumn)?.name.toLowerCase() ?? '')
      : (METRIC_OPTIONS.find((m) => m.value === kind)?.unit ?? '')

  return (
    <Modal
      title={goal ? 'Edit goal' : 'New goal'}
      open={open}
      onCancel={onClose}
      destroyOnHidden
      onOk={save}
      okText={goal ? 'Save' : 'Set goal'}
      confirmLoading={saving}
      okButtonProps={{ disabled: !valid }}
      width={560}
    >
      <div className="space-y-3.5">
        <div>
          <label className="field-label" htmlFor="goal-title">
            What are you aiming for?
          </label>
          <Input
            id="goal-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="300 LeetCode problems"
            onPressEnter={save}
          />
        </div>

        <div>
          <label className="field-label">Measured by</label>
          <Select
            value={kind}
            onChange={setKind}
            className="!w-full"
            options={METRIC_OPTIONS.map((m) => ({
              ...m,
              disabled: m.value.startsWith('tracker') && trackers.length === 0,
            }))}
          />
          {trackers.length === 0 && (
            <p className="mt-1 text-[11.5px] text-muted">
              Tracker-based goals need a tracker first.
            </p>
          )}
        </div>

        {needsTracker && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label">Tracker</label>
              <Select
                value={trackerId}
                onChange={(v) => {
                  setTrackerId(v)
                  setColumnId(undefined)
                }}
                className="!w-full"
                options={trackers.map((t) => ({ value: t.id, label: t.name }))}
              />
            </div>
            {needsColumn && (
              <div>
                <label className="field-label">Column</label>
                <Select
                  value={resolvedColumn}
                  onChange={setColumnId}
                  className="!w-full"
                  placeholder={summable.length ? undefined : 'No countable columns'}
                  options={summable.map((c) => ({ value: c.id, label: c.name }))}
                />
              </div>
            )}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="field-label">Target</label>
            <InputNumber
              min={1}
              value={target}
              onChange={(v) => v && setTarget(v)}
              className="!w-full"
              addonAfter={unit ? unit.slice(0, 8) : undefined}
            />
          </div>
          <div>
            <label className="field-label">From</label>
            <DatePicker
              value={dayjs(start)}
              onChange={(d) => d && setStart(d.format('YYYY-MM-DD'))}
              allowClear={false}
              className="!w-full"
            />
          </div>
          <div>
            <label className="field-label">Until</label>
            <DatePicker
              value={dayjs(end)}
              onChange={(d) => d && setEnd(d.format('YYYY-MM-DD'))}
              allowClear={false}
              className="!w-full"
            />
          </div>
        </div>

        {start > end && (
          <p className="text-[12px] text-danger-soft-fg">The end date is before the start.</p>
        )}
      </div>
    </Modal>
  )
}
