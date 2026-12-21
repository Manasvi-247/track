'use server'

import { randomBytes } from 'node:crypto'
import { and, eq, ne } from 'drizzle-orm'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { auth } from './auth'
import { db, schema } from './db'
import {
  MAX_FAILED_ATTEMPTS,
  burnDecoyHash,
  hashPassword,
  lockoutMs,
  normaliseUsername,
  passwordProblem,
  usernameProblem,
  verifyPassword,
} from './password'

/**
 * Username-and-password sign-in, beside Google.
 *
 * Auth.js's own Credentials provider only issues JWT sessions, and this app
 * keeps sessions in the database so that signing out — or changing the shared
 * password — takes effect at once. So instead of switching every sign-in to
 * JWTs, a successful password check writes an ordinary row into the same
 * `session` table the Google flow uses and sets the same cookie. From then on
 * `auth()`, sign-out and the route gate cannot tell the two apart.
 */

/** Auth.js's default session lifetime; it slides forward as the session is used. */
const SESSION_MAX_AGE_S = 30 * 24 * 60 * 60

export interface FormState {
  error?: string
  /** Which field the error belongs to, so the form can highlight it. */
  field?: 'username' | 'password' | 'confirm'
  ok?: boolean
}

const str = (form: FormData, key: string) => {
  const v = form.get(key)
  return typeof v === 'string' ? v : ''
}

const safeDestination = (next: string) => (next.startsWith('/app') ? next : '/app')

/**
 * Mirrors how Auth.js names its cookie: `__Secure-` once the site is served
 * over https, plain otherwise. Getting this wrong would set a cookie that
 * `auth()` never reads, and the sign-in would appear to do nothing.
 */
async function sessionCookieName(): Promise<{ name: string; secure: boolean }> {
  let secure: boolean
  if (process.env.AUTH_URL) {
    secure = process.env.AUTH_URL.startsWith('https:')
  } else {
    const h = await headers()
    secure = (h.get('x-forwarded-proto') ?? '').split(',')[0].trim() === 'https'
  }
  return {
    name: secure ? '__Secure-authjs.session-token' : 'authjs.session-token',
    secure,
  }
}

async function startSession(userId: string): Promise<string> {
  const sessionToken = randomBytes(32).toString('hex')
  const expires = new Date(Date.now() + SESSION_MAX_AGE_S * 1000)
  await db.insert(schema.sessions).values({ sessionToken, userId, expires })

  const { name, secure } = await sessionCookieName()
  ;(await cookies()).set(name, sessionToken, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure,
    expires,
  })
  return sessionToken
}

const isUniqueViolation = (error: unknown) =>
  (error as { cause?: { code?: string } })?.cause?.code === '23505' ||
  (error as { code?: string })?.code === '23505'

/* -------------------------------------------------------------- sign in */

