'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, Input, Modal, Popconfirm, Segmented, Tooltip } from 'antd'
import { Columns3, FileUp, Plus, Table2, Trash2 } from 'lucide-react'
import { CsvImportModal } from '@/components/trackers/CsvImportModal'
import { parseCsv } from '@/domain/csvImport'
import { Page } from '@/components/AppShell'
import { TrackerGrid } from '@/components/trackers/TrackerGrid'
import { TrackerDayFilter } from '@/components/trackers/TrackerDayFilter'
import { TrackerCharts } from '@/components/trackers/TrackerCharts'
import { ColumnManager } from '@/components/trackers/ColumnManager'
import {
  useSettings,
  useTablesLoaded,
  useTrackerEntries,
  useTrackers,
  useWorlds,
} from '@/hooks/useData'
import { SkeletonLine, TableSkeleton } from '@/components/Skeletons'
import { repo } from '@/lib/repo'
import { useToast } from '@/hooks/useToast'
import {
  columnsFromPreset,
  TRACKER_PRESETS,
  type TrackerPreset,
} from '@/domain/trackers'
import { TONE_VAR } from '@/domain/categories'
import {
  dayLabel,
  dayOptions,
  parseDayParam,
  solvedColumn,
  solvedSummary,
} from '@/domain/trackerDays'
import { addDaysISO, today } from '@/lib/date'
import type { AccentTone, ISODate, TrackerEntry } from '@/lib/types'

/** Keep the open tracker and day in the address bar, so a link reopens them. */
function writeUrl(trackerId: string | null, day: ISODate | null) {
  const url = new URL(window.location.href)
  if (trackerId) url.searchParams.set('t', trackerId)
  if (day) url.searchParams.set('day', day)
  else url.searchParams.delete('day')
  window.history.replaceState(window.history.state, '', url)
}

/**
 * Trackers.
 *
 * A tracker is a small spreadsheet with a shape you choose, and charts that
 * follow from that shape rather than from a chart builder — the point is to
 * make logging cheap enough that you actually do it, then get insight for free.
 */
