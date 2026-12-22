'use client'

import { useState } from 'react'
import { Alert, Button, Input, Modal, Popconfirm, Segmented } from 'antd'
import { Check, Plus, Trash2, X } from 'lucide-react'
import { repo } from '@/lib/repo'
import { uuidv7 } from '@/lib/id'
import { solvedOf, splitProblems, type DayProgress } from '@/domain/worlds'
import { useToast } from '@/hooks/useToast'
import { useTaskCategories, useTasks } from '@/hooks/useData'
import { createDayTask, removeDayTask, updateDayTask, worldCategory } from '@/domain/worldTasks'
import { DAY_LOADS, type DayLoad, type ISODate, type World, type WorldDay } from '@/lib/types'

const LOAD_OPTIONS: { label: string; value: DayLoad }[] = DAY_LOADS.map((l) => ({
  label: l === 'light' ? 'Light' : l === 'heavy' ? 'Heavy' : 'Revision',
  value: l,
}))

/** One row of the problem list while it is being edited. */
interface DraftProblem {
  /** A stable key for React; the tracker row's id when it already exists. */
  key: string
  /** Set only for problems that already have a tracker row. */
  entryId?: string
  name: string
  original?: string
  solved: boolean
}

/**
 * Keeps the world's goal in step with its plan.
 *
 * The goal counts solved problems towards a target fixed when the world was
 * made; without this, adding or removing problems would leave it chasing a
 * number the plan no longer has. Counting the tracker's live rows (rather than
 * adding up the edit) also repairs any drift from edits made under Trackers.
 */
export async function syncWorldGoal(world: World, start: ISODate, end: ISODate): Promise<void> {
  if (!world.goalId) return
  const goal = await repo.goals.get(world.goalId)
  if (!goal || goal.deletedAt) return
  const total = (await repo.trackerEntries.all()).filter(
    (e) => e.trackerId === world.trackerId && !e.deletedAt,
  ).length
  // Only rewrite the title if it is still the one the world gave it.
  const autoTitle = /^(.*): solve \d+ problems?$/.exec(goal.title)
  await repo.goals.update(goal.id, {
    start,
    end,
    metric: { ...goal.metric, target: total },
    ...(autoTitle ? { title: `${autoTitle[1]}: solve ${total} problem${total === 1 ? '' : 's'}` } : {}),
  })
}

/** The plan's bounds follow its days, so the header and calendar stay right. */
function bounds(days: WorldDay[], fallback: World): { start: ISODate; end: ISODate } {
  if (days.length === 0) return { start: fallback.start, end: fallback.end }
  return { start: days[0].date, end: days[days.length - 1].date }
}

const sortDays = (days: WorldDay[]) => [...days].sort((a, b) => a.date.localeCompare(b.date))

/**
 * Edits one plan day, or adds a new one when `progress` is null.
 *
 * A day's problems are tracker rows dated to it, so saving writes those rows
 * as well as the plan: renames, removals and additions go straight to the
 * tracker, and moving the day moves its rows with it.
 */
