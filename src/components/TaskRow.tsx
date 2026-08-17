'use client'

import { useState } from 'react'
import { Tooltip } from 'antd'
import { Repeat } from 'lucide-react'
import { describeRecurrence } from '@/domain/recurrence'
import { toggleTaskDone, type DayTask } from '@/domain/today'
import type { ISODate, Priority, TaskType } from '@/lib/types'

const TYPE_TONE: Record<TaskType, string> = {
  dsa: 'bg-primary-soft text-primary-soft-fg',
  reading: 'bg-info-soft text-info-soft-fg',
  'exam-prep': 'bg-success-soft text-success-soft-fg',
  essay: 'bg-warn-soft text-warn-soft-fg',
  homework: 'bg-pink-soft text-pink-soft-fg',
  project: 'bg-info-soft text-info-soft-fg',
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
  medium: 'bg-info',
  low: 'bg-success',
}

/** One task as it appears on a given day, with an inline completion toggle. */
export function TaskRow({ entry, date }: { entry: DayTask; date: ISODate }) {
  const [busy, setBusy] = useState(false)
  const { task, status } = entry
  const done = status === 'done'
  const recurrence = describeRecurrence(task)

  async function toggle() {
    if (busy) return
    setBusy(true)
    try {
      await toggleTaskDone(entry, date)
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      onClick={toggle}
      aria-pressed={done}
      className="flex w-full items-center gap-2.5 rounded-[9px] border-b border-dashed border-border
                 px-1 py-2 text-left text-[13px] transition-colors last:border-0 hover:bg-surface-2
                 disabled:opacity-60"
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
