'use client'

import { useState } from 'react'
import { Tooltip } from 'antd'
import { Repeat } from 'lucide-react'
import { describeRecurrence } from '@/domain/recurrence'
import { toggleTaskDone, type DayTask } from '@/domain/today'
import { useToast } from '@/hooks/useToast'
import { XP_FOR_PRIORITY } from '@/domain/xp'
import type { ISODate, Priority, TaskType } from '@/lib/types'

/** One hue per task type, spread across the palette so a list reads at a glance. */
const TYPE_TONE: Record<TaskType, string> = {
  dsa: 'bg-primary-soft text-primary-soft-fg',
  reading: 'bg-success-soft text-success-soft-fg',
  'exam-prep': 'bg-pink-soft text-pink-soft-fg',
  essay: 'bg-warn-soft text-warn-soft-fg',
  homework: 'bg-info-soft text-info-soft-fg',
  project: 'bg-success-soft text-success-soft-fg',
  other: 'bg-surface-2 text-muted',
}

const TYPE_LABEL: Record<TaskType, string> = {
  dsa: 'DSA',
  reading: 'Reading',
  'exam-prep': 'Exam prep',
  essay: 'Essay',
  homework: 'Homework',
  project: 'Project',
  other: 'Other',
}

const PRIORITY_DOT: Record<Priority, string> = {
  urgent: 'bg-danger',
  high: 'bg-warn',
  medium: 'bg-primary',
  low: 'bg-success',
}

/** The accent each type washes its row with, matching its chip. */
const TYPE_TINT: Record<TaskType, string> = {
  dsa: 'var(--primary)',
  reading: 'var(--success)',
  'exam-prep': 'var(--pink)',
  essay: 'var(--warn)',
  homework: 'var(--info)',
  project: 'var(--success)',
  other: 'var(--muted)',
}

/** One task as it appears on a given day, with an inline completion toggle. */
export function TaskRow({ entry, date }: { entry: DayTask; date: ISODate }) {
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const { task, status } = entry
  const done = status === 'done'
  const recurrence = describeRecurrence(task)

  async function toggle() {
    if (busy) return
    setBusy(true)
    const wasDone = done
    try {
      await toggleTaskDone(entry, date)
      if (wasDone) {
        toast.info(`Reopened "${task.title}"`)
      } else {
        toast.success(`Done — +${XP_FOR_PRIORITY[task.priority]} XP`)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      onClick={toggle}
      aria-pressed={done}
      style={{ ['--tone' as string]: TYPE_TINT[task.type] }}
      className={`row-tint mb-1 flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2
                  text-left text-[13px] transition-colors disabled:opacity-60
                  ${done ? 'opacity-60' : ''}`}
      disabled={busy}
    >
      <span
        className={`flex h-[17px] w-[17px] shrink-0 items-center justify-center rounded-[5px]
                    border-[1.5px] transition-colors ${
                      done ? 'animate-pop border-success bg-success' : 'border-border'
                    }`}
      >
        {done && (
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
            <path
              d="M1 5.2 3.6 8 9 2"
              fill="none"
              stroke="var(--success-fg)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </span>

      <span className={`min-w-0 flex-1 truncate ${done ? 'text-muted line-through' : ''}`}>
        {task.title}
      </span>

      {task.scheduledTime && (
        <span className="tnum shrink-0 text-[11px] text-muted">{task.scheduledTime}</span>
      )}

      {recurrence && (
        <Tooltip title={recurrence}>
          <span className="shrink-0 text-muted">
            <Repeat size={12} />
          </span>
        </Tooltip>
      )}

      <span className={`chip shrink-0 ${TYPE_TONE[task.type]}`}>{TYPE_LABEL[task.type]}</span>

      <Tooltip title={`${task.priority} priority`}>
        <span className={`h-[7px] w-[7px] shrink-0 rounded-full ${PRIORITY_DOT[task.priority]}`} />
      </Tooltip>
    </button>
  )
}
