import { describe, expect, it } from 'vitest'
import {
  backupFilename,
  backupIsStale,
  buildExport,
  countRows,
  csvCell,
  daysSinceExport,
  mergeRows,
  toCsv,
  validateImport,
} from './backup'
import { SCHEMA_VERSION } from '@/lib/db'
import type { Entity } from '@/lib/types'

const row = (id: string, updatedAt: string): Entity => ({
  id,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt,
})

const validFile = () =>
  buildExport({ tasks: [row('t1', '2026-08-01T00:00:00.000Z')] }, {
    exportedAt: '2026-08-17T10:00:00.000Z',
  })

describe('export shape', () => {
  it('stamps the app, schema version and time', () => {
    const file = validFile()
    expect(file.app).toBe('trackr')
    expect(file.schemaVersion).toBe(SCHEMA_VERSION)
    expect(file.exportedAt).toBe('2026-08-17T10:00:00.000Z')
    expect(file.data.tasks).toHaveLength(1)
  })

  it('omits attachments and settings when not supplied', () => {
    const file = validFile()
    expect(file).not.toHaveProperty('attachments')
    expect(file).not.toHaveProperty('settings')
  })

  it('counts every row across tables', () => {
    const file = buildExport(
      { tasks: [row('a', ''), row('b', '')], notes: [row('c', '')] },
      { exportedAt: '' },
    )
    expect(countRows(file)).toBe(3)
  })
})

describe('import validation', () => {
  it('accepts a well-formed backup', () => {
    const result = validateImport(JSON.parse(JSON.stringify(validFile())))
    expect(result.ok).toBe(true)
  })

  it('rejects anything that is not an object', () => {
    expect(validateImport(null).ok).toBe(false)
    expect(validateImport('nope').ok).toBe(false)
  })

  it('rejects a file from another app', () => {
    const r = validateImport({ app: 'something-else', schemaVersion: 1, data: {} })
    expect(r).toEqual({ ok: false, error: "This doesn't look like a Trackr backup." })
  })

  it('refuses a backup from a newer schema rather than half-reading it', () => {
    const r = validateImport({ app: 'trackr', schemaVersion: SCHEMA_VERSION + 1, data: {} })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/newer version/)
  })

  it('accepts an older schema', () => {
    expect(validateImport({ app: 'trackr', schemaVersion: 0, data: {} }).ok).toBe(true)
  })

  it('rejects a missing or malformed data section', () => {
    expect(validateImport({ app: 'trackr', schemaVersion: 1 }).ok).toBe(false)
    expect(
      validateImport({ app: 'trackr', schemaVersion: 1, data: { tasks: 'not-a-list' } }).ok,
    ).toBe(false)
  })
})

describe('merge', () => {
  it('adds rows that are not present', () => {
    const merged = mergeRows([row('a', '2026-01-01')], [row('b', '2026-01-01')])
    expect(merged.map((r) => r.id).sort()).toEqual(['a', 'b'])
  })

  it('lets the newer copy win', () => {
    const merged = mergeRows(
      [row('a', '2026-01-01T00:00:00.000Z')],
      [row('a', '2026-06-01T00:00:00.000Z')],
    )
    expect(merged).toHaveLength(1)
    expect(merged[0].updatedAt).toBe('2026-06-01T00:00:00.000Z')
  })

  it('keeps local work that is newer than the backup', () => {
    // The point of merging: a row edited here after the backup was taken must
    // survive the restore.
    const merged = mergeRows(
      [row('a', '2026-09-01T00:00:00.000Z')],
      [row('a', '2026-06-01T00:00:00.000Z')],
    )
    expect(merged[0].updatedAt).toBe('2026-09-01T00:00:00.000Z')
  })

  it('keeps what is already here on a tie', () => {
    const local = { ...row('a', '2026-06-01'), marker: 'local' } as Entity & { marker: string }
    const incoming = { ...row('a', '2026-06-01'), marker: 'incoming' } as Entity & {
      marker: string
    }
    expect(mergeRows([local], [incoming])[0].marker).toBe('local')
  })
})

describe('backup freshness', () => {
  const now = new Date('2026-08-17T12:00:00.000Z')

  it('reports days since the last export', () => {
    expect(daysSinceExport('2026-08-10T12:00:00.000Z', now)).toBe(7)
    expect(daysSinceExport(null, now)).toBeNull()
    expect(daysSinceExport('not-a-date', now)).toBeNull()
  })

  it('treats never-exported as stale', () => {
    expect(backupIsStale(null, now)).toBe(true)
  })

  it('goes stale after the threshold', () => {
    expect(backupIsStale('2026-08-10T12:00:00.000Z', now)).toBe(false)
    expect(backupIsStale('2026-06-01T12:00:00.000Z', now)).toBe(true)
  })

  it('names the file by date', () => {
    expect(backupFilename(new Date(2026, 7, 5))).toBe('trackr-backup-2026-08-05.json')
  })
})

describe('csv', () => {
  it('quotes cells containing commas, quotes or newlines', () => {
    expect(csvCell('plain')).toBe('plain')
    expect(csvCell('a,b')).toBe('"a,b"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell('line\nbreak')).toBe('"line\nbreak"')
  })

  it('renders booleans and blanks predictably', () => {
    expect(csvCell(true)).toBe('true')
    expect(csvCell(false)).toBe('false')
    expect(csvCell(null)).toBe('')
    expect(csvCell(undefined)).toBe('')
  })

  it('joins a table', () => {
    expect(toCsv(['a', 'b'], [[1, 'x'], [2, 'y,z']])).toBe('a,b\n1,x\n2,"y,z"')
  })
})
