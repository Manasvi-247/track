'use client'

import { useEffect, useState } from 'react'
import { Button, Select } from 'antd'
import { Bell, BellOff } from 'lucide-react'
import { repo } from '@/lib/repo'
import { useToast } from '@/hooks/useToast'
import {
  notificationsAvailable,
  requestNotificationPermission,
} from '@/hooks/useDeadlineNotifications'
import type { Settings } from '@/lib/types'

const LEAD_OPTIONS = [
  { value: 30, label: '30 minutes before' },
  { value: 60, label: '1 hour before' },
  { value: 120, label: '2 hours before' },
  { value: 360, label: '6 hours before' },
  { value: 1440, label: 'A day before' },
]

/**
 * Opt-in for deadline reminders.
 *
 * Only appears when there is actually a timed deadline to remind about —
 * asking for notification permission on an empty board is the kind of prompt
 * people reflexively deny, and a denial is hard to walk back.
 */
export function NotifyPrompt({
  settings,
  hasTimedDeadlines,
}: {
  settings: Settings
  hasTimedDeadlines: boolean
}) {
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('default')
  const toast = useToast()

  useEffect(() => {
    setPermission(notificationsAvailable() ? Notification.permission : 'unsupported')
  }, [])

  if (!hasTimedDeadlines || permission === 'unsupported') return null

  const lead = settings.notifications.deadlineLeadMinutes

  if (permission === 'granted') {
    return (
      <div className="mb-4 flex flex-wrap items-center gap-2.5 rounded-card border border-border bg-success-soft px-4 py-2.5 text-[12.5px] text-success-soft-fg">
        <Bell size={14} />
        <span>Reminders on for deadlines with a cut-off time.</span>
        <Select
          size="small"
          value={lead}
          onChange={async (v) => {
            await repo.settings.update({
              notifications: { ...settings.notifications, deadlineLeadMinutes: v },
            })
            toast.success('Reminder timing updated')
          }}
          options={LEAD_OPTIONS}
          style={{ width: 168 }}
        />
      </div>
    )
  }

  if (permission === 'denied') {
    return (
      <div className="mb-4 flex items-center gap-2.5 rounded-card border border-border bg-surface-2 px-4 py-2.5 text-[12.5px] text-muted">
        <BellOff size={14} />
        Reminders are blocked for this site. Re-enable them in your browser&rsquo;s site settings
        if you want a nudge before a cut-off.
      </div>
    )
  }

  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-card border border-border bg-warn-soft px-4 py-2.5 text-[12.5px] text-warn-soft-fg">
      <Bell size={14} />
      <span>Want a nudge before a deadline closes?</span>
      <Button
        size="small"
        shape="round"
        onClick={async () => {
          const result = await requestNotificationPermission()
          setPermission(result)
          if (result === 'granted') toast.success(`Reminders on — ${lead} minutes ahead`)
          else if (result === 'denied') toast.info('No problem — the board still shows countdowns')
        }}
      >
        Turn on reminders
      </Button>
    </div>
  )
}
