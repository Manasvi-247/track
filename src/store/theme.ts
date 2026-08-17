import { create } from 'zustand'
import type { ThemeMode } from '@/lib/types'

const STORAGE_KEY = 'trackr.theme'

/** The store is imported during server rendering, where none of this exists. */
const isBrowser = typeof window !== 'undefined'

function systemPrefersDark(): boolean {
  return isBrowser && window.matchMedia('(prefers-color-scheme: dark)').matches
}

function resolve(mode: ThemeMode): 'light' | 'dark' {
  return mode === 'system' ? (systemPrefersDark() ? 'dark' : 'light') : mode
}

function readStored(): ThemeMode {
  if (!isBrowser) return 'system'
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    if (v === 'light' || v === 'dark' || v === 'system') return v
  } catch {
    /* private mode — fall through to the default */
  }
  return 'system'
}

/**
 * Writes the choice to the document.
 *
 * "system" removes the attribute entirely rather than pinning a value, which
 * hands control back to the prefers-color-scheme rules in globals.css and
 * keeps the page reactive to the OS without any JavaScript.
 */
function apply(mode: ThemeMode): 'light' | 'dark' {
  const resolved = resolve(mode)
  if (!isBrowser) return resolved

  if (mode === 'system') {
    delete document.documentElement.dataset.theme
  } else {
    document.documentElement.dataset.theme = mode
  }

  try {
    localStorage.setItem(STORAGE_KEY, mode)
  } catch {
    /* not fatal — the theme just won't persist */
  }
  return resolved
}

interface ThemeState {
  mode: ThemeMode
  resolved: 'light' | 'dark'
  setMode: (mode: ThemeMode) => void
  /** Flip straight between light and dark, leaving "system" behind. */
  toggle: () => void
}

/*
 * Starts light so the server and the first client render agree; `syncTheme()`
 * corrects it immediately after mount, before anything visible depends on it.
 */
export const useTheme = create<ThemeState>((set, get) => ({
  mode: 'system',
  resolved: 'light',
  setMode: (mode) => set({ mode, resolved: apply(mode) }),
  toggle: () => {
    const next = get().resolved === 'dark' ? 'light' : 'dark'
    set({ mode: next, resolved: apply(next) })
  },
}))

/**
 * Adopt the stored preference once the browser is available.
 *
 * CSS has already painted the right palette; this only brings the store (and
 * therefore Ant Design's algorithm) into agreement with what's on screen.
 */
export function syncTheme(): void {
  if (!isBrowser) return
  const mode = readStored()
  useTheme.setState({ mode, resolved: apply(mode) })
}

/** Keep "system" mode reactive to OS changes for as long as it's selected. */
export function watchSystemTheme(): () => void {
  if (!isBrowser) return () => {}
  const mq = window.matchMedia('(prefers-color-scheme: dark)')
  const handler = () => {
    if (useTheme.getState().mode === 'system') {
      useTheme.setState({ resolved: apply('system') })
    }
  }
  mq.addEventListener('change', handler)
  return () => mq.removeEventListener('change', handler)
}