export default function TrackersPage() {
  const trackers = useTrackers()
  const allEntries = useTrackerEntries()
  const worlds = useWorlds()
  const loaded = useTablesLoaded('trackers', 'trackerEntries')
  const settings = useSettings()
  const toast = useToast()

  const [activeId, setActiveId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [editingColumns, setEditingColumns] = useState(false)

  // Follow the list rather than pinning to a tracker that may have been deleted.
  useEffect(() => {
    if (trackers.length === 0) setActiveId(null)
    else if (!activeId || !trackers.some((t) => t.id === activeId)) {
      // A world links here with ?t=<tracker id> to open its problem list.
      const wanted = new URLSearchParams(window.location.search).get('t')
      setActiveId(trackers.some((t) => t.id === wanted) ? wanted : trackers[0].id)
    }
  }, [trackers, activeId])

  const active = trackers.find((t) => t.id === activeId) ?? null
  const entries = useMemo(
    () => allEntries.filter((e) => e.trackerId === activeId),
    [allEntries, activeId],
  )

  // One day's rows, or every row. A link (a world's, say) opens a day with ?day=.
  const [day, setDay] = useState<ISODate | null>(null)
  useEffect(() => {
    setDay(parseDayParam(new URLSearchParams(window.location.search).get('day')))
  }, [])

  function chooseDay(next: ISODate | null) {
    setDay(next)
    writeUrl(activeId, next)
  }

  const todayDate = today(settings.dayStartHour)
  // A tracker that is a world's problem list names its days after the plan.
  const world = useMemo(
    () =>
      worlds.find((w) => w.trackerId === activeId && !w.archived) ??
      worlds.find((w) => w.trackerId === activeId) ??
      null,
    [worlds, activeId],
  )
  const options = useMemo(() => dayOptions(entries, world, day), [entries, world, day])
  const dayEntries = useMemo(
    () => (day ? entries.filter((e) => e.date === day) : entries),
    [entries, day],
  )
  const daySummary = useMemo(
    () => (day && active ? solvedSummary(dayEntries, solvedColumn(active, world)) : null),
    [day, active, dayEntries, world],
  )

  const fileInput = useRef<HTMLInputElement>(null)
  const [csv, setCsv] = useState<{ name: string; table: string[][] } | null>(null)

  async function openCsv(file: File) {
    const table = parseCsv(await file.text())
    if (table.length < 2) {
      toast.error('That file has no rows under its header.')
      return
    }
    setCsv({ name: file.name, table })
  }

  async function sendToRevision(entry: TrackerEntry) {
    if (!active) return
    // The first text column is the row's name as far as a human is concerned.
    const labelColumn = active.columns.find((c) => c.kind === 'text')
    const raw = labelColumn ? entry.values[labelColumn.id] : null
    const title = typeof raw === 'string' && raw.trim() ? raw.trim() : `${active.name} · ${entry.date}`

    const urlColumn = active.columns.find((c) => c.kind === 'url')
    const url = urlColumn ? entry.values[urlColumn.id] : null

    await repo.revisionItems.create({
      title,
      sourceUrl: typeof url === 'string' && url ? url : undefined,
      trackerEntryId: entry.id,
      stage: 0,
      nextDueDate: addDaysISO(today(settings.dayStartHour), settings.revisionIntervals[0] ?? 1),
      history: [],
    })
    toast.success(`“${title}” queued for revision`)
  }

  return (
    <Page
      title="Trackers"
      subtitle="Spreadsheet-style logs with charts that follow your columns"
      actions={
        <div className="flex items-center gap-2">
          {active && (
            <>
              <input
                ref={fileInput}
                type="file"
                accept=".csv,text/csv,.tsv,text/tab-separated-values"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  // Cleared so choosing the same file again still fires.
                  e.target.value = ''
                  if (file) void openCsv(file)
                }}
              />
              <Button
                icon={<FileUp size={14} />}
                shape="round"
                onClick={() => fileInput.current?.click()}
              >
                Import CSV
              </Button>
              <Button
                icon={<Columns3 size={14} />}
                shape="round"
                onClick={() => setEditingColumns(true)}
              >
                Columns
              </Button>
            </>
          )}
          <Button type="primary" icon={<Plus size={14} />} shape="round" onClick={() => setCreating(true)}>
            New tracker
          </Button>
        </div>
      }
    >
      {!loaded ? (
        <div aria-busy aria-label="Loading">
          <div className="mb-4 flex gap-2">
            <SkeletonLine width={110} height={30} />
            <SkeletonLine width={110} height={30} />
          </div>
          <TableSkeleton rows={7} cols={5} />
        </div>
      ) : trackers.length === 0 ? (
        <EmptyState onCreate={() => setCreating(true)} />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Segmented
              value={activeId ?? undefined}
              onChange={(v) => {
                // Another tracker has other days; start it unfiltered.
                setActiveId(v as string)
                setDay(null)
                writeUrl(v as string, null)
              }}
              options={trackers.map((t) => ({
                value: t.id,
                label: (
                  <span className="flex items-center gap-1.5">
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-full"
                      style={{ background: TONE_VAR[(t.color as AccentTone) ?? 'primary'] }}
                    />
                    {t.name}
                  </span>
                ),
              }))}
            />
            <span className="flex-1" />
            {active && entries.length > 0 && (
              <TrackerDayFilter
                options={options}
                value={day}
                todayDate={todayDate}
                summary={daySummary}
                onChange={chooseDay}
              />
            )}
            {active && (
              <Popconfirm
                title={`Delete “${active.name}”?`}
                description={`Its ${entries.length} row${entries.length === 1 ? '' : 's'} go too.`}
                okText="Delete"
                okButtonProps={{ danger: true }}
                onConfirm={async () => {
                  await repo.trackers.remove(active.id)
                  toast.success(`“${active.name}” deleted`)
                }}
              >
                <Tooltip title="Delete tracker">
                  <Button size="small" type="text" danger icon={<Trash2 size={14} />} />
                </Tooltip>
              </Popconfirm>
            )}
          </div>

          {active && (
            <>
              <TrackerGrid
                tracker={active}
                entries={dayEntries}
                onRevise={sendToRevision}
                rowDate={day ?? undefined}
                emptyMessage={
                  day ? (
                    <>
                      Nothing logged for {dayLabel(day, world)}.{' '}
                      <button className="font-medium text-foreground underline" onClick={() => chooseDay(null)}>
                        Show all days
                      </button>{' '}
                      or add a row for this day.
                    </>
                  ) : undefined
                }
              />
              <TrackerCharts tracker={active} entries={entries} />
              <ColumnManager
                tracker={active}
                rowCount={entries.length}
                open={editingColumns}
                onClose={() => setEditingColumns(false)}
              />
              <CsvImportModal
                tracker={active}
                entries={entries}
                file={csv}
                fallbackDate={today(settings.dayStartHour)}
                onClose={() => setCsv(null)}
              />
            </>
          )}
        </>
      )}

      <CreateTrackerModal open={creating} onClose={() => setCreating(false)} onCreated={setActiveId} />
    </Page>
  )
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="card flex flex-col items-center gap-3 py-16 text-center" data-tone="blue">
      <span className="flex h-14 w-14 items-center justify-center rounded-[16px] bg-primary-soft text-primary-soft-fg">
        <Table2 size={26} />
      </span>
      <p className="text-[15px] font-medium">No trackers yet</p>
      <p className="max-w-[52ch] text-[13px] text-muted">
        A tracker is a small spreadsheet — LeetCode problems, Take U Forward lectures, pages read.
        Log rows as you go and the charts build themselves from your columns.
      </p>
      <Button type="primary" shape="round" icon={<Plus size={14} />} onClick={onCreate}>
        Create your first tracker
      </Button>
    </div>
  )
}

function CreateTrackerModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  onCreated: (id: string) => void
}) {
  const [preset, setPreset] = useState<TrackerPreset>(TRACKER_PRESETS[0])
  const [name, setName] = useState(TRACKER_PRESETS[0].name)
  const [saving, setSaving] = useState(false)
  const toast = useToast()

  function choose(p: TrackerPreset) {
    setPreset(p)
    // Only follow the preset's name while the user hasn't written their own.
    setName((current) =>
      TRACKER_PRESETS.some((x) => x.name === current) || !current.trim() ? p.name : current,
    )
  }

  async function create() {
    const trimmed = name.trim() || preset.name
    if (saving) return
    setSaving(true)
    try {
      const tracker = await repo.trackers.create({
        name: trimmed,
        color: preset.tone,
        columns: columnsFromPreset(preset),
      })
      onCreated(tracker.id)
      toast.success(`“${trimmed}” created`)
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title="New tracker"
      open={open}
      onCancel={onClose}
      onOk={create}
      okText="Create"
      confirmLoading={saving}
      width={620}
    >
      <p className="mb-3 text-[12.5px] text-muted">
        Pick a starting shape. Every column can be renamed, retyped or removed afterwards.
      </p>

      <div className="grid gap-2 sm:grid-cols-2">
        {TRACKER_PRESETS.map((p) => {
          const selected = p.key === preset.key
          return (
            <button
              key={p.key}
              onClick={() => choose(p)}
              className={`rounded-[12px] border p-3 text-left transition-colors ${
                selected ? 'border-primary bg-primary-soft' : 'border-border hover:border-primary'
              }`}
            >
              <div className="flex items-center gap-2">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ background: TONE_VAR[p.tone] }}
                />
                <b className="text-[13px]">{p.name}</b>
              </div>
              <p className="mt-1 text-[11.5px] leading-snug text-muted">{p.blurb}</p>
              <p className="mt-1.5 text-[10.5px] text-muted">
                {p.columns.map((c) => c.name).join(' · ')}
              </p>
            </button>
          )
        })}
      </div>

      <label className="field-label mt-4 block" htmlFor="tracker-name">
        Name
      </label>
      <Input
        id="tracker-name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onPressEnter={create}
        placeholder={preset.name}
      />
    </Modal>
  )
}
