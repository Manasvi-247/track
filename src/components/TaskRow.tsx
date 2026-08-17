'use client'

import { useState } from 'react'
import { Tooltip } from 'antd'
import { Repeat } from 'lucide-react'
import { describeRecurrence } from '@/domain/recurrence'
import { toggleTaskDone, type DayTask } from '@/domain/today'
import { useToast } from '@/hooks/useToast'
import { XP_FOR_PRIORITY } from '@/domain/xp'
import { resolveCategory, TONE_CHIP, TONE_VAR, type CategoryMap } from '@/domain/categories'
import { PriorityIcon, PRIORITY_LABEL } from './PriorityIcon'
import type { ISODate } from '@/lib/types'

/** One task as it appears on a given day, with an inline completion toggle. */
export function TaskRow({
  entry,
  date,
  categories,
  onOpen,
}: {
  entry: DayTask
  date: ISODate
  categories: CategoryMap
  /** Opens the detail panel. Omit to make the whole row a toggle. */
  onOpen?: (taskId: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const { task, status } = entry
  const done = status === 'done'
  const recurrence = describeRecurrence(task)
  const category = resolveCategory(categories, task.categoryId)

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
    <div
      style={{ ['--tone' as string]: TONE_VAR[category.tone] }}
      className={`row-tint mb-1.5 flex w-full items-center gap-2.5 rounded-[10px] border
                  border-border px-2.5 py-2 text-left text-[13px] transition-colors
                  hover:border-[color-mix(in_srgb,var(--tone)_55%,var(--border))]
                  ${done ? 'opacity-60' : ''}`}
    >
      {/*
        The tick and the row do different things, so they are different
        controls: clicking the checkbox completes the task, clicking anywhere
        else opens it. Nesting one button inside another would be invalid, and
        a single combined handler would make "open" impossible to reach.
      */}
      <button
        onClick={toggle}
        disabled={busy}
        aria-pressed={done}
        aria-label={done ? `Reopen ${task.title}` : `Complete ${task.title}`}
        className={`flex h-[17px] w-[17px] shrink-0 items-center justify-center rounded-[5px]
                    border-[1.5px] transition-colors disabled:opacity-60 ${
                      done ? 'animate-pop border-success bg-success' : 'border-border hover:border-success'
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
      </button>

      <button
        onClick={() => onOpen?.(task.id)}
        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
        aria-label={`Open ${task.ref ?? task.title}`}
      >
        {task.ref && (
          <span className="tnum shrink-0 text-[10.5px] font-medium text-muted">{task.ref}</span>
        )}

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

        <span className={`chip shrink-0 ${TONE_CHIP[category.tone]}`}>{category.name}</span>

        <Tooltip title={`${PRIORITY_LABEL[task.priority]} priority`}>
          <span className="flex shrink-0 items-center">
            <PriorityIcon priority={task.priority} />
          </span>
        </Tooltip>
      </button>
    </div>
  )
}
