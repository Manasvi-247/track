'use client'

import { Button, Tooltip } from 'antd'
import { ExternalLink, RotateCcw, Sparkles, ThumbsUp } from 'lucide-react'
import { previewIntervals } from '@/domain/revisionActions'
import type { RevisionItem, ReviewResult } from '@/lib/types'

const CHOICES: {
  result: ReviewResult
  label: string
  hint: string
  icon: React.ReactNode
  classes: string
}[] = [
  {
    result: 'again',
    label: 'Again',
    hint: 'Blanked on it',
    icon: <RotateCcw size={14} />,
    classes: '!border-danger !bg-danger-soft !text-danger-soft-fg hover:!bg-danger hover:!text-danger-fg',
  },
  {
    result: 'ok',
    label: 'Got it',
    hint: 'Recalled with effort',
    icon: <ThumbsUp size={14} />,
    classes: '!border-primary !bg-primary-soft !text-primary-soft-fg hover:!bg-primary hover:!text-primary-fg',
  },
  {
    result: 'easy',
    label: 'Easy',
    hint: 'Instant, no effort',
    icon: <Sparkles size={14} />,
    classes:
      '!border-success !bg-success-soft !text-success-soft-fg hover:!bg-success hover:!text-success-fg',
  },
]

/**
 * One item under review.
 *
 * Each button states when the item will return, because the honest answer to
 * "did I know that?" depends on knowing what the answer costs. Hiding the
 * schedule encourages pressing Easy to make the queue shrink.
 */
export function ReviewCard({
  item,
  intervals,
  position,
  total,
  onReview,
  busy,
}: {
  item: RevisionItem
  intervals: number[]
  position: number
  total: number
  onReview: (result: ReviewResult) => void
  busy: boolean
}) {
  const preview = previewIntervals(item, intervals)
  const lapses = item.history.filter((h) => h.result === 'again').length

  return (
    <div className="card p-6" data-tone="pink">
      <div className="mb-4 flex items-center gap-2">
        <span className="card-label">
          {position} of {total}
        </span>
        <span className="flex-1" />
        <span className="chip bg-surface-2 text-muted">
          Rung {item.stage + 1} of {intervals.length}
        </span>
        {lapses > 0 && (
          <Tooltip title={`Forgotten ${lapses} time${lapses === 1 ? '' : 's'} before`}>
            <span className="chip bg-warn-soft text-warn-soft-fg">{lapses}× lapsed</span>
          </Tooltip>
        )}
      </div>

      <h2 className="text-[26px] font-semibold leading-snug tracking-[-0.02em] md:text-[32px]">
        {item.title}
      </h2>

      {item.sourceUrl && (
        <a
          href={item.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] text-primary-soft-fg hover:underline"
        >
          Open the source <ExternalLink size={12} />
        </a>
      )}

      <p className="mt-5 text-[13px] text-muted">
        Try to recall it before answering — the retrieval is what makes it stick.
      </p>

      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        {CHOICES.map((c) => (
          <Button
            key={c.result}
            size="large"
            disabled={busy}
            onClick={() => onReview(c.result)}
            className={`!h-auto !whitespace-normal !py-3 ${c.classes}`}
          >
            <span className="flex flex-col items-center gap-0.5">
              <span className="flex items-center gap-1.5 text-[14px] font-semibold">
                {c.icon}
                {c.label}
              </span>
              <span className="text-[11px] opacity-80">{c.hint}</span>
              <span className="tnum text-[11px] font-medium">
                back in {preview[c.result]}d
              </span>
            </span>
          </Button>
        ))}
      </div>
    </div>
  )
}
