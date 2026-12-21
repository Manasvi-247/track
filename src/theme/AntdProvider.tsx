'use client'

import { useLayoutEffect, useMemo, useState } from 'react'
import { App as AntApp, ConfigProvider, theme as antdTheme } from 'antd'
import { syncTheme, useTheme } from '@/store/theme'

/**
 * Bridges the CSS custom-property palette into Ant Design.
 *
 * The tokens in `index.css` stay the single source of truth for colour: this
 * reads the resolved values straight off the document, so the two systems can
 * never drift apart. Re-reads whenever the theme flips.
 */
/**
 * Server rendering has no computed styles, so each token carries the light
 * value as a fallback. The first client render reads the real thing.
 */
const SSR_FALLBACK: Record<string, string> = {
  '--primary': '#92c7ec',
  '--success-soft-fg': '#2e7048',
  '--info-soft-fg': '#5a4ba8',
  '--warn-soft-fg': '#7a6214',
  '--danger-soft-fg': '#a63e3e',
  '--bg': '#fafbfd',
  '--text': '#232830',
  '--surface': '#ffffff',
  '--surface-2': '#f1f4f9',
  '--border': '#e4e9f0',
  '--muted': '#697586',
  '--primary-soft': '#e7f1fb',
}

function cssVar(name: string): string {
  if (typeof document === 'undefined') return SSR_FALLBACK[name] ?? '#000000'
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return v || SSR_FALLBACK[name] || '#000000'
}

export function AntdProvider({ children }: { children: React.ReactNode }) {
  const resolved = useTheme((s) => s.resolved)

  /*
   * Two things have to happen before the browser paints, or the controls come
   * out in the opposite theme to the page.
   *
   * The store starts at "light" so the server and the first client render
   * agree, but CSS has already resolved the *real* theme from the OS. Left
   * alone, a dark-OS visitor gets a dark page with light inputs. Syncing here
   * rather than in a passive effect closes that gap before anything is drawn.
   *
   * The `hydrated` flag exists because syncing does not always change
   * `resolved` — on a light OS it stays "light" and the memo below would never
   * re-run, leaving the token values that were read during server rendering.
   * Flipping it guarantees one re-read of the real custom properties whatever
   * the theme turns out to be.
   */
  const [hydrated, setHydrated] = useState(false)

  useLayoutEffect(() => {
    syncTheme()
    setHydrated(true)
  }, [])

  const config = useMemo(() => {
    const isDark = resolved === 'dark'
    return {
      algorithm: isDark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
      token: {
        colorPrimary: cssVar('--primary'),
        colorSuccess: cssVar('--success-soft-fg'),
        colorInfo: cssVar('--info-soft-fg'),
        colorWarning: cssVar('--warn-soft-fg'),
        colorError: cssVar('--danger-soft-fg'),

        colorBgBase: cssVar('--bg'),
        colorTextBase: cssVar('--text'),
        colorBgContainer: cssVar('--surface'),
        colorBgElevated: cssVar('--surface'),
        colorBgLayout: cssVar('--bg'),
        colorBorder: cssVar('--border'),
        colorBorderSecondary: cssVar('--border'),
        colorTextSecondary: cssVar('--muted'),
        colorTextTertiary: cssVar('--muted'),

        borderRadius: 10,
        borderRadiusLG: 14,
        fontFamily:
          "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
        fontSize: 14,
        controlHeight: 36,
      },
      components: {
        Button: { fontWeight: 600, primaryShadow: 'none', defaultShadow: 'none' },
        Card: { paddingLG: 18 },
        Table: {
          headerBg: cssVar('--surface-2'),
          headerSplitColor: 'transparent',
          rowHoverBg: cssVar('--surface-2'),
          cellPaddingBlockSM: 7,
        },
        Segmented: { itemSelectedBg: cssVar('--primary-soft'), itemSelectedColor: cssVar('--primary') },
        Tag: { defaultBg: cssVar('--surface-2') },
        Tabs: { titleFontSize: 13 },
        Modal: { contentBg: cssVar('--surface'), headerBg: cssVar('--surface') },
        Progress: { defaultColor: cssVar('--primary') },
        // Drawn from the page's own surfaces so a loading screen sits in the
        // palette rather than in antd's neutral greys, which glare in dark mode.
        Skeleton: { gradientFromColor: cssVar('--surface-2'), gradientToColor: cssVar('--border') },
      },
    }
  }, [resolved, hydrated])

  return (
    <ConfigProvider theme={config}>
      <AntApp>{children}</AntApp>
    </ConfigProvider>
  )
}
