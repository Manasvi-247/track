import { addDaysISO, daysBetween } from '@/lib/date'
import type {
  CellValue,
  DayLoad,
  ISODate,
  TrackerColumn,
  TrackerEntry,
  World,
  WorldDay,
} from '@/lib/types'
import { parseDate } from './csvImport'

/* ------------------------------------------------------------ plan import */

/** A day of a plan as read from a file, before anything is saved. */
export interface DraftDay extends Omit<WorldDay, 'id'> {
  problems: string[]
}

export interface PlanParse {
  days: DraftDay[]
  /** Rows that could not be used, with the reason, for the preview. */
  skipped: { row: number; reason: string }[]
  /** Which recognised field each header was read as; unknown headers are ignored. */
  fields: Partial<Record<PlanField, string>>
}

export type PlanField =
  | 'date'
  | 'load'
  | 'topic'
  | 'classTopics'
  | 'learn'
  | 'practice'
  | 'notes'

/**
 * Header words for each field, checked in order. A header is matched by its
 * first word that appears here, so "Practice (Striver A2Z)" is the practice
 * column and "Class topics covered" the class column.
 */
const FIELD_WORDS: [PlanField, string[]][] = [
  ['date', ['date', 'day', 'when']],
  ['load', ['load', 'intensity', 'type']],
  ['classTopics', ['class', 'lecture', 'covered', 'scaler', 'course']],
  ['learn', ['learn', 'theory', 'algorithm', 'concept', 'read']],
  ['practice', ['practice', 'problem', 'question', 'exercise', 'tasks', 'todo']],
  ['topic', ['topic', 'title', 'subject', 'chapter', 'lesson', 'module', 'unit']],
  ['notes', ['notes', 'note', 'comment', 'remarks']],
]

function fieldFor(header: string): PlanField | null {
  const h = header.toLowerCase()
  for (const [field, words] of FIELD_WORDS) {
    if (words.some((w) => h.includes(w))) return field
  }
  return null
}

export function parseLoad(raw: string): DayLoad {
  const v = raw.trim().toLowerCase()
  if (v.startsWith('heav') || v === 'hard') return 'heavy'
  if (v.startsWith('rev')) return 'revision'
  return 'light'
}

/**
 * Splits a practice cell into problem names.
 *
 * Commas separate problems, but not inside brackets: "Pow(x, n)" is one
 * problem. Semicolons and new lines separate too.
 */
export function splitProblems(raw: string): string[] {
  const out: string[] = []
  let depth = 0
  let cur = ''
  for (const ch of raw) {
    if (ch === '(' || ch === '[') depth++
    if ((ch === ')' || ch === ']') && depth > 0) depth--
    if (depth === 0 && (ch === ',' || ch === ';' || ch === '\n')) {
      out.push(cur)
      cur = ''
    } else cur += ch
  }
  out.push(cur)
  return out.map((s) => s.trim().replace(/\.$/, '')).filter(Boolean)
}

/**
 * Whether a practice cell is an instruction rather than a list. Revision days
 * say things like "redo every unsolved problem, then one timed set"; turning
 * those into checkboxes would make nonsense problems.
 */
function isInstruction(raw: string, load: DayLoad): boolean {
  if (load === 'revision') return true
  const words = raw.trim().split(/\s+/).length
  return splitProblems(raw).length === 1 && words > 8
}

/** Which column (by index) each field is read from; `null` means not in the file. */
export type PlanMapping = Record<PlanField, number | null>

export const PLAN_FIELDS: PlanField[] = [
  'date',
  'load',
  'topic',
  'classTopics',
  'learn',
  'practice',
  'notes',
]

/** The mapping guessed from header names, which the preview lets the user correct. */
export function guessMapping(header: string[]): PlanMapping {
  const mapping = Object.fromEntries(PLAN_FIELDS.map((f) => [f, null])) as PlanMapping
  header.forEach((h, i) => {
    const f = fieldFor(h)
    if (f && mapping[f] === null) mapping[f] = i
  })
  return mapping
}

export interface PlanOptions {
  /** Overrides the guessed mapping, e.g. after the user picked columns by hand. */
  mapping?: PlanMapping
  /**
   * With no date column, row n of the file becomes this date plus n − 1 days,
   * so a plan written as "Day 1, Day 2…" still lands on a calendar.
   */
  startDate?: ISODate | null
}

