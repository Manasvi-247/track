'use client'

import { useEffect, useState } from 'react'
import { Button } from 'antd'
import { ArrowUpFromLine, X } from 'lucide-react'
import { useToast } from '@/hooks/useToast'
import {
  countLocalRows,
  markMigrationDone,
  migrateLocalToServer,
  migrationDone,
  type MigrationReport,
} from '@/lib/migrate'

/**
 * Offers to move browser-held data into the account, once.
 *
 * Only appears when there is genuinely something to move, and says how much —
 * "you have 575 rows here" is a decision, "migrate your data?" is a riddle.
 * Nothing is deleted either way: the local copy stays put, so a failed move
 * costs nothing but a second attempt.
 */
export function MigrateBanner({ userId }: { userId: string }) {
  const [rows, setRows] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const toast = useToast()

  useEffect(() => {
    if (migrationDone(userId)) return
    void countLocalRows().then(setRows)
  }, [userId])

  if (dismissed || rows === null || rows === 0) return null

  async function move() {
    setBusy(true)
    try {
      const report: MigrationReport = await migrateLocalToServer(userId)
      if (report.failed.length > 0) {
        toast.error(`Moved ${report.total} rows, but ${report.failed.join(', ')} failed — try again`)
      } else {
        toast.success(`${report.total} rows are now in your account`)
        if (report.skipped > 0) {
          // Duplicates the local store allowed but the server treats as one
          // fact — worth saying, so the count difference isn't a mystery.
          toast.info(
            `${report.skipped} duplicate row${report.skipped === 1 ? '' : 's'} were merged`,
          )
        }
        if (report.attachmentsLeftBehind > 0) {
          toast.info(
            `${report.attachmentsLeftBehind} attached file${
              report.attachmentsLeftBehind === 1 ? '' : 's'
            } stayed in this browser — file storage isn't wired up yet`,
          )
        }
        setDismissed(true)
        // The screens are reading the server now, and it has different rows.
        window.location.reload()
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="mx-auto mt-4 flex max-w-[1200px] flex-wrap items-center gap-3 rounded-[12px]
                 border border-primary/40 bg-primary-soft px-4 py-3 md:mx-4 md:mt-5 lg:mx-auto"
    >
      <ArrowUpFromLine size={16} className="shrink-0 text-primary-soft-fg" />
      <p className="min-w-0 flex-1 text-[13px] text-primary-soft-fg">
        <strong className="font-semibold">{rows.toLocaleString()} rows</strong> are still only in
        this browser. Move them into your account so they survive a cleared cache.
      </p>
      <Button type="primary" size="small" loading={busy} onClick={move}>
        Move them in
      </Button>
      <Button
        size="small"
        type="text"
        aria-label="Not now"
        icon={<X size={14} />}
        onClick={() => {
          // Only hides it for this visit — declining once should not lose the
          // data permanently, so the offer comes back next time.
          setDismissed(true)
        }}
      />
      <button
        type="button"
        onClick={() => {
          markMigrationDone(userId)
          setDismissed(true)
        }}
        className="text-[11.5px] text-primary-soft-fg/70 underline hover:text-primary-soft-fg"
      >
        Don’t ask again
      </button>
    </div>
  )
}
