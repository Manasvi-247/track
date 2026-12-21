import { and, eq } from 'drizzle-orm'
import { db, schema } from './db'

/**
 * The tables the data API is allowed to touch, and nothing else.
 *
 * An allow-list rather than a lookup by name: a request for "user" or
 * "account" must not be able to reach the auth tables just because it guessed
 * the string.
 */
export const DATA_TABLES = {
  tasks: schema.tasks,
  taskCategories: schema.taskCategories,
  taskCompletions: schema.taskCompletions,
  taskComments: schema.taskComments,
  taskAttachments: schema.taskAttachments,
  taskActivity: schema.taskActivity,
  trackers: schema.trackers,
  trackerEntries: schema.trackerEntries,
  focusSessions: schema.focusSessions,
  distractions: schema.distractions,
  goals: schema.goals,
  routineTemplates: schema.routineTemplates,
  revisionItems: schema.revisionItems,
  resources: schema.resources,
  notes: schema.notes,
  dayMarks: schema.dayMarks,
  notices: schema.notices,
  worlds: schema.worlds,
  xpEvents: schema.xpEvents,
  badges: schema.badges,
} as const

export type DataTableName = keyof typeof DATA_TABLES

export function isDataTable(name: string): name is DataTableName {
  return Object.prototype.hasOwnProperty.call(DATA_TABLES, name)
}

/** Columns stored as timestamps that arrive from the client as ISO strings. */
const TIMESTAMP_COLUMNS = new Set([
  'createdAt',
  'updatedAt',
  'deletedAt',
  'completedAt',
  'editedAt',
  'at',
  'startedAt',
  'endedAt',
  'earnedAt',
  'lastExportAt',
])

/**
 * Turns a JSON row into something Drizzle can write.
 *
 * The client speaks ISO strings; Postgres wants Dates. Anything unrecognised is
 * dropped rather than passed through, so a client cannot set `userId` and write
 * into someone else's account.
 */
export function coerceRow(
  table: DataTableName,
  raw: Record<string, unknown>,
  userId: string,
): Record<string, unknown> {
  const columns = DATA_TABLES[table]
  const allowed = new Set(Object.keys(columns))
  const out: Record<string, unknown> = {}

  for (const [key, value] of Object.entries(raw)) {
    if (!allowed.has(key)) continue
    // Ownership is taken from the session, never from the payload.
    if (key === 'userId') continue
    if (TIMESTAMP_COLUMNS.has(key)) {
      out[key] = value === null || value === undefined ? null : new Date(value as string)
      continue
    }
    out[key] = value
  }

  out.userId = userId
  return out
}

/** Reverses the coercion so the client keeps seeing ISO strings. */
export function serialiseRow(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(row)) {
    if (key === 'userId') continue
    out[key] = value instanceof Date ? value.toISOString() : value
  }
  return out
}

/** Every query is scoped to the signed-in user. */
export function ownedBy(table: DataTableName, userId: string) {
  return eq(DATA_TABLES[table].userId, userId)
}

export function ownedRow(table: DataTableName, userId: string, id: string) {
  const t = DATA_TABLES[table]
  return and(eq(t.userId, userId), eq(t.id, id))
}

export { db }