export function parsePlan(table: string[][], options: PlanOptions = {}): PlanParse {
  const [header = [], ...rows] = table
  const mapping = options.mapping ?? guessMapping(header)
  const fields: Partial<Record<PlanField, string>> = {}
  for (const f of PLAN_FIELDS) {
    const i = mapping[f]
    if (i !== null && i !== undefined) fields[f] = header[i] ?? `Column ${i + 1}`
  }

  const days: DraftDay[] = []
  const skipped: PlanParse['skipped'] = []
  const cell = (row: string[], f: PlanField) => {
    const i = mapping[f]
    return i === null || i === undefined ? '' : (row[i] ?? '').trim()
  }
  const sequential = mapping.date === null

  let n = 0
  rows.forEach((row, i) => {
    const rowNo = i + 2
    let date: ISODate | null
    if (sequential) {
      if (!options.startDate) return
      date = addDaysISO(options.startDate, n)
    } else {
      date = parseDate(cell(row, 'date'))
      if (!date) {
        skipped.push({ row: rowNo, reason: `"${cell(row, 'date')}" isn't a date` })
        return
      }
    }
    if (days.some((d) => d.date === date)) {
      skipped.push({ row: rowNo, reason: `${date} appears twice` })
      return
    }
    n++
    const load = parseLoad(cell(row, 'load'))
    const practice = cell(row, 'practice')
    const instruction = practice && isInstruction(practice, load)
    days.push({
      date,
      load,
      topic: cell(row, 'topic') || cell(row, 'classTopics') || 'Untitled day',
      learn: cell(row, 'learn') || undefined,
      classTopics: cell(row, 'classTopics') || undefined,
      practiceNote: instruction ? practice : undefined,
      notes: cell(row, 'notes') || undefined,
      problems: instruction || !practice ? [] : splitProblems(practice),
    })
  })

  days.sort((a, b) => a.date.localeCompare(b.date))
  return { days, skipped, fields }
}

/* ------------------------------------------------------- tracker scaffold */

/** The columns a new world's problem tracker starts with. */
export function worldColumns(newId: () => string): {
  columns: TrackerColumn[]
  problemColumnId: string
  solvedColumnId: string
} {
  const problemColumnId = newId()
  const solvedColumnId = newId()
  return {
    problemColumnId,
    solvedColumnId,
    columns: [
      { id: problemColumnId, name: 'Problem', kind: 'text' },
      { id: solvedColumnId, name: 'Solved', kind: 'checkbox', aggregate: 'count' },
      { id: newId(), name: 'Time taken', kind: 'duration', aggregate: 'sum' },
      { id: newId(), name: 'Difficulty', kind: 'select', options: ['Easy', 'Medium', 'Hard'] },
      { id: newId(), name: 'Link', kind: 'url' },
      { id: newId(), name: 'Notes', kind: 'text' },
    ],
  }
}

/** One tracker row per problem, dated to its plan day and not yet solved. */
export function problemRows(
  days: DraftDay[],
  problemColumnId: string,
  solvedColumnId: string,
): { date: ISODate; values: Record<string, CellValue> }[] {
  return days.flatMap((d) =>
    d.problems.map((p) => ({
      date: d.date,
      values: { [problemColumnId]: p, [solvedColumnId]: false },
    })),
  )
}

/* -------------------------------------------------------------- progress */

export interface DayProgress {
  day: WorldDay
  problems: TrackerEntry[]
  solved: number
  total: number
  /** Every problem ticked, or a day with none whose date has passed. */
  done: boolean
}

const isSolved = (e: TrackerEntry, solvedColumnId: string) => {
  const v = e.values[solvedColumnId]
  return v === true || (typeof v === 'number' && v > 0)
}

/** The world's live problem rows, grouped by date. */
export function problemsByDate(world: World, entries: TrackerEntry[]): Map<ISODate, TrackerEntry[]> {
  const map = new Map<ISODate, TrackerEntry[]>()
  for (const e of entries) {
    if (e.deletedAt || e.trackerId !== world.trackerId) continue
    const list = map.get(e.date) ?? []
    list.push(e)
    map.set(e.date, list)
  }
  return map
}

