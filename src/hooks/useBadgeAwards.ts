'use client'

import { useEffect, useRef } from 'react'
import { repo } from '@/lib/repo'
import { now } from '@/lib/id'
import { useToast } from '@/hooks/useToast'
import { badgeByKey, evaluateBadges, type BadgeContext } from '@/domain/badges'

/**
 * Grants badges the moment their condition is met.
 *
 * Evaluated from the live data rather than incremented on each event, so the
 * badges stay correct after an import, an undo, or any edit to history — the
 * ledger is the truth and this only records what it already implies.
 */
export function useBadgeAwards(ctx: BadgeContext, earnedKeys: string[], ready: boolean) {
  const toast = useToast()
  // Guards against the same badge being written twice while the first write
  // is still in flight and the live query has not caught up.
  const inFlight = useRef(new Set<string>())

  useEffect(() => {
    if (!ready) return

    const deserved = evaluateBadges(ctx)
    const already = new Set(earnedKeys)
    const fresh = deserved.filter((k) => !already.has(k) && !inFlight.current.has(k))
    if (fresh.length === 0) return

    fresh.forEach((k) => inFlight.current.add(k))

    void (async () => {
      for (const key of fresh) {
        try {
          await repo.badges.create({ key, earnedAt: now() })
          const def = badgeByKey(key)
          if (def) toast.success(`${def.icon} Badge earned — ${def.name}`)
        } catch {
          // `key` is uniquely indexed, so a lost race just means another tab
          // got there first. Nothing to repair.
        }
      }
    })()
  }, [ctx, earnedKeys, ready, toast])
}
