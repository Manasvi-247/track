import { describe, expect, it } from 'vitest'
import { ladderProgress, previewIntervals, statsFor } from './revisionActions'
import type { RevisionItem } from '@/lib/types'

const intervals = [1, 3, 7, 21]

const item = (over: Partial<RevisionItem> = {}): RevisionItem => ({
  id: 'r1',
  createdAt: '',
  updatedAt: '',
  title: 'Word Ladder',
  stage: 0,
  nextDueDate: '2026-08-17',
  history: [],
  ...over,
})

describe('button previews', () => {
  it('shows what each choice costs from the bottom rung', () => {
    // again → stage 0 (1d), ok → stage 1 (3d), easy → stage 2 (7d)
    expect(previewIntervals(item({ stage: 0 }), intervals)).toEqual({ again: 1, ok: 3, easy: 7 })
  })

  it('clamps at the top of the ladder', () => {
    expect(previewIntervals(item({ stage: 3 }), intervals)).toEqual({ again: 1, ok: 21, easy: 21 })
  })

  it('always sends again back to the first interval', () => {
    expect(previewIntervals(item({ stage: 2 }), intervals).again).toBe(1)
  })
})

describe('ladder progress', () => {
  it('runs from nothing to fully climbed', () => {
    expect(ladderProgress(item({ stage: 0 }), intervals)).toBe(0)
    expect(ladderProgress(item({ stage: 3 }), intervals)).toBe(1)
  })

  it('never exceeds one, even past the top', () => {
    expect(ladderProgress(item({ stage: 9 }), intervals)).toBe(1)
  })
})

describe('review stats', () => {
  it('counts reviews and lapses across every item', () => {
    const stats = statsFor([
      item({ history: [{ date: '2026-08-01', result: 'ok' }, { date: '2026-08-04', result: 'again' }] }),
      item({ history: [{ date: '2026-08-02', result: 'easy' }] }),
    ])
    expect(stats).toEqual({ reviews: 3, lapses: 1, recallRate: 67 })
  })

  it('reports zero rather than dividing by nothing', () => {
    expect(statsFor([item()])).toEqual({ reviews: 0, lapses: 0, recallRate: 0 })
  })
})
