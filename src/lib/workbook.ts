import { repo } from './repo'
import { formatClock } from './date'
import { resolveCategory, categoryMap } from '@/domain/categories'
import { NOTICE_KIND_LABELS } from './types'
import type { Tracker, TrackerEntry } from './types'

/**
 * One workbook, one sheet per thing.
 *
 * CSV has no notion of tabs, so a genuinely single file with separate sheets
 * has to be a real spreadsheet. ExcelJS is imported lazily — it is far bigger
 * than the rest of the app, and only matters the moment someone exports.
 */

/** Excel forbids these in a sheet name, and caps the length at 31. */
function safeSheetName(name: string, taken: Set<string>): string {
  const base = (name.replace(/[\\/*?:[\]]/g, '-').trim() || 'Sheet').slice(0, 31)
  if (!taken.has(base)) {
    taken.add(base)
    return base
  }
  for (let i = 2; i < 100; i++) {
    const candidate = `${base.slice(0, 28)} ${i}`
    if (!taken.has(candidate)) {
      taken.add(candidate)
      return candidate
    }
  }
  return base
}

function cellFor(tracker: Tracker, entry: TrackerEntry, columnId: string): unknown {
  const column = tracker.columns.find((c) => c.id === columnId)
  const value = entry.values[columnId]
  if (value === null || value === undefined) return ''
  // Durations are stored as minutes; a reader wants them as a number they can
  // sum, so they stay numeric with the unit in the header.
  if (column?.kind === 'checkbox') return value ? 'Yes' : 'No'
  return value
}

export async function downloadWorkbook(filename: string): Promise<number> {
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Trackr'
  wb.created = new Date()

  const taken = new Set<string>()

  const addSheet = (name: string, headers: string[], rows: unknown[][]) => {
    const ws = wb.addWorksheet(safeSheetName(name, taken), {
      views: [{ state: 'frozen', ySplit: 1 }],
    })
    ws.addRow(headers)
    ws.getRow(1).font = { bold: true }
    ws.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFF1F4F9' },
    }
    rows.forEach((r) => ws.addRow(r))
    // Size each column to its widest cell, within reason.
    ws.columns.forEach((col, i) => {
      const longest = Math.max(
        headers[i]?.length ?? 10,
        ...rows.map((r) => String(r[i] ?? '').length),
      )
      col.width = Math.min(48, Math.max(10, longest + 2))
    })
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } }
    return ws
  }

  /* -------------------------------------------------------------- tasks */
  const [tasks, categories, completions] = await Promise.all([
    repo.tasks.all(),
    repo.taskCategories.all(),
    repo.taskCompletions.all(),
  ])
  const cats = categoryMap(categories)
  addSheet(
    'Tasks',
    ['Ref', 'Title', 'Category', 'Status', 'Priority', 'Horizon', 'Scheduled', 'Created'],
    tasks.map((t) => [
      t.ref ?? '',
      t.title,
      resolveCategory(cats, t.categoryId).name,
      t.status,
      t.priority,
      t.horizon,
      t.scheduledDate ?? '',
      t.createdAt.slice(0, 10),
    ]),
  )

  addSheet(
    'Task completions',
    ['Date', 'Task', 'Status'],
    completions.map((c) => [
      c.date,
      tasks.find((t) => t.id === c.taskId)?.title ?? c.taskId,
      c.status,
    ]),
  )

  /* ---------------------------------------------------------- deadlines */
  const notices = await repo.notices.all()
  addSheet(
    'Deadlines',
    ['Programme', 'Title', 'Kind', 'Due date', 'Due time', 'Done', 'Notes'],
    notices.map((n) => [
      n.category,
      n.title,
      NOTICE_KIND_LABELS[n.kind],
      n.dueDate,
      n.dueTime ?? '',
      n.done ? 'Yes' : 'No',
      n.notes ?? '',
    ]),
  )

  /* -------------------------------------------------------------- focus */
  const [sessions, distractions] = await Promise.all([
    repo.focusSessions.all(),
    repo.distractions.all(),
  ])
  addSheet(
    'Focus sessions',
    ['Started', 'Ended', 'Duration', 'Minutes', 'Label'],
    sessions
      .filter((s) => s.endedAt)
      .map((s) => [
        s.startedAt.slice(0, 16).replace('T', ' '),
        s.endedAt!.slice(11, 16),
        formatClock(s.durationSec),
        Math.round(s.durationSec / 60),
        s.label ?? '',
      ]),
  )

  addSheet(
    'Distractions',
    ['When', 'Reason', 'Note'],
    distractions.map((d) => [d.at.slice(0, 16).replace('T', ' '), d.reason, d.note ?? '']),
  )

  /* -------------------------------------------------------------- goals */
  const goals = await repo.goals.all()
  addSheet(
    'Goals',
    ['Title', 'Metric', 'Target', 'Start', 'End', 'Status'],
    goals.map((g) => [g.title, g.metric.kind, g.metric.target, g.start, g.end, g.status]),
  )

  /* ----------------------------------------------------------- revision */
  const revision = await repo.revisionItems.all()
  addSheet(
    'Revision',
    ['Title', 'Stage', 'Next due', 'Reviews', 'Source'],
    revision.map((r) => [r.title, r.stage, r.nextDueDate, r.history.length, r.sourceUrl ?? '']),
  )

  /* ----------------------------------------------------------- trackers */
  const [trackers, entries] = await Promise.all([repo.trackers.all(), repo.trackerEntries.all()])
  for (const tracker of trackers) {
    const rows = entries
      .filter((e) => e.trackerId === tracker.id)
      .sort((a, b) => a.date.localeCompare(b.date))
    addSheet(
      tracker.name,
      [
        'Date',
        ...tracker.columns.map((c) => (c.kind === 'duration' ? `${c.name} (min)` : c.name)),
      ],
      rows.map((e) => [e.date, ...tracker.columns.map((c) => cellFor(tracker, e, c.id))]),
    )
  }

  const buffer = await wb.xlsx.writeBuffer()
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)

  return wb.worksheets.length
}

export function workbookFilename(at: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `trackr-${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}.xlsx`
}
