import { failed, unauthorised } from '@/server/session'
import { requestUserId } from '@/server/apiTokens'
import { DATA_TABLES, coerceRow, db, isDataTable, ownedRow } from '@/server/tables'

type Params = { params: Promise<{ table: string; id: string }> }

/** Patch one row. Unknown columns and `userId` are stripped by `coerceRow`. */
export async function PATCH(request: Request, { params }: Params) {
  const { table, id } = await params
  if (!isDataTable(table)) return Response.json({ error: 'Unknown table' }, { status: 404 })

  const userId = await requestUserId(request)
  if (!userId) return unauthorised()

  const patch = coerceRow(table, (await request.json()) as Record<string, unknown>, userId)
  // The id and owner are addressed by the WHERE clause; letting them through
  // would allow a rename into another row.
  delete patch.id
  delete patch.userId
  delete patch.createdAt

  try {
    const updated = await db
      .update(DATA_TABLES[table])
      .set({ ...patch, updatedAt: new Date() } as never)
      .where(ownedRow(table, userId, id))
      .returning({ id: DATA_TABLES[table].id })

    if (updated.length === 0) return Response.json({ error: 'Not found' }, { status: 404 })
    return Response.json({ ok: true })
  } catch (error) {
    return failed(error)
  }
}

/**
 * Soft-delete by default; `?hard=1` drops the row.
 *
 * Hard deletes exist only for import and compaction — everything the user does
 * is reversible.
 */
export async function DELETE(request: Request, { params }: Params) {
  const { table, id } = await params
  if (!isDataTable(table)) return Response.json({ error: 'Unknown table' }, { status: 404 })

  const userId = await requestUserId(request)
  if (!userId) return unauthorised()

  const t = DATA_TABLES[table]
  const where = ownedRow(table, userId, id)

  try {
    if (new URL(request.url).searchParams.get('hard') === '1') {
      await db.delete(t).where(where)
      return Response.json({ ok: true })
    }

    const ts = new Date()
    await db.update(t).set({ deletedAt: ts, updatedAt: ts } as never).where(where)
    return Response.json({ ok: true })
  } catch (error) {
    return failed(error)
  }
}
