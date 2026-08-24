import { describe, expect, it } from 'vitest'
import {
  bucketFor,
  countByCategory,
  countdownLabel,
  deadlineInstant,
  filterNotices,
  formatCountdown,
  groupNotices,
  heatFor,
  msRemaining,
  whenLabel,
} from './notices'
import type { Notice } from '@/lib/types'

const notice = (over: Partial<Notice> = {}): Notice => ({
  id: Math.random().toString(36).slice(2),
  createdAt: '',
  updatedAt: '',
  title: 'Assignment 3',
  kind: 'assignment',
  category: 'BITS',
  dueDate: '2026-08-20',
  done: false,
  ...over,
})

const TODAY = '2026-08-17'

describe('deadline urgency', () => {
  it('sorts a deadline into the right bucket', () => {
    expect(bucketFor(notice({ dueDate: '2026-08-14' }), TODAY)).toBe('overdue')
    expect(bucketFor(notice({ dueDate: TODAY }), TODAY)).toBe('today')
    expect(bucketFor(notice({ dueDate: '2026-08-18' }), TODAY)).toBe('tomorrow')
    expect(bucketFor(notice({ dueDate: '2026-08-23' }), TODAY)).toBe('week')
    expect(bucketFor(notice({ dueDate: '2026-10-01' }), TODAY)).toBe('later')
  })

  it('treats a completed deadline as done regardless of its date', () => {
    // Overdue but finished — it is no longer a problem.
    expect(bucketFor(notice({ dueDate: '2026-01-01', done: true }), TODAY)).toBe('done')
  })

  it('phrases the countdown the way people say it', () => {
    expect(whenLabel('2026-08-15', TODAY)).toBe('2d overdue')
    expect(whenLabel(TODAY, TODAY)).toBe('today')
    expect(whenLabel('2026-08-18', TODAY)).toBe('tomorrow')
    expect(whenLabel('2026-08-22', TODAY)).toBe('in 5d')
    expect(whenLabel('2026-09-28', TODAY)).toBe('in 6w')
  })
})

describe('timed deadlines', () => {
  const at = (iso: string) => new Date(iso)
  const timed = (dueDate: string, dueTime: string) => notice({ dueDate, dueTime })

  it('has no instant without a cut-off time', () => {
    expect(deadlineInstant(notice({ dueTime: null }))).toBeNull()
    expect(msRemaining(notice({ dueTime: null }))).toBeNull()
    // A date-only deadline never escalates — "sometime Thursday" has no hour.
    expect(heatFor(notice({ dueDate: TODAY, dueTime: null }), at('2026-08-17T23:00:00'))).toBe(
      'none',
    )
  })

  it('escalates as the cut-off approaches', () => {
    const n = timed('2026-08-17', '18:00')
    expect(heatFor(n, at('2026-08-17T06:00:00'))).toBe('none') // 12h out
    expect(heatFor(n, at('2026-08-17T11:00:00'))).toBe('soon') // 7h
    expect(heatFor(n, at('2026-08-17T16:00:00'))).toBe('urgent') // 2h
    expect(heatFor(n, at('2026-08-17T17:30:00'))).toBe('imminent') // 30m
    expect(heatFor(n, at('2026-08-17T18:30:00'))).toBe('passed')
  })

  it('never escalates something already done', () => {
    const n = { ...timed('2026-08-17', '18:00'), done: true }
    expect(heatFor(n, at('2026-08-17T17:59:00'))).toBe('none')
  })

  it('formats the countdown coarsely', () => {
    expect(formatCountdown(30_000)).toBe('<1m')
    expect(formatCountdown(48 * 60_000)).toBe('48m')
    expect(formatCountdown(2 * 3_600_000 + 14 * 60_000)).toBe('2h 14m')
    expect(formatCountdown(3 * 3_600_000)).toBe('3h')
    expect(formatCountdown(30 * 3_600_000)).toBe('1d 6h')
  })

  it('labels time remaining, and lateness once passed', () => {
    const n = timed('2026-08-17', '18:00')
    expect(countdownLabel(n, at('2026-08-17T15:46:00'))).toBe('in 2h 14m')
    expect(countdownLabel(n, at('2026-08-17T19:00:00'))).toBe('1h late')
    expect(countdownLabel(notice({ dueTime: null }), at('2026-08-17T12:00:00'))).toBeNull()
  })
})

describe('grouping', () => {
  it('orders buckets by urgency and drops empty ones', () => {
    const groups = groupNotices(
      [
        notice({ dueDate: '2026-10-01' }),
        notice({ dueDate: '2026-08-14' }),
        notice({ dueDate: TODAY }),
      ],
      TODAY,
    )
    expect(groups.map((g) => g.bucket)).toEqual(['overdue', 'today', 'later'])
  })

  it('puts the soonest deadline first inside a bucket', () => {
    const groups = groupNotices(
      [
        notice({ title: 'later', dueDate: '2026-08-23' }),
        notice({ title: 'sooner', dueDate: '2026-08-20' }),
      ],
      TODAY,
    )
    expect(groups[0].items.map((n) => n.title)).toEqual(['sooner', 'later'])
  })
})

describe('filtering', () => {
  const all = [
    notice({ title: 'Maths test', kind: 'test', category: 'BITS' }),
    notice({ title: 'Scholarship form', kind: 'form', category: 'SST' }),
    notice({ title: 'Old essay', kind: 'assignment', category: 'SST', done: true }),
  ]

  it('hides completed deadlines unless asked', () => {
    expect(filterNotices(all, {}).map((n) => n.title)).toEqual(['Maths test', 'Scholarship form'])
    expect(filterNotices(all, { includeDone: true })).toHaveLength(3)
  })

  it('narrows by programme', () => {
    expect(filterNotices(all, { category: 'BITS' }).map((n) => n.title)).toEqual(['Maths test'])
    expect(filterNotices(all, { category: 'all' })).toHaveLength(2)
  })

  it('narrows by kind', () => {
    expect(filterNotices(all, { kind: 'form' }).map((n) => n.title)).toEqual(['Scholarship form'])
  })

  it('searches titles and notes', () => {
    expect(filterNotices(all, { search: 'scholar' }).map((n) => n.title)).toEqual([
      'Scholarship form',
    ])
    const withNote = [notice({ title: 'Lab', notes: 'bring the viva sheet' })]
    expect(filterNotices(withNote, { search: 'viva' })).toHaveLength(1)
  })

  it('counts only outstanding deadlines per category', () => {
    // Every category is present with a zero rather than absent, so a chip
    // never has to render `undefined`.
    expect(countByCategory(all)).toEqual({ BITS: 1, SST: 1, Other: 0 })
  })

  it('counts the catch-all category alongside the programmes', () => {
    const withOther = [
      ...all,
      notice({ title: 'Visa appointment', category: 'Other' }),
      notice({ title: 'Passport renewal', category: 'Other', done: true }),
    ]
    // The done one is excluded, exactly as for BITS and SST.
    expect(countByCategory(withOther)).toEqual({ BITS: 1, SST: 1, Other: 1 })
  })
})
