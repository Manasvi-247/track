import { describe, expect, it, vi } from 'vitest'

// The pure helpers are under test; keep Auth.js and the database out of it.
vi.mock('./auth', () => ({ auth: vi.fn() }))
vi.mock('./db', () => ({ db: {}, schema: {} }))

const {
  DISPLAY_PREFIX_LENGTH,
  displayPrefix,
  expiryFrom,
  generateToken,
  hashToken,
  looksLikeToken,
  parseBearer,
} = await import('./apiTokens')

describe('generateToken', () => {
  it('is trk_ plus 43 base64url characters', () => {
    const token = generateToken()
    expect(token).toMatch(/^trk_[A-Za-z0-9_-]{43}$/)
    expect(looksLikeToken(token)).toBe(true)
  })

  it('does not repeat', () => {
    const seen = new Set(Array.from({ length: 200 }, generateToken))
    expect(seen.size).toBe(200)
  })
})

describe('hashToken', () => {
  it('is SHA-256 hex and stable', () => {
    expect(hashToken('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    )
    const t = generateToken()
    expect(hashToken(t)).toBe(hashToken(t))
    expect(hashToken(t)).not.toBe(hashToken(generateToken()))
  })
})

describe('displayPrefix', () => {
  it('keeps the scheme and a few characters, never the whole token', () => {
    const t = generateToken()
    const p = displayPrefix(t)
    expect(p).toHaveLength(DISPLAY_PREFIX_LENGTH)
    expect(t.startsWith(p)).toBe(true)
    expect(p.startsWith('trk_')).toBe(true)
  })
})

describe('parseBearer', () => {
  const token = generateToken()

  it('reads a well-formed bearer token, case-insensitively', () => {
    expect(parseBearer(`Bearer ${token}`)).toEqual({ kind: 'token', token })
    expect(parseBearer(`bearer   ${token}  `)).toEqual({ kind: 'token', token })
  })

  it('treats a missing header or another scheme as no token', () => {
    expect(parseBearer(null)).toEqual({ kind: 'none' })
    expect(parseBearer('')).toEqual({ kind: 'none' })
    expect(parseBearer('Basic dXNlcjpwYXNz')).toEqual({ kind: 'none' })
  })

  it('rejects a bearer value that is not one of ours', () => {
    expect(parseBearer('Bearer ')).toEqual({ kind: 'invalid' })
    expect(parseBearer('Bearer nope')).toEqual({ kind: 'invalid' })
    expect(parseBearer(`Bearer ${token}x`)).toEqual({ kind: 'invalid' })
    expect(parseBearer(`Bearer ${token} extra`)).toEqual({ kind: 'invalid' })
  })
})

describe('expiryFrom', () => {
  it('adds whole days, or never expires', () => {
    const from = new Date('2026-01-01T00:00:00Z')
    expect(expiryFrom(30, from)?.toISOString()).toBe('2026-01-31T00:00:00.000Z')
    expect(expiryFrom(null, from)).toBeNull()
  })
})
