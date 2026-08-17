'use client'

import { Page } from './AppShell'

/** Temporary stand-in for a route that lands in a later build phase. */
export function Placeholder({ title, note }: { title: string; note: string }) {
  return (
    <Page title={title}>
      <div className="card flex flex-col items-center gap-2 px-6 py-14 text-center">
        <p className="text-[14px] font-semibold">Coming in a later build phase</p>
        <p className="max-w-[46ch] text-[13px] text-muted">{note}</p>
      </div>
    </Page>
  )
}
