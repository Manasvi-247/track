'use client'

import { Dropdown } from 'antd'
import { LogIn, LogOut, User } from 'lucide-react'
import Link from 'next/link'
import { endSession } from '@/server/actions'

export interface SessionUser {
  name?: string | null
  email?: string | null
  image?: string | null
}

/** Initials, for when there is no avatar image to show. */
function initials(user: SessionUser): string {
  const source = user.name?.trim() || user.email?.trim() || ''
  const parts = source.split(/[\s@.]+/).filter(Boolean)
  return (parts[0]?.[0] ?? 'U').concat(parts[1]?.[0] ?? '').toUpperCase()
}

/**
 * Who you are, and how to stop being them.
 *
 * Signed out this is a plain link rather than a disabled avatar — the whole
 * point of the state is that there is something to do about it.
 */
export function AccountMenu({ user }: { user: SessionUser | null }) {
  if (!user) {
    return (
      <Link
        href="/signin"
        className="flex items-center gap-2 rounded-[10px] px-2.5 py-2 text-[13px]
                   text-muted transition-colors hover:bg-surface-2 hover:text-foreground"
      >
        <LogIn size={15} strokeWidth={2} />
        Sign in
      </Link>
    )
  }

  return (
    <Dropdown
      trigger={['click']}
      placement="topLeft"
      menu={{
        items: [
          {
            key: 'who',
            label: (
              <div className="py-0.5">
                <div className="text-[13px] font-semibold">{user.name ?? 'Signed in'}</div>
                {user.email && <div className="text-[11.5px] text-muted">{user.email}</div>}
              </div>
            ),
            disabled: true,
          },
          { type: 'divider' },
          {
            key: 'out',
            label: (
              // A form so sign-out is a POST — a GET would let any page you
              // visit log you out by embedding an image.
              <form action={endSession}>
                <button type="submit" className="flex w-full items-center gap-2 text-left">
                  <LogOut size={14} />
                  Sign out
                </button>
              </form>
            ),
          },
        ],
      }}
    >
      <button
        type="button"
        className="flex w-full items-center gap-2 rounded-[10px] px-2 py-1.5 text-[13px]
                   text-muted transition-colors hover:bg-surface-2 hover:text-foreground"
      >
        {user.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={user.image}
            alt=""
            className="h-6 w-6 shrink-0 rounded-full object-cover"
            referrerPolicy="no-referrer"
          />
        ) : (
          <span
            className="grid h-6 w-6 shrink-0 place-items-center rounded-full
                       bg-primary-soft text-[10px] font-bold text-primary-soft-fg"
          >
            {initials(user)}
          </span>
        )}
        <span className="min-w-0 flex-1 truncate text-left">
          {user.name ?? user.email ?? 'Account'}
        </span>
        <User size={13} className="shrink-0 opacity-60" />
      </button>
    </Dropdown>
  )
}
