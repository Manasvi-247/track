'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Checkbox, Input, Modal, Select } from 'antd'
import { ArrowRight } from 'lucide-react'
import { repo } from '@/lib/repo'
import { useToast } from '@/hooks/useToast'
import { KIND_LABEL } from './ColumnManager'
import {
  buildImport,
  planImport,
  planProblems,
  type ColumnTarget,
  type HeaderPlan,
} from '@/domain/csvImport'
import { COLUMN_KINDS, type CellValue, type ColumnKind, type ISODate, type Tracker, type TrackerEntry } from '@/lib/types'

/** Big enough to be few requests, small enough not to hit a body limit. */
const CHUNK = 200
const PREVIEW_ROWS = 5

/**
 * The step between choosing a file and writing anything.
 *
 * Shows where every CSV column will land — an existing column, a new one, the
 * row's date, or nowhere — and lets each be changed. Unmatched headers arrive
 * as new columns named after the header, typed from their values; the name
 * and type are both editable here, so a sheet's "time_taken" can become a
 * tidy "Time taken" duration column before it exists.
 */
export function CsvImportModal({
  tracker,
  entries,
  file,
  fallbackDate,
  onClose,
}: {
  tracker: Tracker
  entries: TrackerEntry[]
  /** The parsed file; null keeps the modal closed. */
  file: { name: string; table: string[][] } | null
  fallbackDate: ISODate
  onClose: () => void
}) {
  const toast = useToast()
  const [plan, setPlan] = useState<HeaderPlan[]>([])
  const [skipDuplicates, setSkipDuplicates] = useState(true)
  const [saving, setSaving] = useState(false)

  /*
   * The first guess for each header, so flipping back to "New column" restores
   * the inferred type instead of resetting to text.
   *
   * Planned once per file, against the tracker as it was when the file was
   * picked. Following the tracker live would re-plan the moment the import
   * saves its new columns — the mapping would snap back to defaults and the
   * rows just written would show up as duplicates while the save finished.
   */
  const trackerRef = useRef(tracker)
  trackerRef.current = tracker
  const initial = useMemo(() => (file ? planImport(trackerRef.current, file.table) : []), [file])
  useEffect(() => setPlan(initial), [initial])

  const checked = useMemo(() => planProblems(tracker, plan), [tracker, plan])
  const live = useMemo(
    () =>
      file && plan.length
        ? buildImport(tracker, file.table, plan, {
            fallbackDate,
            existingEntries: entries,
            skipDuplicates,
          })
        : null,
    [file, plan, tracker, fallbackDate, entries, skipDuplicates],
  )
  // While saving, show what is being written rather than a preview that
  // recomputes against the half-written result.
  const [frozen, setFrozen] = useState<typeof live>(null)
  const result = saving && frozen ? frozen : live
  // Mid-save, the new columns already exist and would read as name clashes.
  const problems = saving ? [] : checked

  const setTarget = (index: number, target: ColumnTarget) =>
    setPlan((current) => current.map((p) => (p.index === index ? { ...p, target } : p)))

  const newColumns = plan.filter((p) => p.target.type === 'new').length
  const dataRows = (file?.table.length ?? 1) - 1
  const hasDateColumn = plan.some((p) => p.target.type === 'date')

  async function runImport() {
    if (!result || saving) return
    setFrozen(result)
    setSaving(true)
    try {
      // Columns first: entries refer to the new columns by id.
      if (result.columnsChanged) {
        await repo.trackers.update(tracker.id, { columns: result.columns })
      }
      for (let i = 0; i < result.entries.length; i += CHUNK) {
        await repo.trackerEntries.createMany(
          result.entries.slice(i, i + CHUNK).map((e) => ({ trackerId: tracker.id, ...e })),
        )
      }
      const n = result.entries.length
      toast.success(`Imported ${n} row${n === 1 ? '' : 's'} into “${tracker.name}”`)
      onClose()
    } catch (error) {
      console.error(error)
      toast.error('The import failed part-way. Check the tracker before trying again.')
    } finally {
      setSaving(false)
    }
  }

  // The columns the preview shows: only those this file actually fills.
  const shown = useMemo(() => {
    if (!result) return []
    const filled = new Set<string>()
    for (const p of plan) {
      if (p.target.type === 'existing') filled.add(p.target.columnId)
    }
    const known = new Set(tracker.columns.map((c) => c.id))
    return result.columns.filter((c) => filled.has(c.id) || !known.has(c.id))
  }, [result, plan, tracker.columns])

  const importCount = result?.entries.length ?? 0

  return (
    <Modal
      title={`Import CSV into “${tracker.name}”`}
      open={Boolean(file)}
      onCancel={onClose}
      onOk={runImport}
      okText={importCount ? `Import ${importCount} row${importCount === 1 ? '' : 's'}` : 'Import'}
      okButtonProps={{ disabled: problems.length > 0 || importCount === 0 }}
      confirmLoading={saving}
      width={880}
      destroyOnHidden
    >
      <p className="mb-3 text-[12.5px] text-muted">
        <b className="font-medium text-foreground">{file?.name}</b> · {dataRows} row
        {dataRows === 1 ? '' : 's'} · {plan.length} column{plan.length === 1 ? '' : 's'}
        {newColumns > 0 && ` · ${newColumns} new`}
      </p>

      <p className="card-label mb-2">Columns</p>
      <div className="max-h-[300px] space-y-1.5 overflow-y-auto pr-1">
        {plan.map((p) => (
          <MappingRow
            key={p.index}
            plan={p}
            tracker={tracker}
            inferred={initial.find((i) => i.index === p.index)?.target}
            onChange={(t) => setTarget(p.index, t)}
          />
        ))}
      </div>

      {problems.length > 0 && (
        <Alert
          className="!mt-3"
          type="warning"
          showIcon
          title={problems.length === 1 ? problems[0] : 'Fix these before importing'}
          description={
            problems.length > 1 ? (
              <ul className="list-disc pl-4">
                {problems.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            ) : undefined
          }
        />
      )}

      {result && (
        <>
          <p className="card-label mb-2 mt-5">Preview</p>
          <div className="overflow-x-auto rounded-[10px] border border-border">
            <table className="w-full text-[12px]">
              <thead className="bg-surface-2 text-left text-muted">
                <tr>
                  <th className="px-2.5 py-1.5 font-medium">Date</th>
                  {shown.map((c) => (
                    <th key={c.id} className="whitespace-nowrap px-2.5 py-1.5 font-medium">
                      {c.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.entries.slice(0, PREVIEW_ROWS).map((e, i) => (
                  <tr key={i} className="border-t border-border">
                    <td className="whitespace-nowrap px-2.5 py-1.5 tnum">{e.date}</td>
                    {shown.map((c) => (
                      <td key={c.id} className="max-w-[220px] truncate px-2.5 py-1.5">
                        {formatCell(c.kind, e.values[c.id])}
                      </td>
                    ))}
                  </tr>
                ))}
                {result.entries.length === 0 && (
                  <tr>
                    <td colSpan={shown.length + 1} className="px-2.5 py-3 text-center text-muted">
                      Nothing new to import.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <ul className="mt-2.5 space-y-0.5 text-[11.5px] text-muted">
            {result.entries.length > PREVIEW_ROWS && (
              <li>…and {result.entries.length - PREVIEW_ROWS} more.</li>
            )}
            {!hasDateColumn && <li>No date column — every row is dated {fallbackDate}.</li>}
            {result.undated > 0 && (
              <li>
                {result.undated} date{result.undated === 1 ? '' : 's'} couldn’t be read; those rows
                are dated {fallbackDate}.
              </li>
            )}
            {result.unreadable > 0 && (
              <li>
                {result.unreadable} cell{result.unreadable === 1 ? '' : 's'} didn’t fit the
                column’s type and will be left blank.
              </li>
            )}
            {result.duplicates > 0 && (
              <li>
                {result.duplicates} row{result.duplicates === 1 ? ' is' : 's are'} already in this
                tracker and will be skipped.
              </li>
            )}
          </ul>

          <Checkbox
            className="!mt-3"
            checked={skipDuplicates}
            onChange={(e) => setSkipDuplicates(e.target.checked)}
          >
            <span className="text-[12.5px]">Skip rows that are already in this tracker</span>
          </Checkbox>
        </>
      )}
    </Modal>
  )
}

/** One CSV column and where it goes. */
function MappingRow({
  plan,
  tracker,
  inferred,
  onChange,
}: {
  plan: HeaderPlan
  tracker: Tracker
  inferred?: ColumnTarget
  onChange: (target: ColumnTarget) => void
}) {
  const t = plan.target
  const value =
    t.type === 'existing' ? `col:${t.columnId}` : t.type // 'new' | 'date' | 'skip'

  function choose(v: string) {
    if (v.startsWith('col:')) onChange({ type: 'existing', columnId: v.slice(4) })
    else if (v === 'date') onChange({ type: 'date' })
    else if (v === 'skip') onChange({ type: 'skip' })
    else if (inferred?.type === 'new') onChange(inferred)
    else onChange({ type: 'new', name: plan.header, kind: 'text' })
  }

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-[10px] bg-surface-2 px-2.5 py-2">
      <div className="min-w-0 basis-[180px] grow-0">
        <div className="truncate text-[12.5px] font-medium">{plan.header}</div>
        <div className="truncate text-[11px] text-muted">
          {plan.sample ? `e.g. ${plan.sample}` : 'empty'}
        </div>
      </div>

      <ArrowRight size={13} className="shrink-0 text-muted" />

      <Select
        size="small"
        value={value}
        onChange={choose}
        className="!w-[170px]"
        popupMatchSelectWidth={false}
        options={[
          { value: 'new', label: 'New column' },
          { value: 'date', label: 'Row date' },
          { value: 'skip', label: 'Skip' },
          {
            label: 'Existing column',
            options: tracker.columns.map((c) => ({ value: `col:${c.id}`, label: c.name })),
          },
        ]}
      />

      {t.type === 'new' && (
        <>
          <Input
            size="small"
            value={t.name}
            onChange={(e) => onChange({ ...t, name: e.target.value })}
            placeholder="Column name"
            aria-label={`Name for the new column from ${plan.header}`}
            className="!w-[170px]"
          />
          <Select
            size="small"
            value={t.kind}
            onChange={(kind: ColumnKind) =>
              onChange({
                ...t,
                kind,
                // Keep the inferred choices if this lands back on "Choice".
                options:
                  kind === 'select' && inferred?.type === 'new' ? inferred.options : t.options,
              })
            }
            className="!w-[140px]"
            options={COLUMN_KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] }))}
          />
        </>
      )}
    </div>
  )
}

function formatCell(kind: ColumnKind, value: CellValue): string {
  if (kind === 'checkbox') return value ? '✓' : '–'
  if (value === null || value === undefined || value === '') return '—'
  if (kind === 'duration' && typeof value === 'number') return `${value}m`
  return String(value)
}
