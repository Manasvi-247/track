'use client'

import { useMemo, useState } from 'react'
import { Button, Input, Popconfirm, Progress, Segmented, Tooltip } from 'antd'
import { CheckCircle2, ExternalLink, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { Page } from '@/components/AppShell'
import { ReviewCard } from '@/components/revision/ReviewCard'
import { CelebrateFigure, RevisionFigure } from '@/components/figures/Figures'
import { useRevisionItems, useSettings, useTablesLoaded } from '@/hooks/useData'
import { CardSkeleton, ListSkeleton } from '@/components/Skeletons'
import { repo } from '@/lib/repo'
import { useToast } from '@/hooks/useToast'
import { dueCount, dueQueue } from '@/domain/revision'
import { addRevisionItem, reviewItem, statsFor } from '@/domain/revisionActions'
import { daysBetween, prettyDate, today } from '@/lib/date'
import type { ReviewResult, RevisionItem } from '@/lib/types'

type Tab = 'review' | 'all'

/**
 * Spaced revision.
 *
 * The queue is the page: one item at a time, three honest answers, and the
 * next date decided by how the recall actually went. Everything else on the
 * screen is secondary to getting through today's stack.
 */
export default function RevisionPage() {
  const settings = useSettings()
  const items = useRevisionItems()
  const loaded = useTablesLoaded('revisionItems')
  const toast = useToast()

  const date = today(settings.dayStartHour)
  const [tab, setTab] = useState<Tab>('review')
  const [busy, setBusy] = useState(false)
  const [reviewedToday, setReviewedToday] = useState(0)

  const queue = useMemo(
    () => dueQueue(items, date, settings.revisionDailyLimit),
    [items, date, settings.revisionDailyLimit],
  )
  const totalDue = dueCount(items, date)
  const current = queue[0] ?? null
  const stats = statsFor(items)

  // The session's size is fixed when it starts, so the counter doesn't shift
  // under you as items are rescheduled out of the queue.
  const sessionSize = reviewedToday + queue.length

  async function handleReview(result: ReviewResult) {
    if (!current || busy) return
    setBusy(true)
    try {
      await reviewItem(current, result, settings.revisionIntervals, date)
      setReviewedToday((n) => n + 1)
      if (result === 'again') toast.info('Back on the first rung — you will see it tomorrow')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Page
      title="Revision"
      subtitle={`Spaced on a ${settings.revisionIntervals.join(' / ')} day ladder`}
      actions={
        <Segmented
          value={tab}
          onChange={(v) => setTab(v as Tab)}
          options={[
            { label: `Review${totalDue ? ` (${totalDue})` : ''}`, value: 'review' },
            { label: `All (${items.length})`, value: 'all' },
          ]}
        />
      }
    >
      {!loaded ? (
        tab === 'review' ? (
          <div className="grid gap-4 lg:grid-cols-[1fr_280px]" aria-busy aria-label="Loading">
            <CardSkeleton rows={5} height={260} />
            <CardSkeleton rows={4} />
          </div>
        ) : (
          <ListSkeleton rows={6} header={false} />
        )
      ) : tab === 'review' ? (
        <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
          <div>
            {current ? (
              <>
                <ReviewCard
                  item={current}
                  intervals={settings.revisionIntervals}
                  position={reviewedToday + 1}
                  total={sessionSize}
                  onReview={handleReview}
                  busy={busy}
                />
                <Progress
                  percent={sessionSize ? Math.round((reviewedToday / sessionSize) * 100) : 0}
                  showInfo={false}
                  size="small"
                  strokeColor="var(--primary)"
                  className="!mt-3"
                />
              </>
            ) : (
              <ClearedState reviewed={reviewedToday} hasAny={items.length > 0} />
            )}
          </div>

          <SidePanel
            items={items}
            date={date}
            stats={stats}
            intervals={settings.revisionIntervals}
            cappedAt={settings.revisionDailyLimit}
            totalDue={totalDue}
          />
        </div>
      ) : (
        <AllItems items={items} date={date} />
      )}
    </Page>
  )
}

function ClearedState({ reviewed, hasAny }: { reviewed: number; hasAny: boolean }) {
  return (
    <div className="card flex flex-col items-center gap-3 py-16 text-center" data-tone="green">
      {reviewed > 0 ? <CelebrateFigure size={104} /> : <RevisionFigure size={120} />}
      <p className="text-[16px] font-semibold">
        {reviewed > 0 ? `Queue cleared — ${reviewed} reviewed` : 'Nothing due today'}
      </p>
      <p className="max-w-[46ch] text-[13px] text-muted">
        {reviewed > 0
          ? 'Each one comes back further out than the last. Nothing more to do today.'
          : hasAny
            ? 'Everything is scheduled further out. Come back when something is due.'
            : 'Send a hard LeetCode row or a note here and it will resurface before you forget it.'}
      </p>
    </div>
  )
}

function SidePanel({
  items,
  date,
  stats,
  intervals,
  cappedAt,
  totalDue,
}: {
  items: RevisionItem[]
  date: string
  stats: ReturnType<typeof statsFor>
  intervals: number[]
  cappedAt: number
  totalDue: number
}) {
  const [title, setTitle] = useState('')
  const [saving, setSaving] = useState(false)
  const toast = useToast()

  const upcoming = items
    .filter((i) => i.nextDueDate > date)
    .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate))
    .slice(0, 5)

  async function add() {
    if (!title.trim() || saving) return
    setSaving(true)
    try {
      await addRevisionItem(title, intervals, date)
      setTitle('')
      toast.success('Added to the revision ladder')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="card p-4" data-tone="blue">
        <p className="card-label mb-2">Add something to revise</p>
        <Input
          placeholder="A topic, a problem, a formula…"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onPressEnter={add}
        />
        <Button
          type="primary"
          size="small"
          shape="round"
          className="mt-2"
          icon={<Plus size={13} />}
          onClick={add}
          loading={saving}
          disabled={!title.trim()}
        >
          Add
        </Button>
      </div>

      {totalDue > cappedAt && (
        <div className="card p-3 text-[12px] text-warn-soft-fg" data-tone="yellow">
          {totalDue} are due, showing {cappedAt}. The cap keeps a week away from turning into a
          wall — the rest carry over.
        </div>
      )}

      <div className="card p-4" data-tone="lav">
        <p className="card-label mb-2.5">Recall</p>
        <div className="flex items-baseline gap-2">
          <span className="text-[26px] font-semibold leading-none">{stats.recallRate}%</span>
          <span className="text-[11.5px] text-muted">
            over {stats.reviews} review{stats.reviews === 1 ? '' : 's'}
          </span>
        </div>
        {stats.lapses > 0 && (
          <p className="mt-1.5 text-[11.5px] text-muted">
            {stats.lapses} lapse{stats.lapses === 1 ? '' : 's'} — those reset to the first rung.
          </p>
        )}
      </div>

      {upcoming.length > 0 && (
        <div className="card p-4">
          <p className="card-label mb-2.5">Coming back</p>
          <ul className="space-y-1.5">
            {upcoming.map((i) => (
              <li key={i.id} className="flex items-center gap-2 text-[12px]">
                <span className="min-w-0 flex-1 truncate">{i.title}</span>
                <span className="tnum shrink-0 text-muted">
                  in {daysBetween(date, i.nextDueDate)}d
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function AllItems({ items, date }: { items: RevisionItem[]; date: string }) {
  const toast = useToast()

  if (items.length === 0) {
    return (
      <div className="card flex flex-col items-center gap-3 py-16 text-center" data-tone="pink">
        <RevisionFigure size={120} />
        <p className="text-[15px] font-medium">Nothing on the ladder yet</p>
        <p className="max-w-[48ch] text-[13px] text-muted">
          Add items here, or send a row across from a tracker — the button on each tracker row
          queues it for revision with its link attached.
        </p>
      </div>
    )
  }

  const sorted = [...items].sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate))

  return (
    <div className="card overflow-hidden">
      {sorted.map((item) => {
        const days = daysBetween(date, item.nextDueDate)
        const due = days <= 0
        return (
          <div
            key={item.id}
            className="flex items-center gap-3 border-b border-border px-4 py-2.5 last:border-0"
          >
            <span
              className={`chip shrink-0 ${due ? 'bg-warn text-warn-fg' : 'bg-surface-2 text-muted'}`}
            >
              {due ? 'due' : `in ${days}d`}
            </span>

            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px]">{item.title}</span>
              <span className="block text-[11px] text-muted">
                Rung {item.stage + 1} · {item.history.length} review
                {item.history.length === 1 ? '' : 's'} · next {prettyDate(item.nextDueDate)}
              </span>
            </span>

            {item.sourceUrl && (
              <Tooltip title="Open source">
                <a
                  href={item.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 text-muted hover:text-foreground"
                >
                  <ExternalLink size={13} />
                </a>
              </Tooltip>
            )}

            <Tooltip title="Reset to the first rung">
              <Button
                size="small"
                type="text"
                icon={<RotateCcw size={13} />}
                onClick={async () => {
                  await repo.revisionItems.update(item.id, { stage: 0, nextDueDate: date })
                  toast.info(`“${item.title}” reset — due now`)
                }}
              />
            </Tooltip>

            <Popconfirm
              title="Remove from revision?"
              okText="Remove"
              okButtonProps={{ danger: true }}
              onConfirm={async () => {
                await repo.revisionItems.remove(item.id)
                toast.success('Removed from the ladder')
              }}
            >
              <Button size="small" type="text" danger icon={<Trash2 size={13} />} />
            </Popconfirm>
          </div>
        )
      })}

      <div className="flex items-center gap-2 bg-surface-2 px-4 py-2 text-[11.5px] text-muted">
        <CheckCircle2 size={13} />
        {items.filter((i) => daysBetween(date, i.nextDueDate) <= 0).length} due now ·{' '}
        {items.length} on the ladder
      </div>
    </div>
  )
}
