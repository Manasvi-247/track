'use client'

import { useMemo, useRef, useState } from 'react'
import { Alert, Button, Checkbox, Input, Modal, Select } from 'antd'
import { FileUp } from 'lucide-react'
import { parseCsv } from '@/domain/csvImport'
import { guessMapping, parsePlan, PLAN_FIELDS, type PlanField, type PlanMapping } from '@/domain/worlds'
import { createWorld } from '@/domain/worldActions'
import { TONE_VAR } from '@/domain/categories'
import { prettyDate, today } from '@/lib/date'
import { useToast } from '@/hooks/useToast'
import { useTaskCategories } from '@/hooks/useData'
import { defaultWorldCategory } from '@/domain/worldTasks'
import type { AccentTone, World } from '@/lib/types'

const TONES: AccentTone[] = ['primary', 'info', 'success', 'warn', 'pink', 'danger']

const FIELD_LABEL: Record<PlanField, string> = {
  date: 'Date',
  load: 'Load',
  topic: 'Topic',
  classTopics: 'Scaler Topics',
  learn: 'Learn first',
  practice: 'Practice problems',
  notes: 'Notes',
}

export const LOAD_LABEL = { light: 'Light', heavy: 'Heavy', revision: 'Revision' } as const

/**
 * Starting a world from a plan file.
 *
 * Everything is shown before it is written: which columns were understood,
 * how many days and problems that makes, and the first few days as they will
 * appear. Nothing exists until Create is pressed.
 */