export function WorldDayEditor({
  world,
  progress,
  defaultDate,
  open,
  onClose,
  onSaved,
}: {
  world: World
  /** The day being edited, or null to add a new one. */
  progress: DayProgress | null
  /** The date a new day starts on. */
  defaultDate: ISODate
  open: boolean
  onClose: () => void
  /** Called with the day's date after saving, or null after deleting it. */
  onSaved?: (date: ISODate | null) => void
}) {
  return (
    <Modal
      open={open}
      onCancel={onClose}
      destroyOnHidden
      width={640}
      title={progress ? 'Edit day' : 'Add a day'}
      footer={null}
    >
      {/* Mounted per opening, so the draft always starts from the saved day. */}
      {open && (
        <EditorBody
          world={world}
          progress={progress}
          defaultDate={defaultDate}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
    </Modal>
  )
}

function EditorBody({
  world,
  progress,
  defaultDate,
  onClose,
  onSaved,
}: {
  world: World
  progress: DayProgress | null
  defaultDate: ISODate
  onClose: () => void
  onSaved?: (date: ISODate | null) => void
}) {
  const toast = useToast()
  const tasks = useTasks()
  const categories = useTaskCategories()
  const day = progress?.day
  const [date, setDate] = useState<ISODate>(day?.date ?? defaultDate)
  const [load, setLoad] = useState<DayLoad>(day?.load ?? 'light')
  const [topic, setTopic] = useState(day?.topic ?? '')
  const [learn, setLearn] = useState(day?.learn ?? '')
  const [classTopics, setClassTopics] = useState(day?.classTopics ?? '')
  const [practiceNote, setPracticeNote] = useState(day?.practiceNote ?? '')
  const [notes, setNotes] = useState(day?.notes ?? '')
  const [problems, setProblems] = useState<DraftProblem[]>(() =>
    (progress?.problems ?? []).map((e) => {
      const v = e.values[world.problemColumnId]
      const name = typeof v === 'string' ? v : ''
      return { key: e.id, entryId: e.id, name, original: name, solved: solvedOf(world, e) }
    }),
  )
  const [adding, setAdding] = useState('')
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null)
  const [triedSave, setTriedSave] = useState(false)

  const original = progress?.problems ?? []
  const keptIds = new Set(problems.map((p) => p.entryId).filter(Boolean))
  const removedCount = original.filter((e) => !keptIds.has(e.id)).length

  const clash = world.days.some((d) => d.date === date && d.id !== day?.id)
  const dateError = !/^\d{4}-\d{2}-\d{2}$/.test(date)
    ? 'Pick a date.'
    : clash
      ? 'Another day of this plan is already on this date.'
      : null
  const topicError = topic.trim() ? null : 'Give the day a topic.'

  function addFromInput() {
    const names = splitProblems(adding)
    if (names.length === 0) return
    setProblems((ps) => [...ps, ...names.map((name) => ({ key: uuidv7(), name, solved: false }))])
    setAdding('')
  }

  async function save() {
    setTriedSave(true)
    if (dateError || topicError) return
    // Anything still in the "add" box is clearly meant to be added.
    const pendingNames = splitProblems(adding)
    const drafts = [
      ...problems,
      ...pendingNames.map((name) => ({ key: uuidv7(), name, solved: false }) as DraftProblem),
    ]

    setBusy('save')
    try {
      const fields = {
        date,
        load,
        topic: topic.trim(),
        learn: learn.trim() || undefined,
        classTopics: classTopics.trim() || undefined,
        practiceNote: practiceNote.trim() || undefined,
        notes: notes.trim() || undefined,
      }
      const nextDay: WorldDay = { id: day?.id ?? uuidv7(), taskId: day?.taskId ?? null, ...fields }
      const problemCount = drafts.filter((p) => p.name.trim()).length
      // The day's task follows its title, date and problem count; a new day gets
      // one only if the world mirrors its days into Tasks at all.
      if (nextDay.taskId) {
        await updateDayTask(world, nextDay, problemCount)
      } else if (!day && world.days.some((d) => d.taskId)) {
        nextDay.taskId = await createDayTask(world, nextDay, problemCount, worldCategory(world, tasks, categories))
      }
      const days = sortDays(
        day ? world.days.map((d) => (d.id === day.id ? nextDay : d)) : [...world.days, nextDay],
      )
      const { start, end } = bounds(days, world)

      // Tracker rows first: if one fails, the plan still points at the old date.
      const kept = new Set(drafts.map((p) => p.entryId).filter(Boolean))
      for (const e of original) {
        if (!kept.has(e.id)) await repo.trackerEntries.remove(e.id)
      }
      const moved = day && day.date !== date
      for (const p of drafts) {
        if (!p.entryId) continue
        const entry = original.find((e) => e.id === p.entryId)
        if (!entry) continue
        const name = p.name.trim()
        const renamed = name && name !== p.original
        if (!renamed && !moved) continue
        await repo.trackerEntries.update(entry.id, {
          ...(moved ? { date } : {}),
          ...(renamed ? { values: { ...entry.values, [world.problemColumnId]: name } } : {}),
        })
      }
      const fresh = drafts.filter((p) => !p.entryId && p.name.trim())
      if (fresh.length > 0) {
        await repo.trackerEntries.createMany(
          fresh.map((p) => ({
            trackerId: world.trackerId,
            date,
            values: { [world.problemColumnId]: p.name.trim(), [world.solvedColumnId]: false },
          })),
        )
      }

      await repo.worlds.update(world.id, { days, start, end })
      await syncWorldGoal(world, start, end)
      toast.success(day ? 'Day saved' : 'Day added')
      onSaved?.(date)
      onClose()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save the day.')
    } finally {
      setBusy(null)
    }
  }

  async function remove() {
    if (!day) return
    setBusy('delete')
    try {
      for (const e of original) await repo.trackerEntries.remove(e.id)
      await removeDayTask(day)
      const days = world.days.filter((d) => d.id !== day.id)
      const { start, end } = bounds(sortDays(days), world)
      await repo.worlds.update(world.id, { days, start, end })
      await syncWorldGoal(world, start, end)
      toast.success('Day deleted')
      onSaved?.(null)
      onClose()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not delete the day.')
    } finally {
      setBusy(null)
    }
  }

  const count = original.length

  return (
    <div className="flex flex-col gap-4 pt-1">
      <div className="grid gap-3 sm:grid-cols-[180px_minmax(0,1fr)]">
        <div>
          <label className="field-label" htmlFor="day-date">
            Date
          </label>
          <Input
            id="day-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            status={triedSave && dateError ? 'error' : clash ? 'error' : undefined}
          />
          {(clash || (triedSave && dateError)) && (
            <p className="mt-1 text-[11.5px] text-danger">{dateError}</p>
          )}
        </div>
        <div>
          <span className="field-label">Load</span>
          <Segmented block value={load} onChange={(v) => setLoad(v as DayLoad)} options={LOAD_OPTIONS} />
        </div>
      </div>

      <div>
        <label className="field-label" htmlFor="day-topic">
          Topic
        </label>
        <Input
          id="day-topic"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="e.g. Binary search on answers"
          status={triedSave && topicError ? 'error' : undefined}
        />
        {triedSave && topicError && <p className="mt-1 text-[11.5px] text-danger">{topicError}</p>}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor="day-learn">
            Learn first
          </label>
          <Input.TextArea
            id="day-learn"
            value={learn}
            onChange={(e) => setLearn(e.target.value)}
            autoSize={{ minRows: 2, maxRows: 5 }}
            placeholder="What to read or watch before practising"
          />
        </div>
        <div>
          <label className="field-label" htmlFor="day-classes">
            Scaler Topics
          </label>
          <Input.TextArea
            id="day-classes"
            value={classTopics}
            onChange={(e) => setClassTopics(e.target.value)}
            autoSize={{ minRows: 2, maxRows: 5 }}
            placeholder="Which classes this day follows up on"
          />
        </div>
      </div>

      <div>
        <span className="field-label">
          Problems{' '}
          {problems.length > 0 && <span className="font-normal text-muted">· {problems.length}</span>}
        </span>
        {problems.length > 0 && (
          <div className="mb-2 flex flex-col gap-1.5">
            {problems.map((p) => (
              <div key={p.key} className="flex items-center gap-2">
                <span
                  className={`flex size-4 shrink-0 items-center justify-center rounded-full ${
                    p.solved ? 'bg-success text-success-fg' : 'border border-border'
                  }`}
                  title={p.solved ? 'Solved' : 'Not solved yet'}
                >
                  {p.solved && <Check size={10} strokeWidth={3} />}
                </span>
                <Input
                  size="small"
                  value={p.name}
                  aria-label="Problem name"
                  onChange={(e) =>
                    setProblems((ps) => ps.map((q) => (q.key === p.key ? { ...q, name: e.target.value } : q)))
                  }
                />
                {p.solved ? (
                  <Popconfirm
                    title="It's marked solved; remove anyway?"
                    okText="Remove"
                    okButtonProps={{ danger: true }}
                    onConfirm={() => setProblems((ps) => ps.filter((q) => q.key !== p.key))}
                  >
                    <Button size="small" type="text" icon={<X size={14} />} aria-label="Remove problem" />
                  </Popconfirm>
                ) : (
                  <Button
                    size="small"
                    type="text"
                    icon={<X size={14} />}
                    aria-label="Remove problem"
                    onClick={() => setProblems((ps) => ps.filter((q) => q.key !== p.key))}
                  />
                )}
              </div>
            ))}
          </div>
        )}
        <div className="flex items-start gap-2">
          <Input.TextArea
            value={adding}
            onChange={(e) => setAdding(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                addFromInput()
              }
            }}
            autoSize={{ minRows: 1, maxRows: 4 }}
            placeholder="Add problems — paste a list separated by commas or new lines"
            aria-label="Add problems"
          />
          <Button shape="round" icon={<Plus size={14} />} onClick={addFromInput} disabled={!adding.trim()}>
            Add
          </Button>
        </div>
        {removedCount > 0 && (
          <Alert
            className="mt-2"
            type="warning"
            showIcon
            title={`${removedCount} problem${removedCount === 1 ? '' : 's'} will be removed from the tracker when you save.`}
          />
        )}
      </div>

      <div>
        <label className="field-label" htmlFor="day-practice">
          Instruction instead of a problem list
        </label>
        <Input.TextArea
          id="day-practice"
          value={practiceNote}
          onChange={(e) => setPracticeNote(e.target.value)}
          autoSize={{ minRows: 1, maxRows: 4 }}
          placeholder="e.g. redo every unsolved problem"
        />
      </div>

      <div>
        <label className="field-label" htmlFor="day-notes">
          Notes
        </label>
        <Input.TextArea
          id="day-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          autoSize={{ minRows: 1, maxRows: 4 }}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
        {day && (
          <Popconfirm
            title="Delete this day?"
            description={
              count > 0
                ? `Its ${count} problem${count === 1 ? '' : 's'} will be removed from the tracker too.`
                : 'It has no problems.'
            }
            okText="Delete day"
            okButtonProps={{ danger: true }}
            onConfirm={() => void remove()}
          >
            <Button
              shape="round"
              danger
              icon={<Trash2 size={14} />}
              loading={busy === 'delete'}
              disabled={busy === 'save'}
            >
              Delete day
            </Button>
          </Popconfirm>
        )}
        <span className="flex-1" />
        <Button shape="round" onClick={onClose} disabled={!!busy}>
          Cancel
        </Button>
        <Button
          shape="round"
          type="primary"
          loading={busy === 'save'}
          disabled={busy === 'delete'}
          onClick={() => void save()}
        >
          {day ? 'Save day' : 'Add day'}
        </Button>
      </div>
    </div>
  )
}
