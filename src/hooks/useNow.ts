'use client'

import { useEffect, useState } from 'react'

/**
 * A clock that re-renders on an interval.
 *
 * Starts at null and fills in after mount rather than reading the time during
 * render — server and client would otherwise disagree about "now" and the
 * countdown would hydrate mismatched. Callers treat null as "not yet known"
 * and render the static label until the first tick.
 */
export function useNow(intervalMs = 30_000): Date | null {
  const [nowTs, setNowTs] = useState<Date | null>(null)

  useEffect(() => {
    setNowTs(new Date())
    const id = window.setInterval(() => setNowTs(new Date()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])

  return nowTs
}
