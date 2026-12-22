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

  const [row] = await db
    .insert(schema.counters)
    .values({ userId, name, value: 1 })
    .onConflictDoUpdate({
      target: [schema.counters.userId, schema.counters.name],
      set: { value: sql`${schema.counters.value} + 1` },
    })
    .returning({ value: schema.counters.value })

  return Response.json({ value: row.value })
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
