import { sql } from 'drizzle-orm'
import { unauthorised } from '@/server/session'
import { requestUserId } from '@/server/apiTokens'
import { db, schema } from '@/server/db'

/** Only the counters the app actually keeps, so this cannot be used as scratch storage. */
const ALLOWED = new Set(['taskRef'])

/**
 * Hands out the next value of a counter.
 *
 * One statement, so two simultaneous task creates cannot be given the same
 * number — `task_ref_per_user` would reject the second one anyway, but the
 * user would see the failure rather than a retry.
 */
export async function POST(request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params
  if (!ALLOWED.has(name)) return Response.json({ error: 'Unknown counter' }, { status: 404 })

  const userId = await requestUserId(request)
  if (!userId) return unauthorised()

  // `{"count": n}` reserves n values at once (a world's 52 day tasks), so a
  // batch costs one request instead of one per task. `value` is the last of
  // them; the batch is `value - count + 1` … `value`.
  const body = (await request.json().catch(() => ({}))) as { count?: unknown }
  const count = Math.min(1000, Math.max(1, Math.floor(Number(body.count) || 1)))

  const [row] = await db
    .insert(schema.counters)
    .values({ userId, name, value: count })
    .onConflictDoUpdate({
      target: [schema.counters.userId, schema.counters.name],
      set: { value: sql`${schema.counters.value} + ${count}` },
    })
    .returning({ value: schema.counters.value })

  return Response.json({ value: row.value, first: row.value - count + 1 })
}

/**
 * Raises a counter to at least `value`, never lowering it.
 *
 * The migration carries tasks that already own `TRK-1`…`TRK-n` while the
 * account's counter is still zero, so the next task created would be handed
 * `TRK-1` again and collide with the per-user unique index. Called once after
 * an import to move the floor past whatever came in.
 */
export async function PUT(request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params
  if (!ALLOWED.has(name)) return Response.json({ error: 'Unknown counter' }, { status: 404 })

  const userId = await requestUserId(request)
  if (!userId) return unauthorised()

  const { value } = (await request.json()) as { value?: number }
  const floor = Number.isFinite(value) ? Math.floor(value as number) : 0
  if (floor <= 0) return Response.json({ value: 0 })

  const [row] = await db
    .insert(schema.counters)
    .values({ userId, name, value: floor })
    .onConflictDoUpdate({
      target: [schema.counters.userId, schema.counters.name],
      // GREATEST so a re-run of the migration cannot walk the counter backwards.
      set: { value: sql`greatest(${schema.counters.value}, ${floor})` },
    })
    .returning({ value: schema.counters.value })

  return Response.json({ value: row.value })
}