export function NewWorldModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  onCreated: (world: World) => void
}) {
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('DSA world')
  const [tone, setTone] = useState<AccentTone>('primary')
  const [source, setSource] = useState<{ label: string; table: string[][] } | null>(null)
  const [mapping, setMapping] = useState<PlanMapping | null>(null)
  const [startDate, setStartDate] = useState<string>(today())
  const [pasting, setPasting] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const categories = useTaskCategories().filter((c) => !c.archived)
  const [picked, setPicked] = useState<string | null>(null)
  // Until the user picks, follow the default, which only exists once categories load.
  const categoryId =
    picked && categories.some((c) => c.id === picked) ? picked : defaultWorldCategory(categories)
  const [withTasks, setWithTasks] = useState(true)

  const plan = useMemo(
    () => (source && mapping ? parsePlan(source.table, { mapping, startDate: startDate || null }) : null),
    [source, mapping, startDate],
  )
  const problems = plan?.days.reduce((n, d) => n + d.problems.length, 0) ?? 0
  const missing = plan
    ? (['date', 'topic', 'practice'] as PlanField[]).filter((f) => !plan.fields[f])
    : []

  function load(label: string, text: string) {
    const table = parseCsv(text)
    setSource({ label, table })
    setMapping(guessMapping(table[0] ?? []))
  }

  function reset() {
    setSource(null)
    setMapping(null)
    setPasting(false)
    setBusy(null)
  }

  async function create() {
    if (!plan) return
    setBusy('Creating…')
    try {
      const world = await createWorld({
        name: name.trim() || 'Untitled world',
        tone,
        days: plan.days,
        categoryId,
        withTasks,
        onProgress: setBusy,
      })
      toast.success(`“${world.name}” is ready`)
      reset()
      onCreated(world)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not create the world.')
      setBusy(null)
    }
  }

  return (
    <Modal
      open={open}
      title="New world"
      width={720}
      destroyOnHidden
      onCancel={() => {
        if (busy) return
        reset()
        onClose()
      }}
      footer={
        <div className="flex items-center gap-2">
          <span className="flex-1 text-left text-[12px] text-muted">{busy}</span>
          <Button shape="round" disabled={!!busy} onClick={() => { reset(); onClose() }}>
            Cancel
          </Button>
          <Button
            type="primary"
            shape="round"
            loading={!!busy}
            disabled={!plan || plan.days.length === 0}
            onClick={create}
          >
            Create world
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5 pt-1">
        <p className="text-[13px] text-muted">
          A world keeps one study plan in one place: each day’s topic, its problems to tick off,
          your progress and what to revise.
        </p>

        <div className="flex flex-wrap items-end gap-4">
          <label className="flex min-w-[240px] flex-1 flex-col gap-1">
            <span className="field-label">Name</span>
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
          </label>
          <div className="flex flex-col gap-1">
            <span className="field-label">Colour</span>
            <div className="flex h-8 items-center gap-1.5">
              {TONES.map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-label={t}
                  aria-pressed={tone === t}
                  onClick={() => setTone(t)}
                  className={`h-6 w-6 rounded-full border-2 ${tone === t ? 'border-foreground' : 'border-transparent'}`}
                  style={{ background: TONE_VAR[t] }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="field-label">Your plan</span>
          {!source && !pasting && (
            <div className="flex flex-col items-center gap-2 rounded-[12px] border border-dashed border-border px-4 py-7 text-center">
              <p className="text-[13px]">
                A CSV with one row per day, any subject: a <b>topic</b> and the <b>problems or tasks</b>{' '}
                to do (separated by commas), plus a date if you have one.
              </p>
              <p className="text-[12px] text-muted">
                Column names don’t have to match: you choose which column is which before anything is
                created.
              </p>
              <div className="mt-1 flex gap-2">
                <Button shape="round" icon={<FileUp size={14} />} onClick={() => input.current?.click()}>
                  Choose file
                </Button>
                <Button shape="round" type="text" onClick={() => setPasting(true)}>
                  Paste from a sheet
                </Button>
              </div>
            </div>
          )}
          {pasting && !source && (
            <Input.TextArea
              autoFocus
              rows={6}
              placeholder="Select the plan in your spreadsheet, header row included, copy, and paste here."
              onChange={(e) =>
                e.target.value.trim() && load('Pasted plan', e.target.value)
              }
            />
          )}
          <input
            ref={input}
            type="file"
            hidden
            accept=".csv,text/csv,.tsv,text/tab-separated-values,.txt"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) load(file.name, await file.text())
            }}
          />
        </div>

        {plan && source && mapping && (
          <PlanPreview
            label={source.label}
            table={source.table}
            mapping={mapping}
            onMap={(field, index) =>
              setMapping((m) => {
                if (!m) return m
                // A column feeds one field, so taking it clears whichever field had it.
                const next = { ...m }
                for (const f of PLAN_FIELDS) if (next[f] === index && index !== null) next[f] = null
                next[field] = index
                return next
              })
            }
            startDate={startDate}
            onStartDate={setStartDate}
            plan={plan}
            problems={problems}
            missing={missing}
            onClear={reset}
          />
        )}

        {plan && plan.days.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[12px] bg-surface-2 px-3 py-2.5 text-[13px]">
            <Checkbox checked={withTasks} onChange={(e) => setWithTasks(e.target.checked)}>
              Add each day to Tasks
            </Checkbox>
            {withTasks && (
              <>
                <span className="text-muted">in</span>
                <Select
                  size="small"
                  className="min-w-[140px]"
                  value={categoryId}
                  onChange={setPicked}
                  options={categories.map((c) => ({ value: c.id, label: c.name }))}
                />
              </>
            )}
            <span className="w-full text-[12px] text-muted">
              One task per day, ticked off by itself once all that day’s problems are solved.
            </span>
          </div>
        )}
      </div>
    </Modal>
  )
}

