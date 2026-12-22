import { and, inArray } from 'drizzle-orm'
import { failed, unauthorised } from '@/server/session'
import { requestUserId } from '@/server/apiTokens'
import {
  DATA_TABLES,
  coerceRow,
  db,
  isDataTable,
  ownedBy,
  serialiseRow,
} from '@/server/tables'

type Params = { params: Promise<{ table: string }> }

/** Every row of one table belonging to the signed-in user, soft-deleted included. */
export async function GET(request: Request, { params }: Params) {
  const { table } = await params
  if (!isDataTable(table)) return Response.json({ error: 'Unknown table' }, { status: 404 })

  const userId = await requestUserId(request)
  if (!userId) return unauthorised()

  try {
    const rows = await db.select().from(DATA_TABLES[table]).where(ownedBy(table, userId))
    return Response.json(rows.map((r) => serialiseRow(r as Record<string, unknown>)))
  } catch (error) {
    return failed(error)
  }
}

/**
 * Insert rows.
 *
 * `mode: "seed"` skips ids that already exist instead of failing, which is what
 * category seeding and the one-time import both need — a repeat run must be a
 * no-op, not a constraint violation.
 */
export async function POST(request: Request, { params }: Params) {
  const { table } = await params
  if (!isDataTable(table)) return Response.json({ error: 'Unknown table' }, { status: 404 })

  const userId = await requestUserId(request)
  if (!userId) return unauthorised()

  try {
    const body = (await request.json()) as { rows?: unknown[]; mode?: string }
    const incoming = Array.isArray(body.rows) ? body.rows : []
    if (incoming.length === 0) return Response.json({ inserted: 0 })

    const t = DATA_TABLES[table]
    let rows = incoming.map((r) => coerceRow(table, r as Record<string, unknown>, userId))

    if (body.mode === 'seed') {
      const ids = rows.map((r) => r.id as string).filter(Boolean)
      const present = new Set(
        (
          await db
            .select({ id: t.id })
            .from(t)
            .where(and(ownedBy(table, userId), inArray(t.id, ids)))
        ).map((r: { id: string }) => r.id),
      )
      rows = rows.filter((r) => !present.has(r.id as string))
      if (table === 'taskCategories') rows = await scopeBuiltinCategories(rows, userId)
      if (rows.length === 0) return Response.json({ inserted: 0 })
      await db.insert(t).values(rows as never).onConflictDoNothing()
      return Response.json({ inserted: rows.length })
    }

    /*
     * Row by row rather than one batch, because the update half of an upsert
     * has to carry that row's own values — a single statement can only name one
     * SET clause, which would overwrite every conflicting row with the first
     * row's data.
     *
     * Wrapped in a transaction, with a savepoint per row. `ON CONFLICT (id)`
     * only covers the primary key, so a row that collides on a *secondary*
     * unique index — one completion per task per day, one mark per date —
     * still throws. Without the savepoint that failure aborted the whole
     * transaction and left the rows before it committed, so an import of 154
     * completions landed 15 and reported failure. Now the offending row is
     * skipped and counted, and a genuine error still rolls everything back.
     */
    let inserted = 0
    let skipped = 0

    await db.transaction(async (tx) => {
      // Fast path: most batches are brand-new rows (an import, a world's
      // problems), so insert them all in one statement. `DO NOTHING` with no
      // target skips a row that clashes on *any* unique index, so only those
      // rows fall through to the careful per-row upsert below — the outcome is
      // the same, at one round trip instead of three per row.
      const fresh = (await tx
        .insert(t)
        .values(rows as never)
        .onConflictDoNothing()
        .returning({ id: t.id })) as { id: string }[]
      inserted += fresh.length
      const done = new Set(fresh.map((r) => r.id))

      for (const row of rows) {
        if (done.has(row.id as string)) continue
        try {
          const written = await tx.transaction(async (savepoint) =>
            savepoint
              .insert(t)
              .values(row as never)
              .onConflictDoUpdate({
                target: t.id,
                set: row as never,
                // Ids are global, so an id that belongs to another account
                // must not be overwritten (and taken over) by this one.
                setWhere: ownedBy(table, userId),
              })
              .returning({ id: t.id }),
          )
          if (written.length) inserted += 1
          else skipped += 1
        } catch (error) {
          // 23505 is a unique violation: the row already exists under a
          // different id, so the stored one wins and this one is dropped.
          const code = (error as { cause?: { code?: string } })?.cause?.code
          if (code !== '23505') throw error
          skipped += 1
        }
      }
    })

    return Response.json({ inserted, skipped })
  } catch (error) {
    return failed(error)
  }
}

/**
 * Built-in categories arrive with fixed ids like `builtin:dsa`, but ids are
 * global on the server, so the first account to seed would own `builtin:dsa`
 * and every later account would silently get no categories at all. Each
 * account gets its own copy (`builtin:<user>:dsa`) instead, and a name the
 * account already has is skipped, so an older account is never given twins.
 */
async function scopeBuiltinCategories(
  rows: Record<string, unknown>[],
  userId: string,
): Promise<Record<string, unknown>[]> {
  const t = DATA_TABLES.taskCategories
  const mine = (await db
    .select({ name: t.name })
    .from(t)
    .where(ownedBy('taskCategories', userId))) as { name: string }[]
  const names = new Set(mine.map((r) => r.name.trim().toLowerCase()))
  return rows
    .filter((r) => !names.has(String(r.name).trim().toLowerCase()))
    .map((r) => {
      const id = String(r.id)
      return id.startsWith('builtin:') && !id.startsWith(`builtin:${userId}:`)
        ? { ...r, id: `builtin:${userId}:${id.slice('builtin:'.length)}` }
        : r
    })
}
