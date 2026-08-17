import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DayMark } from '@/lib/types'

/**
 * Regression cover for the unique-index / soft-delete interaction.
 *
 * `dayMarks.date` is uniquely indexed. A soft-deleted row keeps its key, so
 * re-marking a previously un-marked day must revive that row — inserting a
 * second one throws ConstraintError in IndexedDB.
 */

const store: { rows: DayMark[] } = { rows: [] }

const repoMock = {
  dayMarks: {
    all: vi.fn(async () => store.rows.filter((r) => !r.deletedAt)),
    allIncludingDeleted: vi.fn(async () => store.rows),
    create: vi.fn(async (data: Partial<DayMark>) => {
      // Mirrors the IndexedDB unique constraint on `date`.
      if (store.rows.some((r) => r.date === data.date)) {
        throw Object.assign(new Error('ConstraintError'), { name: 'ConstraintError' })
      }
      const row = {
        id: `m${store.rows.length}`,
        createdAt: '',
        updatedAt: '',
        deletedAt: null,
        ...data,
      } as DayMark
      store.rows.push(row)
      return row
    }),
    update: vi.fn(async (id: string, patch: Partial<DayMark>) => {
      const row = store.rows.find((r) => r.id === id)
      if (row) Object.assign(row, patch)
    }),
    remove: vi.fn(async (id: string) => {
      const row = store.rows.find((r) => r.id === id)
      if (row) row.deletedAt = '2026-01-01T00:00:00.000Z'
    }),
  },
}

vi.mock('@/lib/repo', () => ({ repo: repoMock }))

const { toggleDayMark, findDayMark } = await import('./today')

const live = () => store.rows.filter((r) => !r.deletedAt)

describe('office-day marks', () => {
  beforeEach(() => {
    store.rows = []
    vi.clearAllMocks()
  })

  it('marks a day', async () => {
    await toggleDayMark(await repoMock.dayMarks.all(), '2026-08-17', 'office')
    expect(live()).toHaveLength(1)
    expect(live()[0].kind).toBe('office')
  })

  it('clears the mark when toggled with the same kind', async () => {
    await toggleDayMark(await repoMock.dayMarks.all(), '2026-08-17', 'office')
    await toggleDayMark(await repoMock.dayMarks.all(), '2026-08-17', 'office')
    expect(live()).toHaveLength(0)
  })

  it('revives the soft-deleted row instead of inserting a duplicate', async () => {
    await toggleDayMark(await repoMock.dayMarks.all(), '2026-08-17', 'office')
    await toggleDayMark(await repoMock.dayMarks.all(), '2026-08-17', 'office')

    // Re-marking the same day must not hit the unique index.
    await expect(
      toggleDayMark(await repoMock.dayMarks.all(), '2026-08-17', 'office'),
    ).resolves.not.toThrow()

    expect(store.rows).toHaveLength(1)
    expect(live()).toHaveLength(1)
    expect(live()[0].kind).toBe('office')
  })

  it('switches kind in place rather than stacking marks', async () => {
    await toggleDayMark(await repoMock.dayMarks.all(), '2026-08-17', 'office')
    await toggleDayMark(await repoMock.dayMarks.all(), '2026-08-17', 'sick')
    expect(store.rows).toHaveLength(1)
    expect(live()[0].kind).toBe('sick')
  })

  it('finds only live marks', async () => {
    await toggleDayMark(await repoMock.dayMarks.all(), '2026-08-17', 'office')
    await toggleDayMark(await repoMock.dayMarks.all(), '2026-08-17', 'office')
    expect(findDayMark(store.rows, '2026-08-17')).toBeUndefined()
  })
})
