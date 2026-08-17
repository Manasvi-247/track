import { create } from 'zustand'
import { repo } from '@/lib/repo'
import { now } from '@/lib/id'
import { awardXp } from '@/lib/awards'
import { xpForFocusSeconds } from '@/domain/xp'
import type { FocusSession, ID } from '@/lib/types'

/**
 * The focus timer.
 *
 * The session row is written to the database the moment the timer starts, so a
 * refresh, a crashed tab or a closed laptop never loses the time already spent.
 * Elapsed seconds are always derived from `startedAt`, never accumulated in
 * memory — that keeps the clock honest across sleep and throttled tabs.
 */

export interface StartOptions {
  label?: string
  taskId?: ID | null
  trackerId?: ID | null
  goalId?: ID | null
}

interface TimerState {
  session: FocusSession | null
  elapsedSec: number
  hydrated: boolean
  hydrate: () => Promise<void>
  start: (opts?: StartOptions) => Promise<void>
  stop: () => Promise<FocusSession | null>
  /** Throw away an accidental start without writing a session to the log. */
  discard: () => Promise<void>
  tick: () => void
}

const elapsedFrom = (startedAt: string) =>
  Math.max(0, Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000))

export const useTimer = create<TimerState>((set, get) => ({
  session: null,
  elapsedSec: 0,
  hydrated: false,

  async hydrate() {
    const all = await repo.focusSessions.all()
    const open = all.find((s) => !s.endedAt) ?? null
    set({
      session: open,
      elapsedSec: open ? elapsedFrom(open.startedAt) : 0,
      hydrated: true,
    })
  },

  async start(opts = {}) {
    if (get().session) return
    const session = await repo.focusSessions.create({
      startedAt: now(),
      endedAt: null,
      durationSec: 0,
      label: opts.label?.trim() || undefined,
      taskId: opts.taskId ?? null,
      trackerId: opts.trackerId ?? null,
      goalId: opts.goalId ?? null,
    })
    set({ session, elapsedSec: 0 })
  },

  /**
   * Ends the session and banks the XP.
   *
   * The award lives here rather than in a component so it cannot depend on
   * which stop button was pressed — the widget and the dashboard card are both
   * on screen at once.
   */
  async stop() {
    const { session } = get()
    if (!session) return null
    const endedAt = now()
    const durationSec = elapsedFrom(session.startedAt)
    await repo.focusSessions.update(session.id, { endedAt, durationSec })
    set({ session: null, elapsedSec: 0 })
    await awardXp('focus-time', xpForFocusSeconds(durationSec), session.id)
    return { ...session, endedAt, durationSec }
  },

  async discard() {
    const { session } = get()
    if (!session) return
    await repo.focusSessions.hardRemove(session.id)
    set({ session: null, elapsedSec: 0 })
  },

  tick() {
    const { session } = get()
    if (session) set({ elapsedSec: elapsedFrom(session.startedAt) })
  },
}))
