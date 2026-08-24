import { repo } from './repo'
import { getDb, isBrowser } from './db'
import { now, uuidv7 } from './id'
import { addDaysISO, today } from './date'
import { ensureCategories } from '@/domain/categories'
import { TRACKER_PRESETS, columnsFromPreset } from '@/domain/trackers'
import type { CellValue, ISODate } from './types'

/**
 * Sample data, for trying the app out before you have any of your own.
 *
 * Deterministic: the same seed always produces the same history, so a chart
 * that looked wrong can be reproduced exactly rather than described from
 * memory. Everything is written through the repository, so the sample data is
 * ordinary data — it exports, restores and deletes like anything else.
 */

/** Mulberry32 — small, fast, and repeatable across runs. */
function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const pick = <T,>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]
const between = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1))

/** An instant on a given day, at a given hour. */
function at(daysAgo: number, hour: number, minute = 0): string {
  const d = new Date()
  d.setDate(d.getDate() - daysAgo)
  d.setHours(hour, minute, 0, 0)
  return d.toISOString()
}

export interface SeedSummary {
  days: number
  sessions: number
  tasks: number
  completions: number
  distractions: number
  trackerRows: number
  notices: number
  goals: number
  revisionItems: number
  resources: number
  notes: number
}

const TASK_TITLES = [
  'Solve 2 LeetCode mediums',
  'Take U Forward · graphs',
  'Revise DBMS normal forms',
  'OS chapter 4 notes',
  'Write DAA assignment',
  'Compiler design lecture',
  'Practise SQL joins',
  'Network layer reading',
  'System design: rate limiter',
  'Discrete maths problem set',
]

const LEETCODE = [
  ['Two Sum', 'Easy', 'Arrays'],
  ['Valid Parentheses', 'Easy', 'Stack'],
  ['Merge Intervals', 'Medium', 'Sorting'],
  ['Course Schedule', 'Medium', 'Graphs'],
  ['Number of Islands', 'Medium', 'Graphs'],
  ['LRU Cache', 'Medium', 'Design'],
  ['Word Ladder', 'Hard', 'Graphs'],
  ['Median of Two Arrays', 'Hard', 'Binary search'],
  ['Trapping Rain Water', 'Hard', 'Two pointers'],
  ['Longest Substring', 'Medium', 'Sliding window'],
] as const

/**
 * Writes roughly three months of plausible history.
 *
 * Adds to whatever is already there rather than replacing it — wiping a real
 * database to make a demo look tidy is not a trade the app gets to make on
 * the user's behalf.
 */
