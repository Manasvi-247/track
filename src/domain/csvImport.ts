import { uuidv7 } from '@/lib/id'
import type { CellValue, ColumnKind, ISODate, Tracker, TrackerColumn } from '@/lib/types'

/**
 * Importing a CSV into a tracker.
 *
 * Three steps, all pure so they can be tested without a browser:
 *
 *   parseCsv      text → rows of strings
 *   planImport    headers → a suggested mapping, which the preview lets the
 *                 user edit (rename a new column, point it somewhere else,
 *                 skip it)
 *   buildImport   rows + the final mapping → the tracker's new column list
 *                 and the entries to write
 *
 * Headers are matched to existing columns by name, ignoring case and spacing.
 * Anything that doesn't match becomes a new column, typed from what its values
 * look like, rather than being dropped — the whole point of importing a sheet
 * is not losing half of it.
 */

/* --------------------------------------------------------------- parsing */

/**
 * RFC 4180-ish: quoted fields, doubled quotes inside them, line breaks inside
 * quotes, CRLF or LF, a leading byte-order mark. The delimiter is sniffed from
 * the header line, since spreadsheets in many locales export with `;`.
 */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '')
  const delimiter = sniffDelimiter(src)
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false

  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"'
          i++
        } else quoted = false
      } else field += ch
      continue
    }
    if (ch === '"' && field === '') quoted = true
    else if (ch === delimiter) {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += ch
  }
  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  // Spreadsheets love to append rows of nothing but delimiters.
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''))
}

function sniffDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? ''
  const counts = [',', ';', '\t'].map((d) => [d, firstLine.split(d).length - 1] as const)
  const [best] = counts.sort((a, b) => b[1] - a[1])
  return best[1] > 0 ? best[0] : ','
}

/* --------------------------------------------------------------- values */

const TRUTHY = new Set(['true', 'yes', 'y', '1', 'x', '✓', '✔', 'done', 'solved', 'completed'])
const BOOLEAN_WORDS = new Set(['true', 'false', 'yes', 'no', 'y', 'n', '✓', '✔', '✗', '✘'])

function parseNumber(raw: string): number | null {
  const s = raw.trim()
  if (!s) return null
  // Thousands separators only when they are clearly that, so "1,5" stays text.
  const cleaned = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) ? s.replace(/,/g, '') : s
  if (!/^-?\d*\.?\d+$/.test(cleaned)) return null
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : null
}

