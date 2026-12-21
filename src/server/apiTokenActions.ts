'use server'

import { and, desc, eq } from 'drizzle-orm'
import { auth } from './auth'
import { db, schema } from './db'
import { displayPrefix, expiryFrom, generateToken, hashToken } from './apiTokens'

/**
 * Settings' API-token actions. Every one is scoped to the signed-in session —
 * a token cannot be used to mint or list other tokens.
 */

export interface ApiTokenInfo {
  id: string
  name: string
  prefix: string
  createdAt: string
  lastUsedAt: string | null
  expiresAt: string | null
}

export interface TokenListResult {
  signedIn: boolean
  tokens: ApiTokenInfo[]
}

export interface CreateTokenResult {
  error?: string
  /** The plaintext token. Returned once, never stored. */
  token?: string
}

const ALLOWED_LIFETIMES = new Set([30, 90, 365])
const MAX_TOKENS = 25

async function sessionUserId(): Promise<string | null> {
  const session = await auth()
  return session?.user?.id ?? null
}

export async function listApiTokens(): Promise<TokenListResult> {
  const userId = await sessionUserId()
  if (!userId) return { signedIn: false, tokens: [] }

  const t = schema.apiTokens
  const rows = await db
    .select({
      id: t.id,
      name: t.name,
      prefix: t.prefix,
      createdAt: t.createdAt,
      lastUsedAt: t.lastUsedAt,
      expiresAt: t.expiresAt,
    })
    .from(t)
    .where(eq(t.userId, userId))
    .orderBy(desc(t.createdAt))

  return {
    signedIn: true,
    tokens: rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
      lastUsedAt: r.lastUsedAt?.toISOString() ?? null,
      expiresAt: r.expiresAt?.toISOString() ?? null,
    })),
  }
}

/** `expiresInDays` is 30, 90, 365, or null for a token that never expires. */
export async function createApiToken(
  name: string,
  expiresInDays: number | null,
): Promise<CreateTokenResult> {
  const userId = await sessionUserId()
  if (!userId) return { error: 'You’re not signed in.' }

  const label = (typeof name === 'string' ? name : '').trim()
  if (!label) return { error: 'Give the token a name.' }
  if (label.length > 60) return { error: 'Keep the name under 60 characters.' }
  if (expiresInDays !== null && !ALLOWED_LIFETIMES.has(expiresInDays)) {
    return { error: 'Pick an expiry from the list.' }
  }

  const existing = await db
    .select({ id: schema.apiTokens.id })
    .from(schema.apiTokens)
    .where(eq(schema.apiTokens.userId, userId))
  if (existing.length >= MAX_TOKENS) {
    return { error: `You already have ${MAX_TOKENS} tokens. Revoke one first.` }
  }

  const token = generateToken()
  await db.insert(schema.apiTokens).values({
    userId,
    name: label,
    tokenHash: hashToken(token),
    prefix: displayPrefix(token),
    expiresAt: expiryFrom(expiresInDays),
  })
  return { token }
}

export async function revokeApiToken(id: string): Promise<{ error?: string }> {
  const userId = await sessionUserId()
  if (!userId) return { error: 'You’re not signed in.' }

  const t = schema.apiTokens
  const deleted = await db
    .delete(t)
    .where(and(eq(t.id, id), eq(t.userId, userId)))
    .returning({ id: t.id })
  return deleted.length ? {} : { error: 'That token no longer exists.' }
}
