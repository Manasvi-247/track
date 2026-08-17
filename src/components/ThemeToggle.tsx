'use client'

import { Moon, Sun } from 'lucide-react'
import { useTheme } from '@/store/theme'

/** A switch, not a menu — one tap between light and dark. */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const resolved = useTheme((s) => s.resolved)
  const toggle = useTheme((s) => s.toggle)
  const isDark = resolved === 'dark'

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      className={`relative h-[26px] w-[46px] shrink-0 rounded-full border border-border
                  bg-surface-2 transition-colors hover:border-primary ${className}`}
    >
      <span
        className="absolute top-[2px] flex h-[20px] w-[20px] items-center justify-center
                   rounded-full bg-primary text-primary-fg transition-transform duration-300"
        style={{ transform: `translateX(${isDark ? 22 : 2}px)` }}
      >
        {isDark ? <Moon size={12} strokeWidth={2.5} /> : <Sun size={12} strokeWidth={2.5} />}
      </span>
    </button>
  )
}