/** Minutes, from `45`, `1:20`, `1h 20m`, `1.5h`, `20 min`. */
export function parseDuration(raw: string): number | null {
  const s = raw.trim().toLowerCase()
  if (!s) return null
  const plain = parseNumber(s)
  if (plain !== null) return plain

  const clock = /^(\d+):(\d{1,2})(?::(\d{1,2}))?$/.exec(s)
  if (clock) {
    const [, h, m, sec] = clock
    return Number(h) * 60 + Number(m) + (sec ? Math.round(Number(sec) / 60) : 0)
  }

  const units = /^(?:(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?)?\s*(?:(\d+(?:\.\d+)?)\s*m(?:in(?:ute)?s?)?)?$/.exec(s)
  if (units && (units[1] || units[2])) {
    return Math.round(Number(units[1] ?? 0) * 60 + Number(units[2] ?? 0))
  }
  return null
}

const pad = (n: number) => String(n).padStart(2, '0')

function validDate(y: number, m: number, d: number): ISODate | null {
  const date = new Date(y, m - 1, d)
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null
  return `${y}-${pad(m)}-${pad(d)}`
}

/**
 * `YYYY-MM-DD`, from the shapes spreadsheets actually export.
 *
 * Slash dates are ambiguous. A part over 12 settles it; otherwise day-first
 * wins, since that is what most of the world writes — `03/04/2026` is the
 * 3rd of April.
 */
export function parseDate(raw: string): ISODate | null {
  const s = raw.trim()
  if (!s) return null

  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/.exec(s)
  if (iso) return validDate(Number(iso[1]), Number(iso[2]), Number(iso[3]))

  const slash = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/.exec(s)
  if (slash) {
    const a = Number(slash[1])
    const b = Number(slash[2])
    let y = Number(slash[3])
    if (y < 100) y += 2000
    const monthFirst = a <= 12 && b > 12
    return monthFirst ? validDate(y, a, b) : validDate(y, b, a)
  }

  // "Dec 21, 2026", "21 December 2026" — only with a month name and a year in
  // it. Engines read far more than that: "Day 1" comes back as 1 Jan 2001.
  if (/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i.test(s) && /\b\d{4}\b/.test(s)) {
    const t = Date.parse(s)
    if (!Number.isNaN(t)) {
      const d = new Date(t)
      return validDate(d.getFullYear(), d.getMonth() + 1, d.getDate())
    }
  }
  return null
}

const isUrl = (s: string) => /^https?:\/\/\S+$/i.test(s.trim())

/** Turns one CSV cell into what the column stores. */
export function convertCell(kind: ColumnKind, raw: string): CellValue {
  const s = raw.trim()
  switch (kind) {
    case 'checkbox':
      return TRUTHY.has(s.toLowerCase())
    case 'number':
      return parseNumber(s)
    case 'duration':
      return parseDuration(s)
    case 'date':
      return parseDate(s)
    default:
      return s === '' ? null : s
  }
}

/**
 * Guesses a type for a new column from its values.
 *
 * Every non-empty value has to fit, so one stray note in a number column
 * makes it text rather than silently losing that note. Few distinct values
 * repeated over many rows reads as a choice column — difficulty, status,
 * topic — which is what gets the breakdown charts.
 */
export function inferKind(values: string[]): { kind: ColumnKind; options?: string[] } {
  const filled = values.map((v) => v.trim()).filter(Boolean)
  if (filled.length === 0) return { kind: 'text' }

  const all = (test: (s: string) => boolean) => filled.every(test)
  if (all((s) => BOOLEAN_WORDS.has(s.toLowerCase()))) return { kind: 'checkbox' }
  if (all((s) => parseNumber(s) !== null)) return { kind: 'number' }
  if (all((s) => parseDate(s) !== null)) return { kind: 'date' }
  if (all(isUrl)) return { kind: 'url' }
  if (all((s) => parseDuration(s) !== null)) return { kind: 'duration' }

  const distinct = [...new Set(filled)]
  if (distinct.length <= 8 && filled.length >= distinct.length * 2 && all((s) => s.length <= 30)) {
    return { kind: 'select', options: distinct }
  }
  return { kind: 'text' }
}

/* -------------------------------------------------------------- mapping */

/** Where one CSV column goes. */
export type ColumnTarget =
  | { type: 'existing'; columnId: string }
  | { type: 'new'; name: string; kind: ColumnKind; options?: string[] }
  /** Sets the row's own date rather than filling a column. */
  | { type: 'date' }
  | { type: 'skip' }

export interface HeaderPlan {
  /** Position in the CSV row. */
  index: number
  header: string
  /** First non-empty value, so the preview can show what the column holds. */
  sample: string
  target: ColumnTarget
}

const norm = (s: string) => s.trim().toLowerCase().replace(/[\s_-]+/g, ' ')
const DATE_HEADERS = new Set(['date', 'day', 'logged', 'logged on', 'when'])

export function planImport(tracker: Tracker, table: string[][]): HeaderPlan[] {
  const [headers = [], ...rows] = table
  const byName = new Map(tracker.columns.map((c) => [norm(c.name), c]))
  const claimed = new Set<string>()
  let dateClaimed = false

  return headers.map((rawHeader, index) => {
    const header = rawHeader.trim() || `Column ${index + 1}`
    const values = rows.map((r) => r[index] ?? '')
    const sample = values.find((v) => v.trim() !== '')?.trim() ?? ''

    const match = byName.get(norm(header))
    if (match && !claimed.has(match.id)) {
      claimed.add(match.id)
      return { index, header, sample, target: { type: 'existing', columnId: match.id } }
    }

    if (!dateClaimed && DATE_HEADERS.has(norm(header))) {
      dateClaimed = true
      return { index, header, sample, target: { type: 'date' } }
    }

    const { kind, options } = inferKind(values)
    return { index, header, sample, target: { type: 'new', name: header, kind, options } }
  })
}

/** Problems that would make the import ambiguous; empty when it can go ahead. */
export function planProblems(tracker: Tracker, plan: HeaderPlan[]): string[] {
  const problems: string[] = []
  const seen = new Map<string, string>()
  const existingNames = new Set(tracker.columns.map((c) => norm(c.name)))

  for (const p of plan) {
    const t = p.target
    if (t.type === 'existing') {
      const prior = seen.get(t.columnId)
      const name = tracker.columns.find((c) => c.id === t.columnId)?.name ?? 'a column'
      if (prior) problems.push(`“${prior}” and “${p.header}” both fill ${name}.`)
      seen.set(t.columnId, p.header)
    }
    if (t.type === 'new') {
      const name = norm(t.name)
      if (!name) problems.push(`Give the new column from “${p.header}” a name.`)
      else if (existingNames.has(name)) {
        problems.push(`A column called “${t.name.trim()}” already exists — map to it or rename.`)
      } else if (seen.has(`new:${name}`)) {
        problems.push(`Two new columns are both called “${t.name.trim()}”.`)
      }
      seen.set(`new:${name}`, p.header)
    }
  }
  if (plan.filter((p) => p.target.type === 'date').length > 1) {
    problems.push('Only one column can set the row date.')
  }
  if (!plan.some((p) => p.target.type !== 'skip')) problems.push('Every column is skipped.')
  return problems
}

/* -------------------------------------------------------------- building */

export interface ImportResult {
  /** The tracker's full column list after the import — existing plus new. */
  columns: TrackerColumn[]
  /** Whether `columns` differs from the tracker's, so it needs saving. */
  columnsChanged: boolean
  entries: { date: ISODate; values: Record<string, CellValue> }[]
  /** Rows left out because the tracker already holds an identical one. */
  duplicates: number
  /** Cells whose text didn't fit the column's type and were left empty. */
  unreadable: number
  /** Rows whose date couldn't be read and fell back to the default. */
  undated: number
}

/** A row's content, for spotting re-imports of the same file. */
function signature(date: ISODate, values: Record<string, CellValue>, columnIds: string[]): string {
  return JSON.stringify([date, ...columnIds.map((id) => values[id] ?? null)])
}

export function buildImport(
  tracker: Tracker,
  table: string[][],
  plan: HeaderPlan[],
  options: {
    fallbackDate: ISODate
    existingEntries?: { date: ISODate; values: Record<string, CellValue> }[]
    skipDuplicates?: boolean
  },
): ImportResult {
  const rows = table.slice(1)
  // Copied, options included, so growing a choice list never mutates the tracker.
  const columns: TrackerColumn[] = tracker.columns.map((c) =>
    c.options ? { ...c, options: [...c.options] } : { ...c },
  )
  let columnsChanged = false

  // Resolve every plan entry to a concrete column, creating the new ones.
  const sinks: { index: number; column: TrackerColumn }[] = []
  for (const p of plan) {
    const t = p.target
    if (t.type === 'existing') {
      const column = columns.find((c) => c.id === t.columnId)
      if (column) sinks.push({ index: p.index, column })
    } else if (t.type === 'new') {
      const column: TrackerColumn = {
        id: uuidv7(),
        name: t.name.trim(),
        kind: t.kind,
        ...(t.kind === 'select' ? { options: [...(t.options ?? [])] } : {}),
        ...(t.kind === 'number' || t.kind === 'duration' ? { aggregate: 'sum' as const } : {}),
        ...(t.kind === 'checkbox' ? { aggregate: 'count' as const } : {}),
      }
      columns.push(column)
      columnsChanged = true
      sinks.push({ index: p.index, column })
    }
  }
  const dateIndex = plan.find((p) => p.target.type === 'date')?.index

  let unreadable = 0
  let undated = 0
  const entries: ImportResult['entries'] = []

  for (const row of rows) {
    let date = options.fallbackDate
    if (dateIndex !== undefined) {
      const parsed = parseDate(row[dateIndex] ?? '')
      if (parsed) date = parsed
      else undated++
    }

    const values: Record<string, CellValue> = {}
    // Columns this import does not touch still get their typed blank, exactly
    // as a row added in the grid would.
    for (const c of columns) values[c.id] = c.kind === 'checkbox' ? false : null

    for (const { index, column } of sinks) {
      const raw = (row[index] ?? '').trim()
      if (column.kind === 'select' && raw) {
        // A choice the column has never seen is added to it, not thrown away.
        if (!column.options?.includes(raw)) {
          column.options = [...(column.options ?? []), raw]
          columnsChanged = true
        }
        values[column.id] = raw
        continue
      }
      const value = convertCell(column.kind, raw)
      if (raw && (value === null || (column.kind === 'checkbox' && !value && !isFalseWord(raw)))) {
        unreadable++
      }
      values[column.id] = value
    }
    entries.push({ date, values })
  }

  let duplicates = 0
  let kept = entries
  // Compared on the date plus the existing columns this file fills. New
  // columns are left out — rows already in the tracker have nothing in them —
  // and so are existing columns the file doesn't touch, which hold whatever the
  // user typed since and say nothing about whether this row is the same.
  const original = new Set(tracker.columns.map((c) => c.id))
  const ids = sinks.map((s) => s.column.id).filter((id) => original.has(id))
  if (options.skipDuplicates && options.existingEntries?.length && ids.length > 0) {
    const have = new Set(options.existingEntries.map((e) => signature(e.date, e.values, ids)))
    kept = entries.filter((e) => {
      const dup = have.has(signature(e.date, e.values, ids))
      if (dup) duplicates++
      return !dup
    })
  }

  return { columns, columnsChanged, entries: kept, duplicates, unreadable, undated }
}

const isFalseWord = (raw: string) =>
  ['false', 'no', 'n', '0', '✗', '✘', '-', ''].includes(raw.trim().toLowerCase())
