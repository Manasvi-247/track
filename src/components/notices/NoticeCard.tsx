'use client'

import { Button, Popconfirm, Tooltip } from 'antd'
import { AlertTriangle, Check, Clock, RotateCcw, Trash2 } from 'lucide-react'
import { repo } from '@/lib/repo'
import { useToast } from '@/hooks/useToast'
import { CATEGORY_SOLID, NOTICE_KIND_TONE } from '@/lib/notices'
import { bucketFor, countdownLabel, heatFor, type Heat } from '@/domain/notices'
import { whenLabel } from '@/domain/notices'
import { useNow } from '@/hooks/useNow'
import { now } from '@/lib/id'
import { prettyDate } from '@/lib/date'
import { NOTICE_KIND_LABELS, type ISODate, type Notice } from '@/lib/types'

/**
 * One deadline.
 *
 * A stripe down the left carries the programme colour so BITS and SST are
 * separable while scanning, without a legend and without spending the card's
 * only strong colour on decoration.
 */
/** Border and chip treatment per heat level, hottest last. */
const HEAT_BORDER: Record<Heat, string> = {
  none: '',
  soon: 'border-warn',
  urgent: 'border-warn',
  imminent: 'border-danger',
  passed: 'border-danger',
}

const HEAT_CHIP: Record<Heat, string> = {
  none: 'bg-surface-2 text-muted',
  soon: 'bg-warn-soft text-warn-soft-fg',
  urgent: 'bg-warn text-warn-fg',
  imminent: 'bg-danger text-danger-fg',
  passed: 'bg-danger text-danger-fg',
}

export function NoticeCard({ notice, today }: { notice: Notice; today: ISODate }) {
  const toast = useToast()
  // Ticks so a countdown stays honest without a reload. Null until mounted,
  // which keeps the server and client markup identical.
  const nowTs = useNow(30_000)

  const bucket = bucketFor(notice, today)
  const overdue = bucket === 'overdue'
  const urgent = bucket === 'today' || bucket === 'tomorrow'
  const stripe = CATEGORY_SOLID[notice.category]

  const heat = nowTs ? heatFor(notice, nowTs) : 'none'
  const countdown = nowTs ? countdownLabel(notice, nowTs) : null

  async function toggleDone() {
    const done = !notice.done
    await repo.notices.update(notice.id, { done, completedAt: done ? now() : null })
    toast.success(done ? `“${notice.title}” marked done` : `“${notice.title}” reopened`)
  }

  return (
    <div
      className={`relative flex items-center gap-3 overflow-hidden rounded-[12px] border
                  bg-surface py-2.5 pl-4 pr-2.5 transition-colors ${
                    heat !== 'none'
                      ? HEAT_BORDER[heat]
                      : overdue
                        ? 'border-danger'
                        : urgent
                          ? 'border-warn'
                          : 'border-border hover:border-primary'
                  } ${notice.done ? 'opacity-60' : ''}`}
    >
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-[4px]"
        style={{ background: stripe.bg }}
      />

      <span
        className="chip shrink-0"
        style={{ background: stripe.bg, color: stripe.fg }}
        title={`${notice.category} deadline`}
      >
        {notice.category}
      </span>

      <div className="min-w-0 flex-1">
        <div className={`truncate text-[13.5px] ${notice.done ? 'line-through' : 'font-medium'}`}>
          {notice.title}
        </div>
        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted">
          <span className={`chip ${NOTICE_KIND_TONE[notice.kind]}`}>
            {NOTICE_KIND_LABELS[notice.kind]}
          </span>
          <span>{prettyDate(notice.dueDate)}</span>
          {notice.dueTime && (
            <span className="tnum flex items-center gap-1">
              <Clock size={10} />
              {notice.dueTime}
            </span>
          )}
        </div>
        {notice.notes && (
          <p className="mt-1 line-clamp-2 text-[11.5px] text-muted">{notice.notes}</p>
        )}
      </div>

      {!notice.done && (
        <span
          className={`chip shrink-0 tnum ${
            countdown
              ? HEAT_CHIP[heat]
              : overdue
                ? 'bg-danger text-danger-fg'
                : urgent
                  ? 'bg-warn text-warn-fg'
                  : 'bg-surface-2 text-muted'
          } ${heat === 'imminent' ? 'animate-softPulse' : ''}`}
        >
          {(overdue || heat === 'passed') && <AlertTriangle size={10} />}
          {/* An exact countdown beats "today" whenever there is an hour to count to. */}
          {countdown ?? whenLabel(notice.dueDate, today)}
        </span>
      )}

      <Tooltip title={notice.done ? 'Reopen' : 'Mark done'}>
        <Button
          size="small"
          type={notice.done ? 'text' : 'default'}
          shape="circle"
          icon={notice.done ? <RotateCcw size={13} /> : <Check size={13} />}
          onClick={toggleDone}
        />
      </Tooltip>

      <Popconfirm
        title="Delete this deadline?"
        okText="Delete"
        okButtonProps={{ danger: true }}
        onConfirm={async () => {
          await repo.notices.remove(notice.id)
          toast.success('Deadline deleted')
        }}
      >
        <Button size="small" type="text" danger shape="circle" icon={<Trash2 size={13} />} />
      </Popconfirm>
    </div>
  )
}
