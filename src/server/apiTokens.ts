import { createHash, randomBytes } from 'node:crypto'
import { and, eq, gt, isNull, lt, or } from 'drizzle-orm'
import { auth } from './auth'
import { db, schema } from './db'

/**
 * Personal API tokens.
 *
 * A token is a bearer credential that acts as its owner, exactly as a session
 * cookie does, so scripts and agents can read and write the account's data
 * without a browser. Only a hash is stored; the plaintext is shown once.
 */

export const TOKEN_PREFIX = 'trk_'
/** How many characters of a token are kept in clear so the owner can recognise it. */
export const DISPLAY_PREFIX_LENGTH = TOKEN_PREFIX.length + 6
/** `last_used_at` is written at most this often, so a burst of requests is one write. */
const TOUCH_INTERVAL_MS = 60_000

/** `trk_` followed by 32 random bytes, base64url (43 characters). */
export function generateToken(): string {
  return TOKEN_PREFIX + randomBytes(32).toString('base64url')
}

/**
 * SHA-256, hex.
 *
 * A fast hash is right here: the input is 256 bits of randomness, so there is
 * nothing for a slow hash to protect against, and it runs on every request.
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex')
}

export function displayPrefix(token: string): string {
  return token.slice(0, DISPLAY_PREFIX_LENGTH)
}

/** Whether a string has the shape of a token this app issues. */
export function looksLikeToken(token: string): boolean {
  return /^trk_[A-Za-z0-9_-]{43}$/.test(token)
}

/**
 * What the `Authorization` header says.
 *
 * - `none`: no header, or a scheme other than Bearer — fall back to the session.
 * - `invalid`: a Bearer header whose value is not a well-formed token.
 * - `token`: a well-formed token, still to be looked up.
 */
export type BearerHeader =
  | { kind: 'none' }
  | { kind: 'invalid' }
  | { kind: 'token'; token: string }

export function parseBearer(header: string | null | undefined): BearerHeader {
  if (!header) return { kind: 'none' }
  const match = /^\s*bearer\s+(.*?)\s*$/i.exec(header)
  if (!match) return { kind: 'none' }
  const token = match[1]
  return looksLikeToken(token) ? { kind: 'token', token } : { kind: 'invalid' }
}

/** Expiry for a lifetime in days; null never expires. */
export function expiryFrom(days: number | null, from: Date = new Date()): Date | null {
  if (days === null) return null
  return new Date(from.getTime() + days * 24 * 60 * 60 * 1000)
}

/**
 * The user a token belongs to, or null if it is unknown or expired.
 *
 * Touches `last_used_at` on the way, but only when it is more than a minute
 * stale, so a seeding script making hundreds of calls does not make hundreds
 * of writes.
 */
export async function userIdFromToken(token: string): Promise<string | null> {
  const t = schema.apiTokens
  const now = new Date()
  const [row] = await db
    .select({ id: t.id, userId: t.userId, lastUsedAt: t.lastUsedAt })
    .from(t)
    .where(and(eq(t.tokenHash, hashToken(token)), or(isNull(t.expiresAt), gt(t.expiresAt, now))))
    .limit(1)
  if (!row) return null

  if (!row.lastUsedAt || now.getTime() - row.lastUsedAt.getTime() > TOUCH_INTERVAL_MS) {
    const stale = new Date(now.getTime() - TOUCH_INTERVAL_MS)
    // The condition is repeated in SQL so concurrent requests write once.
    await db
      .update(t)
      .set({ lastUsedAt: now })
      .where(and(eq(t.id, row.id), or(isNull(t.lastUsedAt), lt(t.lastUsedAt, stale))))
  }
  return row.userId
}

/**
 * The user a request's bearer token belongs to.
 *
 * `undefined` when the request carries no bearer token at all, so the caller
 * can fall back to the session; `null` when it carries one that is not valid.
 */
export async function userIdFromBearer(request: Request): Promise<string | null | undefined> {
  const parsed = parseBearer(request.headers.get('authorization'))
  if (parsed.kind === 'none') return undefined
  if (parsed.kind === 'invalid') return null
  return userIdFromToken(parsed.token)
}

/**
 * Who a data request acts as: its bearer token, else its session cookie.
 *
 * A request that presents a bad token is refused outright rather than falling
 * back to a cookie — a script with a revoked token should fail loudly, not
 * quietly succeed because it happened to run in a signed-in browser.
 */
export async function requestUserId(request: Request): Promise<string | null> {
  const fromToken = await userIdFromBearer(request)
  if (fromToken !== undefined) return fromToken
  const session = await auth()
  return session?.user?.id ?? null
}
