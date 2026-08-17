import { create } from 'zustand'
import type { ThemeMode } from '@/lib/types'

const STORAGE_KEY = 'trackr.theme'

function systemPrefersDark(): boolean {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

function resolve(mode: ThemeMode): 'light' | 'dark' {
  return mode === 'system' ? (systemPrefersDark() ? 'dark' : 'light') : mode
}

function readStored(): ThemeMode {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    if (v === 'light' || v === 'dark' || v === 'system') return v
  } catch {
    /* private mode — fall through to the default */
  }
  return 'system'
}

function apply(mode: ThemeMode): 'light' | 'dark' {
  const resolved = resolve(mode)
  document.documentElement.dataset.theme = resolved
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

const initialMode = readStored()

export const useTheme = create<ThemeState>((set, get) => ({
  mode: initialMode,
  resolved: resolve(initialMode),
  setMode: (mode) => set({ mode, resolved: apply(mode) }),
  toggle: () => {
    const next = get().resolved === 'dark' ? 'light' : 'dark'
    set({ mode: next, resolved: apply(next) })
  },
}))

/** Keep "system" mode reactive to OS changes for as long as it's selected. */
export function watchSystemTheme(): () => void {
  const mq = window.matchMedia('(prefers-color-scheme: dark)')
  const handler = () => {
    if (useTheme.getState().mode === 'system') {
      useTheme.setState({ resolved: apply('system') })
    }
  }
  mq.addEventListener('change', handler)
  return () => mq.removeEventListener('change', handler)
}
