import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto'

/**
 * Password hashing and the rules a username or password has to meet.
 *
 * scrypt from Node itself rather than a bcrypt/argon2 package: it is memory-
 * hard, needs no native build step on a serverless host, and adds nothing to
 * the dependency tree. The parameters are written into every hash, so they can
 * be raised later without invalidating the hashes already stored.
 */

const scrypt = (password: string, salt: Buffer, keylen: number, options: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) =>
    scryptCb(password, salt, keylen, options, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  )

/** OWASP's floor for scrypt: N=2^17 is better still, but 2^15 keeps a cold start snappy. */
const PARAMS = { N: 32768, r: 8, p: 1 }
const KEY_LENGTH = 64
// N·r·128 bytes, plus headroom — Node's default cap is 32 MiB, exactly this.
const MAX_MEM = 64 * 1024 * 1024

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await scrypt(password, salt, KEY_LENGTH, { ...PARAMS, maxmem: MAX_MEM })
  return ['scrypt', PARAMS.N, PARAMS.r, PARAMS.p, salt.toString('base64'), key.toString('base64')].join('$')
}

/** Constant-time comparison; a malformed stored hash simply fails to match. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$')
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false
  const [, n, r, p, saltB64, keyB64] = parts
  const expected = Buffer.from(keyB64, 'base64')
  if (expected.length === 0) return false

  try {
    const actual = await scrypt(password, Buffer.from(saltB64, 'base64'), expected.length, {
      N: Number(n),
      r: Number(r),
      p: Number(p),
      maxmem: MAX_MEM,
    })
    return timingSafeEqual(actual, expected)
  } catch {
    return false
  }
}

/**
 * A hash of nothing in particular, checked against when the username does not
 * exist — so a wrong username takes as long to reject as a wrong password, and
 * the response time does not reveal which usernames are taken.
 */
let decoy: Promise<string> | null = null
export async function burnDecoyHash(password: string): Promise<void> {
  decoy ??= hashPassword('decoy-password-that-matches-nothing')
  await verifyPassword(password, await decoy)
}

/* ------------------------------------------------------------- rules */

export const USERNAME_MIN = 3
export const USERNAME_MAX = 32
export const PASSWORD_MIN = 8
/** scrypt is fine with long input, but there is no reason to accept a novel. */
export const PASSWORD_MAX = 200

/** Usernames compare case-insensitively, so they are stored lower-cased. */
export function normaliseUsername(raw: string): string {
  return raw.trim().toLowerCase()
}

/** Returns what is wrong with a username, or null if it is acceptable. */
export function usernameProblem(username: string): string | null {
  if (username.length < USERNAME_MIN) return `Use at least ${USERNAME_MIN} characters.`
  if (username.length > USERNAME_MAX) return `Keep it under ${USERNAME_MAX + 1} characters.`
  if (!/^[a-z0-9._-]+$/.test(username)) {
    return 'Letters, numbers, dots, dashes and underscores only.'
  }
  return null
}

export function passwordProblem(password: string): string | null {
  if (password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`
  if (password.length > PASSWORD_MAX) return 'That password is too long.'
  return null
}

/* ----------------------------------------------------------- lockout */

/** Wrong guesses allowed before the login is locked. */
export const MAX_FAILED_ATTEMPTS = 5

/**
 * How long a login stays locked after the latest wrong guess.
 *
 * Doubles with every miss past the limit, capped at an hour — enough to make
 * guessing a shared password hopeless, not so much that a typo-prone friend is
 * locked out for the day.
 */
export function lockoutMs(failedAttempts: number): number {
  if (failedAttempts < MAX_FAILED_ATTEMPTS) return 0
  const minutes = Math.min(60, 2 ** (failedAttempts - MAX_FAILED_ATTEMPTS) * 5)
  return minutes * 60_000
}
