import { describe, expect, it } from 'vitest'
import {
  MAX_FAILED_ATTEMPTS,
  hashPassword,
  lockoutMs,
  normaliseUsername,
  passwordProblem,
  usernameProblem,
  verifyPassword,
} from './password'

describe('password hashing', () => {
  it('verifies the password it hashed and rejects any other', async () => {
    const hash = await hashPassword('correct horse battery')
    expect(hash.startsWith('scrypt$')).toBe(true)
    expect(await verifyPassword('correct horse battery', hash)).toBe(true)
    expect(await verifyPassword('correct horse batterY', hash)).toBe(false)
  })

  it('salts, so the same password never hashes the same twice', async () => {
    expect(await hashPassword('same-password')).not.toBe(await hashPassword('same-password'))
  })

  it('treats a malformed stored hash as a mismatch rather than throwing', async () => {
    expect(await verifyPassword('anything', '')).toBe(false)
    expect(await verifyPassword('anything', 'bcrypt$whatever')).toBe(false)
    expect(await verifyPassword('anything', 'scrypt$x$y$z$$')).toBe(false)
  })
})

describe('usernames', () => {
  it('normalises case and surrounding space', () => {
    expect(normaliseUsername('  Manasvi_247 ')).toBe('manasvi_247')
  })

  it('accepts the allowed alphabet and rejects the rest', () => {
    expect(usernameProblem('study.buddies-2')).toBeNull()
    expect(usernameProblem('ab')).not.toBeNull()
    expect(usernameProblem('a'.repeat(33))).not.toBeNull()
    expect(usernameProblem('has space')).not.toBeNull()
    expect(usernameProblem('emoji🙂')).not.toBeNull()
  })
})

describe('passwords', () => {
  it('enforces a minimum length', () => {
    expect(passwordProblem('short')).not.toBeNull()
    expect(passwordProblem('long enough')).toBeNull()
  })
})

describe('lockout', () => {
  it('allows the first few misses, then backs off up to an hour', () => {
    expect(lockoutMs(MAX_FAILED_ATTEMPTS - 1)).toBe(0)
    expect(lockoutMs(MAX_FAILED_ATTEMPTS)).toBe(5 * 60_000)
    expect(lockoutMs(MAX_FAILED_ATTEMPTS + 1)).toBe(10 * 60_000)
    expect(lockoutMs(MAX_FAILED_ATTEMPTS + 10)).toBe(60 * 60_000)
  })
})
