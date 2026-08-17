'use client'

import { App } from 'antd'

/**
 * Toasts.
 *
 * Goes through Ant Design's App context rather than the static `message.*`
 * API so notifications inherit the current theme — the static one renders
 * outside the ConfigProvider and comes out in the wrong palette.
 */
export function useToast() {
  const { message } = App.useApp()
  return message
}
