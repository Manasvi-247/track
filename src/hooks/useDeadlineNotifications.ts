'use client'

import { useEffect } from 'react'
import { deadlineInstant, formatCountdown } from '@/domain/notices'
import type { Notice, Settings } from '@/lib/types'

const SENT_KEY = 'trackr.notifiedDeadlines'

/**
 * Which deadlines have already been announced.
 *
 * Kept in localStorage rather than the database on purpose: a notification is
 * a per-device event, and syncing "already told you" across devices would mean
 * the laptop silencing your phone. The key includes the due date, so pushing a
 * deadline back re-arms its reminder.
 */
function readSent(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SENT_KEY) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}

function writeSent(keys: Set<string>) {
  try {
    // Keep the tail only; this list is a dedupe guard, not a history.
    localStorage.setItem(SENT_KEY, JSON.stringify([...keys].slice(-200)))
  } catch {
    /* private mode — worst case is a repeated reminder */
  }
}

const keyFor = (n: Notice) => `${n.id}@${n.dueDate}T${n.dueTime}`

export function notificationsAvailable(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window
}

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!notificationsAvailable()) return 'denied'
  if (Notification.permission !== 'default') return Notification.permission
  return Notification.requestPermission()
}

/**
 * Fires a browser notification a configurable lead time before each timed
 * deadline.
 *
 * Deliberately only handles deadlines with a cut-off hour — a date-only item
 * has no moment to count down to, and firing at midnight would be worse than
 * useless.
 */
export function useDeadlineNotifications(notices: Notice[], settings: Settings) {
  const enabled = settings.notifications.taskReminders
  const lead = settings.notifications.deadlineLeadMinutes

  useEffect(() => {
    if (!enabled || !notificationsAvailable()) return
    if (Notification.permission !== 'granted') return

    const check = () => {
      const now = Date.now()
      const sent = readSent()
      let changed = false

      for (const n of notices) {
        if (n.deletedAt || n.done) continue
        const instant = deadlineInstant(n)
        if (!instant) continue

        const fireAt = instant.getTime() - lead * 60_000
        // Already past the cut-off, or not yet time to warn.
        if (now < fireAt || now > instant.getTime()) continue

        const key = keyFor(n)
        if (sent.has(key)) continue

        const left = instant.getTime() - now
        new Notification(`${n.category} · ${n.title}`, {
          body: `Due in ${formatCountdown(left)} — at ${n.dueTime}`,
          tag: key,
          icon: '/favicon.ico',
        })
        sent.add(key)
        changed = true
      }

      if (changed) writeSent(sent)
    }

    check()
    const id = window.setInterval(check, 60_000)
    return () => window.clearInterval(id)
  }, [notices, enabled, lead])
}