export async function seedSampleData(days = 90): Promise<SeedSummary> {
  if (!isBrowser) throw new Error('Sample data can only be written in the browser')

  const r = rng(20260817)
  const start = today(0)
  await ensureCategories()
  const categories = await repo.taskCategories.all()
  const catId = (name: string) =>
    categories.find((c) => c.name === name)?.id ?? categories[0]?.id ?? ''

  const summary: SeedSummary = {
    days,
    sessions: 0,
    tasks: 0,
    completions: 0,
    distractions: 0,
    trackerRows: 0,
    notices: 0,
    goals: 0,
    revisionItems: 0,
    resources: 0,
    notes: 0,
  }

  /* ------------------------------------------------------------- tasks */
  const taskIds: string[] = []
  for (const title of TASK_TITLES) {
    const task = await repo.tasks.create({
      ref: `TRK-${taskIds.length + 1}`,
      title,
      categoryId: catId(pick(r, ['DSA', 'Reading', 'Exam prep', 'Homework', 'Project'])),
      status: 'todo',
      priority: pick(r, ['low', 'medium', 'high', 'urgent'] as const),
      horizon: 'daily',
      scheduledDate: start,
    })
    taskIds.push(task.id)
    summary.tasks++
  }

  /* ------------------------------- sessions, completions, distractions */
  const sessions: Parameters<typeof repo.focusSessions.createMany>[0] = []
  const completions: Parameters<typeof repo.taskCompletions.createMany>[0] = []
  const distractions: Parameters<typeof repo.distractions.createMany>[0] = []
  const dayMarks: Parameters<typeof repo.dayMarks.createMany>[0] = []

  for (let back = days - 1; back >= 0; back--) {
    const date = addDaysISO(start, -back)
    const weekday = new Date(date).getDay()

    // A believable week: lighter on Sundays, the odd day missed entirely,
    // and a weekday here and there lost to the office.
    if (weekday === 0 && r() < 0.5) continue
    if (r() < 0.12) continue
    if (weekday >= 1 && weekday <= 5 && r() < 0.06) {
      dayMarks.push({ date, kind: 'office' })
      continue
    }

    const count = r() < 0.25 ? 2 : 1
    for (let i = 0; i < count; i++) {
      // Mostly evenings, some mornings, the occasional late night.
      const hour = r() < 0.55 ? between(r, 19, 22) : r() < 0.8 ? between(r, 9, 12) : between(r, 14, 17)
      const minutes = between(r, 20, 115)
      sessions.push({
        startedAt: at(back, hour, between(r, 0, 45)),
        endedAt: at(back, hour + 1, between(r, 0, 55)),
        durationSec: minutes * 60,
        label: pick(r, ['DSA', 'Revision', 'Assignment', 'Reading', 'Project']),
      })
      summary.sessions++

      if (r() < 0.45) {
        distractions.push({
          sessionId: null,
          at: at(back, hour, between(r, 5, 55)),
          reason: pick(r, ['phone', 'social', 'people', 'snack', 'daydream', 'other'] as const),
        })
        summary.distractions++
      }
    }

    // One completion per task per day. Picking at random used to let the same
    // task be marked done twice on one date, which double-counts its XP and
    // its contribution to the day's total.
    const doneToday = new Set<string>()
    for (let i = 0; i < between(r, 1, 4); i++) {
      const taskId = pick(r, taskIds)
      if (doneToday.has(taskId)) continue
      doneToday.add(taskId)
      completions.push({
        taskId,
        date,
        status: 'done',
        completedAt: at(back, 21),
      })
      summary.completions++
    }
  }

  await repo.focusSessions.createMany(sessions)
  await repo.taskCompletions.createMany(completions)
  await repo.distractions.createMany(distractions)
  await repo.dayMarks.createMany(dayMarks)

  /* ---------------------------------------------------------- trackers */
  const lcPreset = TRACKER_PRESETS.find((p) => p.key === 'leetcode')!
  const lcColumns = columnsFromPreset(lcPreset)
  const leetcode = await repo.trackers.create({
    name: 'LeetCode',
    color: lcPreset.tone,
    columns: lcColumns,
  })
  const col = (name: string) => lcColumns.find((c) => c.name === name)!.id

  const lcRows: Parameters<typeof repo.trackerEntries.createMany>[0] = []
  for (let i = 0; i < 34; i++) {
    const [problem, difficulty, topic] = LEETCODE[i % LEETCODE.length]
    const values: Record<string, CellValue> = {
      [col('Problem')]: `${problem}${i >= LEETCODE.length ? ` (${Math.floor(i / LEETCODE.length) + 1})` : ''}`,
      [col('Difficulty')]: difficulty,
      [col('Topic')]: topic,
      [col('Time taken')]: between(r, 8, 95),
      [col('Solved')]: r() < 0.72,
      [col('Link')]: `https://leetcode.com/problems/${problem.toLowerCase().replace(/ /g, '-')}/`,
    }
    lcRows.push({ trackerId: leetcode.id, date: addDaysISO(start, -between(r, 0, days - 1)), values })
    summary.trackerRows++
  }
  await repo.trackerEntries.createMany(lcRows)

  const tufPreset = TRACKER_PRESETS.find((p) => p.key === 'tuf')!
  const tufColumns = columnsFromPreset(tufPreset)
  const tuf = await repo.trackers.create({
    name: 'Take U Forward',
    color: tufPreset.tone,
    columns: tufColumns,
  })
  const tcol = (name: string) => tufColumns.find((c) => c.name === name)!.id

  const tufRows: Parameters<typeof repo.trackerEntries.createMany>[0] = []
  for (let i = 0; i < 22; i++) {
    tufRows.push({
      trackerId: tuf.id,
      date: addDaysISO(start, -between(r, 0, days - 1)),
      values: {
        [tcol('Step')]: `Step ${between(r, 1, 17)}`,
        [tcol('Lecture')]: pick(r, ['Sorting', 'Arrays', 'Binary search', 'Graphs', 'DP', 'Trees']),
        [tcol('Done')]: r() < 0.65,
        [tcol('Notes')]: r() < 0.3 ? 'Revisit the edge cases' : '',
      },
    })
    summary.trackerRows++
  }
  await repo.trackerEntries.createMany(tufRows)

  /* --------------------------------------------------------- deadlines */
  const notices: Parameters<typeof repo.notices.createMany>[0] = [
    { title: 'DBMS mid-sem', kind: 'exam', category: 'BITS', dueDate: addDaysISO(start, 6), dueTime: '09:00', done: false, completedAt: null },
    { title: 'Scholarship form closes', kind: 'form', category: 'SST', dueDate: addDaysISO(start, 1), dueTime: '17:00', done: false, completedAt: null, notes: 'Needs the fee receipt attached' },
    { title: 'DAA assignment 3', kind: 'assignment', category: 'BITS', dueDate: addDaysISO(start, 0), dueTime: '23:59', done: false, completedAt: null },
    { title: 'OS lab record', kind: 'assignment', category: 'SST', dueDate: addDaysISO(start, -2), dueTime: null, done: false, completedAt: null },
    { title: 'Networks quiz', kind: 'test', category: 'SST', dueDate: addDaysISO(start, 12), dueTime: '11:30', done: false, completedAt: null },
    { title: 'Course registration', kind: 'form', category: 'BITS', dueDate: addDaysISO(start, -9), dueTime: null, done: true, completedAt: now() },
  ]
  await repo.notices.createMany(notices)
  summary.notices = notices.length

  /* ------------------------------------------------------------- goals */
  const solvedColumn = col('Solved')
  const goals: Parameters<typeof repo.goals.createMany>[0] = [
    { title: '50 LeetCode problems', start: addDaysISO(start, -40), end: addDaysISO(start, 50), metric: { kind: 'tracker-column-sum', target: 50, trackerId: leetcode.id, columnId: solvedColumn }, status: 'active' },
    { title: 'Focus 60 hours this term', start: addDaysISO(start, -60), end: addDaysISO(start, 30), metric: { kind: 'focus-minutes', target: 3600 }, status: 'active' },
    { title: 'Read 6 papers', start: addDaysISO(start, -20), end: addDaysISO(start, 40), metric: { kind: 'manual', target: 6 }, manualValue: 2, status: 'active' },
  ]
  await repo.goals.createMany(goals)
  summary.goals = goals.length

  /* ---------------------------------------------------------- revision */
  const revisionTitles = [
    'Dijkstra vs Bellman-Ford',
    'Normal forms 1NF to BCNF',
    'TCP three-way handshake',
    'Sliding window template',
    'Deadlock: the four conditions',
    'Topological sort',
    'B-tree vs B+ tree',
  ]
  const revision: Parameters<typeof repo.revisionItems.createMany>[0] = revisionTitles.map(
    (title, i) => {
      const stage = between(r, 0, 3)
      return {
        title,
        stage,
        // Some due now, some scheduled ahead — enough to make a queue.
        nextDueDate: (i < 3 ? addDaysISO(start, -between(r, 0, 2)) : addDaysISO(start, between(r, 1, 14))) as ISODate,
        history: Array.from({ length: between(r, 0, 4) }, (_, h) => ({
          date: addDaysISO(start, -(h + 1) * 3),
          result: pick(r, ['ok', 'ok', 'easy', 'again'] as const),
        })),
      }
    },
  )
  await repo.revisionItems.createMany(revision)
  summary.revisionItems = revision.length

  /* ----------------------------------------------------------- library */
  const resources: Parameters<typeof repo.resources.createMany>[0] = [
    { title: 'Graph algorithms, visually', url: 'https://www.youtube.com/watch?v=graphs', kind: 'video', tags: ['dsa', 'graphs'], status: 'in-progress', rating: 4, notes: 'Best explanation of Dijkstra I have found' },
    { title: 'Designing Data-Intensive Applications', url: 'https://dataintensive.net/', kind: 'book', tags: ['systems', 'databases'], status: 'in-progress', rating: 5 },
    { title: 'Operating Systems: Three Easy Pieces', url: 'https://pages.cs.wisc.edu/~remzi/OSTEP/', kind: 'book', tags: ['os'], status: 'to-consume', rating: null },
    { title: 'SQL joins explained', url: 'https://example.com/sql-joins', kind: 'article', tags: ['databases'], status: 'done', rating: 3 },
    { title: 'Take U Forward A2Z sheet', url: 'https://takeuforward.org/', kind: 'course', tags: ['dsa'], status: 'in-progress', rating: 5, notes: 'The whole plan lives here' },
    { title: 'Computer Networking top-down', kind: 'pdf', tags: ['networks'], status: 'to-consume', rating: null },
  ]
  await repo.resources.createMany(resources)

  const notes: Parameters<typeof repo.notes.createMany>[0] = [
    {
      title: 'Dijkstra vs Bellman-Ford',
      body: '# When to use which\n\n- **Dijkstra** needs non-negative weights and a `priority queue`\n- **Bellman-Ford** copes with negatives and detects cycles\n\n> Bellman-Ford is O(VE), so reach for it only when you must.',
      tags: ['graphs', 'dsa'],
      pinned: true,
    },
    {
      title: 'Normal forms, briefly',
      body: '1. **1NF** — atomic values only\n2. **2NF** — no partial dependency on a composite key\n3. **3NF** — no transitive dependency\n4. **BCNF** — every determinant is a candidate key',
      tags: ['databases'],
      pinned: false,
    },
    {
      title: 'Sliding window template',
      body: 'Grow the right edge, shrink the left while the window is invalid.\n\n```\nfor r in range(n):\n    add(r)\n    while invalid():\n        remove(l); l += 1\n    best = max(best, r - l + 1)\n```',
      tags: ['dsa', 'patterns'],
      pinned: false,
    },
    {
      title: 'Deadlock: the four conditions',
      body: 'All four must hold at once:\n\n- mutual exclusion\n- hold and wait\n- no preemption\n- circular wait\n\nBreak any one and deadlock cannot occur.',
      tags: ['os'],
      pinned: false,
    },
  ]
  await repo.notes.createMany(notes)
  summary.resources = resources.length
  summary.notes = notes.length

  /* ---------------------------------------------------------------- xp */
  const xp: Parameters<typeof repo.xpEvents.createMany>[0] = []
  for (const c of completions) {
    xp.push({ at: c.completedAt ?? now(), amount: 10, reason: 'task-completed', refId: null })
  }
  for (const s of sessions) {
    xp.push({
      at: s.startedAt,
      amount: Math.floor(s.durationSec / 300),
      reason: 'focus-time',
      refId: null,
    })
  }
  await repo.xpEvents.createMany(xp)

  return summary
}

/** Removes everything and starts over, for when the sample data has served its purpose. */
export async function wipeEverything(): Promise<void> {
  if (!isBrowser) return
  const db = getDb()
  await Promise.all(db.tables.map((t) => t.clear()))
}

export { uuidv7 }
