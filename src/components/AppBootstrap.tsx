'use client'

import { useEffect } from 'react'
import { useTimer } from '@/store/timer'
import { syncTheme, watchSystemTheme } from '@/store/theme'
import { requestPersistence } from '@/lib/db'

/**
 * Browser-only startup work.
 *
 * Renders nothing — it exists so the root layout can stay a server component
 * while still kicking off the things that only make sense once there is a
 * document: resuming a running timer, asking the browser not to evict the
 * local copy of the data, and tracking OS theme changes.
 *
 * Seeding lives in DataBootstrap instead, because it has to wait until the
 * session says which store it should be seeding.
 */
export function AppBootstrap() {
  const hydrate = useTimer((s) => s.hydrate)

  useEffect(() => {
    // CSS has already painted the correct palette; bring the store in line so
    // Ant Design picks the matching algorithm.
    syncTheme()
    void hydrate()
    void requestPersistence()
    return watchSystemTheme()
  }, [hydrate])

  return null
}
