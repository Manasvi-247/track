'use client'

import { useEffect } from 'react'
import { setBackendMode } from '@/lib/repo'
import { repo } from '@/lib/repo'
import { ensureCategories } from '@/domain/categories'

/**
 * Picks the store, then seeds it.
 *
 * The mode is set in the render body rather than an effect on purpose: effects
 * run children-first, so anything set in one would land *after* the screens
 * below have already read from the wrong backend. Assigning it here — before
 * React descends — means the first read of the session is already pointed at
 * the right store. It is idempotent and triggers no render, so it is safe
 * during render in a way a real side effect would not be.
 */
export function DataBootstrap({ signedIn }: { signedIn: boolean }) {
  setBackendMode(signedIn ? 'server' : 'local')

  useEffect(() => {
    // Seeded here rather than on read: local reads happen inside liveQuery
    // transactions, which are read-only.
    void repo.settings.ensure()
    // The built-in task categories, on first run of whichever store this is.
    void ensureCategories()
  }, [signedIn])

  return null
}
