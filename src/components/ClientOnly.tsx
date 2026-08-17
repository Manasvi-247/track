'use client'

import { useEffect, useState } from 'react'

/**
 * Defers rendering until after mount.
 *
 * Every screen in /app is driven by IndexedDB and the current clock — neither
 * exists during server rendering, so the server's HTML could never match the
 * client's. Rather than paper over the difference with suppressHydrationWarning
 * in a dozen places, these screens simply don't render on the server. There is
 * nothing to lose: the data is local-only, so there is no server-rendered
 * content worth having.
 */
export function ClientOnly({
  children,
  fallback = null,
}: {
  children: React.ReactNode
  fallback?: React.ReactNode
}) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  return <>{mounted ? children : fallback}</>
}

/** Skeleton shown for the split second before the client takes over. */
export function PageSkeleton() {
  return (
    <div className="mx-auto max-w-[1200px] animate-pulse px-4 py-5 md:px-7 md:py-6">
      <div className="mb-5 h-7 w-52 rounded-lg bg-surface-2" />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="h-40 rounded-card bg-surface-2" />
        <div className="h-40 rounded-card bg-surface-2 lg:col-span-2" />
        <div className="h-32 rounded-card bg-surface-2" />
        <div className="h-32 rounded-card bg-surface-2 lg:col-span-2" />
      </div>
    </div>
  )
}