function PlanPreview({
  label,
  table,
  mapping,
  onMap,
  startDate,
  onStartDate,
  plan,
  problems,
  missing,
  onClear,
}: {
  label: string
  table: string[][]
  mapping: PlanMapping
  onMap: (field: PlanField, index: number | null) => void
  startDate: string
  onStartDate: (d: string) => void
  plan: ReturnType<typeof parsePlan>
  problems: number
  missing: PlanField[]
  onClear: () => void
}) {
  const { days, skipped } = plan
  const header = table[0] ?? []
  const sample = (i: number) => table.slice(1).find((r) => r[i]?.trim())?.[i]?.trim() ?? ''
  const columnOptions = [
    { value: -1, label: 'Not in this file' },
    ...header.map((h, i) => ({
      value: i,
      label: (
        <span className="flex items-baseline gap-2">
          <span>{h || `Column ${i + 1}`}</span>
          <span className="truncate text-[11px] text-muted">{sample(i).slice(0, 40)}</span>
        </span>
      ),
      search: h,
    })),
  ]
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2 text-[13px]">
        <b className="truncate">{label}</b>
        <Button size="small" type="link" onClick={onClear}>
          Use another
        </Button>
      </div>

      <div className="rounded-[12px] border border-border p-3">
        <p className="mb-2 text-[12px] font-medium">Which column is which</p>
        <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
          {PLAN_FIELDS.map((f) => (
            <label key={f} className="flex items-center gap-2 text-[13px]">
              <span className="w-[120px] shrink-0 text-muted">
                {FIELD_LABEL[f]}
                {f === 'date' || f === 'topic' ? ' *' : ''}
              </span>
              <Select
                size="small"
                className="min-w-0 flex-1"
                value={mapping[f] ?? -1}
                options={columnOptions}
                optionFilterProp="search"
                showSearch
                onChange={(v: number) => onMap(f, v === -1 ? null : v)}
              />
            </label>
          ))}
        </div>
        {mapping.date === null && (
          <label className="mt-3 flex items-center gap-2 text-[13px]">
            <span className="text-muted">No date column, so row 1 is</span>
            <Input
              type="date"
              size="small"
              className="w-[150px]"
              value={startDate}
              onChange={(e) => onStartDate(e.target.value)}
            />
            <span className="text-muted">and each row after it is the next day.</span>
          </label>
        )}
      </div>

      {days.length === 0 ? (
        <Alert
          type="error"
          showIcon
          title="No days found yet"
          description={
            mapping.date === null
              ? 'Pick a start date above.'
              : `None of the values in “${header[mapping.date] ?? ''}” read as dates. Pick another column, or choose “Not in this file” and give a start date.`
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            <Stat value={days.length} label="days" />
            <Stat value={problems} label="problems to tick off" />
            <Stat
              value={`${prettyDate(days[0].date)} – ${prettyDate(days[days.length - 1].date)}`}
              label="dates"
              small
            />
          </div>

          {missing.includes('topic') && (
            <Alert type="warning" showIcon title="No topic column picked, so days will be called “Untitled day”." />
          )}
          {missing.includes('practice') && (
            <Alert type="warning" showIcon title="No practice column found, so days will have no problems to tick off." />
          )}
          {skipped.length > 0 && (
            <Alert
              type="warning"
              showIcon
              title={`${skipped.length} row${skipped.length === 1 ? '' : 's'} skipped`}
              description={skipped.slice(0, 3).map((s) => `Row ${s.row}: ${s.reason}`).join(' · ')}
            />
          )}

          <div className="flex flex-col divide-y divide-border rounded-[12px] border border-border">
            {days.slice(0, 3).map((d) => (
              <div key={d.date} className="flex flex-col gap-1 px-3 py-2.5">
                <div className="flex items-center gap-2 text-[13px]">
                  <span className="text-muted">{prettyDate(d.date)}</span>
                  <span className="rounded-full bg-surface-2 px-2 text-[11px]">{LOAD_LABEL[d.load]}</span>
                  <b className="truncate">{d.topic}</b>
                </div>
                <p className="text-[12px] text-muted">
                  {d.problems.length > 0
                    ? `${d.problems.length} problems: ${d.problems.slice(0, 4).join(', ')}${d.problems.length > 4 ? '…' : ''}`
                    : d.practiceNote ?? 'No problems'}
                </p>
              </div>
            ))}
            {days.length > 3 && (
              <p className="px-3 py-2 text-[12px] text-muted">and {days.length - 3} more days</p>
            )}
          </div>
        </>
      )}
    </div>
  )
}

function Stat({ value, label, small }: { value: React.ReactNode; label: string; small?: boolean }) {
  return (
    <div className="rounded-[12px] bg-surface-2 px-3 py-2">
      <div className={small ? 'text-[13px] font-semibold' : 'text-[20px] font-bold'}>{value}</div>
      <div className="text-[11px] text-muted">{label}</div>
    </div>
  )
}
