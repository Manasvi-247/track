'use client'

import { useMemo } from 'react'
import { App as AntApp, ConfigProvider, theme as antdTheme } from 'antd'
import { useTheme } from '@/store/theme'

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
  '--primary': '#8b7fd4',
  '--success-soft-fg': '#336943',
  '--info-soft-fg': '#256284',
  '--warn-soft-fg': '#7a6214',
  '--danger-soft-fg': '#983939',
  '--bg': '#faf9fe',
  '--text': '#2a2438',
  '--surface': '#ffffff',
  '--surface-2': '#f3f1fb',
  '--border': '#e6e2f4',
  '--muted': '#6e6787',
  '--primary-soft': '#ede9fa',
}

function cssVar(name: string): string {
  if (typeof document === 'undefined') return SSR_FALLBACK[name] ?? '#000000'
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return v || SSR_FALLBACK[name] || '#000000'
}

export function AntdProvider({ children }: { children: React.ReactNode }) {
  const resolved = useTheme((s) => s.resolved)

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
      },
    }
  }, [resolved])

  return (
    <ConfigProvider theme={config}>
      <AntApp>{children}</AntApp>
    </ConfigProvider>
  )
}
