import { repo } from './repo'
import { now } from './id'
import type { ID, XpReason } from './types'

/** Append one entry to the XP ledger. Zero or negative awards are ignored. */
export async function awardXp(reason: XpReason, amount: number, refId?: ID | null) {
  const value = Math.floor(amount)
  if (value <= 0) return
  await repo.xpEvents.create({ at: now(), amount: value, reason, refId: refId ?? null })
}

/** Remove the XP granted for a specific action — used when a task is un-ticked. */
export async function revokeXp(reason: XpReason, refId: ID) {
  const events = await repo.xpEvents.all()
  const matches = events.filter((e) => e.reason === reason && e.refId === refId)
  await Promise.all(matches.map((e) => repo.xpEvents.remove(e.id)))
}
