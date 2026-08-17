'use client'

import { Progress, Tooltip } from 'antd'
import { Flame, Sparkles } from 'lucide-react'
import { Avatar } from './Avatar'
import { badgeByKey } from '@/domain/badges'
import type { LevelInfo } from '@/domain/xp'

/**
 * The "who am I and how am I doing" card.
 *
 * Groups the identity bits — avatar, level, streak, newest badge — so the rest
 * of the dashboard can be about the work rather than about the player.
 */
export function ProfileCard({
  name,
  level,
  streak,
  longest,
  badgeKeys,
  focusToday,
}: {
  name: string
  level: LevelInfo
  streak: number
  longest: number
  badgeKeys: string[]
  focusToday: string
}) {
  const display = name.trim() || 'You'
  const recent = badgeKeys.slice(-3).map(badgeByKey).filter(Boolean)

  return (
    <div className="card p-4" data-tone="lav">
      <div className="flex items-center gap-3">
        <Avatar name={display} size={46} ring />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold tracking-[-0.01em]">{display}</div>
          <div className="text-[11.5px] text-muted">
            Level {level.level} · {level.xp.toLocaleString()} XP
          </div>
        </div>
      </div>

      <Tooltip title={`${level.toNext} XP to level ${level.level + 1}`}>
        <div className="mt-3">
          <Progress
            percent={Math.round(level.progress * 100)}
            showInfo={false}
            size="small"
            strokeColor={{ from: 'var(--primary)', to: 'var(--pink)' }}
          />
        </div>
      </Tooltip>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Stat
          icon={<Flame size={13} />}
          value={`${streak}d`}
          label={`best ${longest}d`}
          tone="var(--success)"
        />
        <Stat icon={<Sparkles size={13} />} value={focusToday} label="today" tone="var(--info)" />
      </div>

      {recent.length > 0 && (
        <div className="mt-3 flex items-center gap-1.5">
          <span className="card-label">Badges</span>
          <span className="flex-1" />
          {recent.map((b) => (
            <Tooltip key={b!.key} title={`${b!.name} — ${b!.description}`}>
              <span className="text-[15px] leading-none">{b!.icon}</span>
            </Tooltip>
          ))}
        </div>
      )}
    </div>
  )
}

function Stat({
  icon,
  value,
  label,
  tone,
}: {
  icon: React.ReactNode
  value: string
  label: string
  tone: string
}) {
  return (
    <div
      className="rounded-[11px] px-2.5 py-2"
      style={{ background: `color-mix(in srgb, ${tone} 18%, transparent)` }}
    >
      <div className="flex items-center gap-1 text-[15px] font-semibold leading-none">
        {icon}
        {value}
      </div>
      <div className="mt-1 text-[10.5px] text-muted">{label}</div>
    </div>
  )
}
