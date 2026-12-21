import { eq } from 'drizzle-orm'
import { unauthorised } from '@/server/session'
import { requestUserId } from '@/server/apiTokens'
import { db, schema } from '@/server/db'
import { DEFAULT_SETTINGS, type NotificationPrefs, type Settings } from '@/lib/types'

/** The columns a client is allowed to write, mapped off real columns not a blob. */
function fromBody(body: Record<string, unknown>) {
  const out: Record<string, unknown> = {}
  const put = (key: keyof Settings, value: unknown) => {
    if (value !== undefined) out[key] = value
  }
  put('displayName', body.displayName)
  put('theme', body.theme)
  put('dayStartHour', body.dayStartHour)
  put('streakMinMinutes', body.streakMinMinutes)
  put('revisionIntervals', body.revisionIntervals)
  put('revisionDailyLimit', body.revisionDailyLimit)
  put('notifications', body.notifications)
  if (body.lastExportAt !== undefined) {
    out.lastExportAt = body.lastExportAt ? new Date(body.lastExportAt as string) : null
  }
  return out
}

/** Settings is one row per user rather than a collection. */
export async function GET(request: Request) {
  const userId = await requestUserId(request)
  if (!userId) return unauthorised()

  const [row] = await db
    .select()
    .from(schema.userSettings)
    .where(eq(schema.userSettings.userId, userId))

  // No row yet reads as the defaults, exactly as the local store behaves.
  if (!row) return Response.json(null)

  const settings: Settings = {
    id: 'settings',
    displayName: row.displayName,
    theme: row.theme as Settings['theme'],
    dayStartHour: row.dayStartHour,
    streakMinMinutes: row.streakMinMinutes,
    revisionIntervals: row.revisionIntervals,
    revisionDailyLimit: row.revisionDailyLimit,
    notifications: row.notifications as NotificationPrefs,
    lastExportAt: row.lastExportAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
  }
  return Response.json(settings)
}

export async function PATCH(request: Request) {
  const userId = await requestUserId(request)
  if (!userId) return unauthorised()

  const patch = fromBody((await request.json()) as Record<string, unknown>)
  const updatedAt = new Date()

  await db
    .insert(schema.userSettings)
    .values({
      userId,
      // A first write has to satisfy the not-null columns that have no default.
      revisionIntervals: DEFAULT_SETTINGS.revisionIntervals,
      notifications: DEFAULT_SETTINGS.notifications,
      ...patch,
      updatedAt,
    } as never)
    .onConflictDoUpdate({
      target: schema.userSettings.userId,
      set: { ...patch, updatedAt } as never,
    })

  return Response.json({ ok: true })
}
