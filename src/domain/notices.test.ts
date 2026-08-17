import { describe, expect, it } from 'vitest'
import { bucketFor, countByCategory, filterNotices, groupNotices, whenLabel } from './notices'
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

  it('counts only outstanding deadlines per programme', () => {
    expect(countByCategory(all)).toEqual({ BITS: 1, SST: 1 })
  })
})
