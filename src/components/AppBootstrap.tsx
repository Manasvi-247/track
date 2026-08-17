'use client'

import { useEffect } from 'react'
import { useTimer } from '@/store/timer'
import { syncTheme, watchSystemTheme } from '@/store/theme'
import { requestPersistence } from '@/lib/db'
import { repo } from '@/lib/repo'
import { ensureCategories } from '@/domain/categories'

/**
 * Browser-only startup work.
 *
 * Renders nothing — it exists so the root layout can stay a server component
 * while still kicking off the things that only make sense once there is a
 * document: resuming a running timer, asking the browser not to evict our
 * only copy of the data, and tracking OS theme changes.
 */
export function AppBootstrap() {
  const hydrate = useTimer((s) => s.hydrate)

  useEffect(() => {
    // CSS has already painted the correct palette; bring the store in line so
    // Ant Design picks the matching algorithm.
    syncTheme()
    // Seed settings here rather than on read — reads happen inside liveQuery
    // transactions, which are read-only.
    void repo.settings.ensure()
    // Seeds the built-in task categories the first time the app runs.
    void ensureCategories()
    void hydrate()
    void requestPersistence()
    return watchSystemTheme()
  }, [hydrate])

  return null
}
