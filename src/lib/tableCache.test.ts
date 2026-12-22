import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearAll, ensureLoaded, hasLoaded, hasSettled, refetch, snapshot } from './tableCache'

/*
 * "Settled" is what lets a screen swap its skeleton for real content, so it has
 * to come true whether the fetch worked or not — and never before it finishes.
 */
describe('tableCache settling', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.spyOn(console, 'error').mockRestore()
    clearAll()
  })

  it('settles once rows arrive, including an empty table', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { status: 200 })))
    const pending = ensureLoaded('goals')
    expect(hasSettled('goals')).toBe(false)
    await pending
    expect(hasSettled('goals')).toBe(true)
    expect(hasLoaded('goals')).toBe(true)
    expect(snapshot('goals')).toEqual([])
  })

  it('settles on a failed fetch but stays retryable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 500 })))
    await ensureLoaded('tasks')
    expect(hasSettled('tasks')).toBe(true)
    expect(hasLoaded('tasks')).toBe(false)
  })

  it('stays settled through a refetch, so the screen does not fall back to a skeleton', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('[{"id":"a"}]', { status: 200 })))
    await ensureLoaded('notes')
    const again = refetch('notes')
    expect(hasSettled('notes')).toBe(true)
    await again
  })

  it('forgets everything on clearAll', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { status: 200 })))
    await ensureLoaded('worlds')
    clearAll()
    expect(hasSettled('worlds')).toBe(false)
  })
})
