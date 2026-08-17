import type { Metadata, Viewport } from 'next'
import { AntdRegistry } from '@ant-design/nextjs-registry'
import { AntdProvider } from '@/theme/AntdProvider'
import { AppBootstrap } from '@/components/AppBootstrap'
// Self-hosted so typography survives offline.
import '@fontsource-variable/inter'
import 'lenis/dist/lenis.css'
import './globals.css'

export const metadata: Metadata = {
  title: 'Trackr — plan it, track it, actually do it',
  description:
    'A local-first study and schedule tracker. Tasks, focus timer, trackers, deadlines and streaks. Your data never leaves your device.',
}

export const viewport: Viewport = {
  themeColor: '#8B7FD4',
  width: 'device-width',
  initialScale: 1,
}

/*
 * No theme script here on purpose.
 *
 * globals.css resolves all three theme states in CSS — the OS preference via
 * prefers-color-scheme, and explicit overrides via [data-theme]. That means no
 * first-paint flash for the common case, no inline script (which React does
 * not execute anyway), and every route stays statically rendered.
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <AntdRegistry>
          <AntdProvider>
            <AppBootstrap />
            {children}
          </AntdProvider>
        </AntdRegistry>
      </body>
    </html>
  )
}