export async function signInWithPassword(_prev: FormState, form: FormData): Promise<FormState> {
  const username = normaliseUsername(str(form, 'username'))
  const password = str(form, 'password')
  const destination = safeDestination(str(form, 'next'))

  if (!username || !password) return { error: 'Enter your username and password.' }

  const [login] = await db
    .select()
    .from(schema.passwordLogins)
    .where(eq(schema.passwordLogins.username, username))

  // Same wording either way, so the form does not confirm which usernames exist.
  const wrong: FormState = { error: 'That username and password don’t match.' }

  if (!login) {
    await burnDecoyHash(password)
    return wrong
  }

  if (login.lockedUntil && login.lockedUntil > new Date()) {
    const minutes = Math.ceil((login.lockedUntil.getTime() - Date.now()) / 60_000)
    return {
      error: `Too many wrong passwords. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
    }
  }

  if (!(await verifyPassword(password, login.passwordHash))) {
    const failedAttempts = login.failedAttempts + 1
    const wait = lockoutMs(failedAttempts)
    await db
      .update(schema.passwordLogins)
      .set({ failedAttempts, lockedUntil: wait > 0 ? new Date(Date.now() + wait) : null })
      .where(eq(schema.passwordLogins.userId, login.userId))
    if (failedAttempts >= MAX_FAILED_ATTEMPTS) {
      return { error: `Too many wrong passwords. Try again in ${wait / 60_000} minutes.` }
    }
    return wrong
  }

  if (login.failedAttempts > 0 || login.lockedUntil) {
    await db
      .update(schema.passwordLogins)
      .set({ failedAttempts: 0, lockedUntil: null })
      .where(eq(schema.passwordLogins.userId, login.userId))
  }

  await startSession(login.userId)
  redirect(destination)
}

/* -------------------------------------------------------------- sign up */

/**
 * Creates a brand-new, empty account that signs in with a password.
 *
 * To share an account that already exists — the Google one, say — set a
 * username and password on it from Settings instead.
 */
export async function signUpWithPassword(_prev: FormState, form: FormData): Promise<FormState> {
  const username = normaliseUsername(str(form, 'username'))
  const password = str(form, 'password')
  const destination = safeDestination(str(form, 'next'))

  const badName = usernameProblem(username)
  if (badName) return { error: badName, field: 'username' }
  const badPassword = passwordProblem(password)
  if (badPassword) return { error: badPassword, field: 'password' }
  if (password !== str(form, 'confirm')) {
    return { error: 'The two passwords don’t match.', field: 'confirm' }
  }

  const passwordHash = await hashPassword(password)
  let userId: string
  try {
    userId = await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(schema.users)
        .values({ name: username })
        .returning({ id: schema.users.id })
      await tx.insert(schema.passwordLogins).values({ userId: user.id, username, passwordHash })
      return user.id
    })
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { error: 'That username is taken.', field: 'username' }
    }
    throw error
  }

  await startSession(userId)
  redirect(destination)
}

/* ------------------------------------------------- the signed-in account */

export interface PasswordLoginInfo {
  signedIn: boolean
  username: string | null
}

export async function getPasswordLogin(): Promise<PasswordLoginInfo> {
  const session = await auth()
  const userId = session?.user?.id
  if (!userId) return { signedIn: false, username: null }

  const [login] = await db
    .select({ username: schema.passwordLogins.username })
    .from(schema.passwordLogins)
    .where(eq(schema.passwordLogins.userId, userId))
  return { signedIn: true, username: login?.username ?? null }
}

/** The session row behind this request, so it can be spared when others are revoked. */
async function currentSessionToken(): Promise<string | null> {
  const { name } = await sessionCookieName()
  return (await cookies()).get(name)?.value ?? null
}

/**
 * Sets or changes the username and password on the signed-in account.
 *
 * Changing the password signs out every other device, which is the point of
 * changing a shared password: whoever had the old one should lose access now,
 * not when their session happens to expire.
 */
export async function savePasswordLogin(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await auth()
  const userId = session?.user?.id
  if (!userId) return { error: 'You’re not signed in.' }

  const username = normaliseUsername(str(form, 'username'))
  const password = str(form, 'password')

  const badName = usernameProblem(username)
  if (badName) return { error: badName, field: 'username' }
  const badPassword = passwordProblem(password)
  if (badPassword) return { error: badPassword, field: 'password' }
  if (password !== str(form, 'confirm')) {
    return { error: 'The two passwords don’t match.', field: 'confirm' }
  }

  const passwordHash = await hashPassword(password)
  const now = new Date()
  try {
    await db
      .insert(schema.passwordLogins)
      .values({ userId, username, passwordHash })
      .onConflictDoUpdate({
        target: schema.passwordLogins.userId,
        set: { username, passwordHash, failedAttempts: 0, lockedUntil: null, updatedAt: now },
      })
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { error: 'That username is taken.', field: 'username' }
    }
    throw error
  }

  await revokeOtherSessions(userId)
  return { ok: true }
}

/** Stops the account opening with a password; Google sign-in is unaffected. */
export async function removePasswordLogin(): Promise<FormState> {
  const session = await auth()
  const userId = session?.user?.id
  if (!userId) return { error: 'You’re not signed in.' }

  // An account with no Google link would have no way back in at all.
  const [google] = await db
    .select({ provider: schema.accounts.provider })
    .from(schema.accounts)
    .where(eq(schema.accounts.userId, userId))
    .limit(1)
  if (!google) {
    return { error: 'This account has no Google sign-in, so the password is its only way in.' }
  }

  await db.delete(schema.passwordLogins).where(eq(schema.passwordLogins.userId, userId))
  await revokeOtherSessions(userId)
  return { ok: true }
}

async function revokeOtherSessions(userId: string) {
  const keep = await currentSessionToken()
  await db
    .delete(schema.sessions)
    .where(
      keep
        ? and(eq(schema.sessions.userId, userId), ne(schema.sessions.sessionToken, keep))
        : eq(schema.sessions.userId, userId),
    )
}