export function dayProgress(
  world: World,
  entries: TrackerEntry[],
  onDate: ISODate,
): DayProgress[] {
  const byDate = problemsByDate(world, entries)
  return [...world.days]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((day) => {
      const problems = byDate.get(day.date) ?? []
      const solved = problems.filter((e) => isSolved(e, world.solvedColumnId)).length
      const total = problems.length
      return {
        day,
        problems,
        solved,
        total,
        done: total > 0 ? solved === total : day.date < onDate,
      }
    })
}

export function solvedOf(world: World, e: TrackerEntry): boolean {
  return isSolved(e, world.solvedColumnId)
}

export type WorldPace = 'not-started' | 'ahead' | 'on-track' | 'behind' | 'done' | 'ended'

export interface WorldSummary {
  solved: number
  total: number
  /** Problems planned on days up to and including today. */
  dueSoFar: number
  /** Unsolved problems from days before today. */
  backlog: number
  daysDone: number
  dayCount: number
  pace: WorldPace
  /** The plan day for `onDate`, or the next one if today has none. */
  current: DayProgress | null
  daysLeft: number
}

export function summarise(world: World, entries: TrackerEntry[], onDate: ISODate): WorldSummary {
  const days = dayProgress(world, entries, onDate)
  let solved = 0
  let total = 0
  let dueSoFar = 0
  let backlog = 0
  let solvedDue = 0
  for (const d of days) {
    solved += d.solved
    total += d.total
    if (d.day.date <= onDate) {
      dueSoFar += d.total
      solvedDue += d.solved
    }
    if (d.day.date < onDate) backlog += d.total - d.solved
  }
  const current =
    days.find((d) => d.day.date === onDate) ?? days.find((d) => d.day.date > onDate) ?? null

  let pace: WorldPace
  if (total > 0 && solved >= total) pace = 'done'
  else if (onDate < world.start) pace = 'not-started'
  else if (onDate > world.end) pace = 'ended'
  // Today's problems are still in reach, so only earlier days count against pace.
  else if (backlog === 0) pace = solved > solvedDue ? 'ahead' : 'on-track'
  else pace = 'behind'

  return {
    solved,
    total,
    dueSoFar,
    backlog,
    daysDone: days.filter((d) => d.done).length,
    dayCount: days.length,
    pace,
    current,
    daysLeft: Math.max(0, daysBetween(onDate, world.end)),
  }
}

/** Days from the first Monday on or before `start` to `end`, for a calendar grid. */
export function roadmapWeeks(world: World): (ISODate | null)[][] {
  const weeks: (ISODate | null)[][] = []
  if (!world.start || !world.end) return weeks
  const startDow = (new Date(world.start + 'T00:00:00').getDay() + 6) % 7
  let week: (ISODate | null)[] = Array(startDow).fill(null)
  for (let d = world.start; d <= world.end; d = addDaysISO(d, 1)) {
    week.push(d)
    if (week.length === 7) {
      weeks.push(week)
      week = []
    }
  }
  if (week.length) weeks.push([...week, ...Array(7 - week.length).fill(null)])
  return weeks
}

/** The months a plan touches, as `YYYY-MM`, in order. */
export function planMonths(world: Pick<World, 'start' | 'end'>): string[] {
  if (!world.start || !world.end || world.end < world.start) return []
  const months: string[] = []
  let [y, m] = world.start.slice(0, 7).split('-').map(Number)
  const last = world.end.slice(0, 7)
  for (;;) {
    const key = `${y}-${String(m).padStart(2, '0')}`
    months.push(key)
    if (key >= last) break
    m++
    if (m > 12) {
      m = 1
      y++
    }
  }
  return months
}

/** Every day of a month (`YYYY-MM`) in Monday-first weeks, padded with nulls. */
export function monthWeeks(month: string): (ISODate | null)[][] {
  const first: ISODate = `${month}-01`
  const lead = (new Date(first + 'T00:00:00').getDay() + 6) % 7
  const cells: (ISODate | null)[] = Array(lead).fill(null)
  for (let d = first; d.startsWith(month); d = addDaysISO(d, 1)) cells.push(d)
  while (cells.length % 7) cells.push(null)
  const weeks: (ISODate | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}

/** The month to show first: today's, if the plan covers it, else the nearest end. */
export function initialMonth(world: Pick<World, 'start' | 'end'>, onDate: ISODate): string {
  const months = planMonths(world)
  const now = onDate.slice(0, 7)
  if (months.includes(now)) return now
  return now < (months[0] ?? now) ? (months[0] ?? now) : (months[months.length - 1] ?? now)
}
