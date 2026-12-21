'use client'

import { useMemo, useState } from 'react'
import { Button, DatePicker, Input, Segmented, Select, Tooltip } from 'antd'
import dayjs from 'dayjs'
import { Eye, EyeOff, Plus, Settings2, Trash2 } from 'lucide-react'
import { Page } from '@/components/AppShell'
import { TaskRow } from '@/components/TaskRow'
import { TasksFigure } from '@/components/figures/Figures'
import { CategoryManager } from '@/components/tasks/CategoryManager'
import {
  useSettings,
  useTablesLoaded,
  useTaskCategories,
  useTaskCompletions,
  useTasks,
} from '@/hooks/useData'
import { ListSkeleton } from '@/components/Skeletons'
import { repo } from '@/lib/repo'
import { useToast } from '@/hooks/useToast'
import { categoryMap, sortCategories, TONE_CHIP } from '@/domain/categories'
import { tasksForDate, type DayTask } from '@/domain/today'
import { createTask } from '@/domain/taskDetail'
import { TaskDetail } from '@/components/tasks/TaskDetail'
import { addDaysISO, monthBounds, prettyDate, today, weekBounds } from '@/lib/date'
import {
  HORIZONS,
  PRIORITIES,
  type Horizon,
  type ISODate,
  type Priority,
} from '@/lib/types'

type Scope = 'today' | 'week' | 'month' | 'all'

/**
 * The task list.
 *
 * Horizon-first: the question is almost always "what's on today / this week",
 * so scope leads and the filters refine within it.
 */
export default function TasksPage() {
  const settings = useSettings()
  const tasks = useTasks()
  const completions = useTaskCompletions()
  const categories = useTaskCategories()
  const loaded = useTablesLoaded('tasks', 'taskCompletions', 'taskCategories')
  const toast = useToast()

  const date = today(settings.dayStartHour)
  const catMap = useMemo(() => categoryMap(categories), [categories])
  const activeCategories = useMemo(
    () => sortCategories(categories.filter((c) => !c.archived)),
    [categories],
  )

  const [scope, setScope] = useState<Scope>('today')
  const [categoryFilter, setCategoryFilter] = useState<string | undefined>()
  const [priorityFilter, setPriorityFilter] = useState<Priority | undefined>()
  const [hideDone, setHideDone] = useState(false)
  const [managing, setManaging] = useState(false)
  const [openTaskId, setOpenTaskId] = useState<string | null>(null)
  const openTask = tasks.find((t) => t.id === openTaskId) ?? null

  const range = useMemo(() => {
    if (scope === 'week') return weekBounds(date)
    if (scope === 'month') return monthBounds(date)
    if (scope === 'today') return { start: date, end: date }
    return null
  }, [scope, date])

  /**
   * Grouped by the day each occurrence falls on. Recurring tasks expand across
   * the range, so a daily habit shows up once per day rather than once total.
   */
  const groups = useMemo(() => {
    if (!range) {
      const loose = tasks
        .filter((t) => !t.deletedAt)
        .map<DayTask>((task) => ({ task, status: task.status }))
      return [{ date: null as ISODate | null, entries: loose }]
    }

    const out: { date: ISODate; entries: DayTask[] }[] = []
    for (let d = range.start; d <= range.end; d = addDaysISO(d, 1)) {
      const entries = tasksForDate(tasks, completions, d)
      if (entries.length > 0) out.push({ date: d, entries })
    }
    return out
  }, [tasks, completions, range])

  // Category and priority narrow the set; "hide done" is applied after, so the
  // button can report how many finished tasks it is holding back.
  const scoped = groups.map((g) => ({
    ...g,
    entries: g.entries.filter((e) => {
      if (categoryFilter && e.task.categoryId !== categoryFilter) return false
      if (priorityFilter && e.task.priority !== priorityFilter) return false
      return true
    }),
  }))

  const doneCount = scoped.reduce(
    (n, g) => n + g.entries.filter((e) => e.status === 'done').length,
    0,
  )

  const filtered = scoped
    .map((g) => ({
      ...g,
      entries: hideDone ? g.entries.filter((e) => e.status !== 'done') : g.entries,
    }))
    .filter((g) => g.entries.length > 0)

  const total = filtered.reduce((n, g) => n + g.entries.length, 0)

  return (
    <Page
      title="Tasks"
      subtitle="Daily, weekly and monthly — recurring work expands across the range"
      actions={
        <Button icon={<Settings2 size={14} />} shape="round" onClick={() => setManaging(true)}>
          Categories
        </Button>
      }
    >
      <TaskComposer date={date} categories={activeCategories} />

      <div className="mb-4 mt-4 flex flex-wrap items-center gap-2">
        <Segmented
          value={scope}
          onChange={(v) => setScope(v as Scope)}
          options={[
            { label: 'Today', value: 'today' },
            { label: 'This week', value: 'week' },
            { label: 'This month', value: 'month' },
            { label: 'Everything', value: 'all' },
          ]}
        />
        <Select
          allowClear
          placeholder="Category"
          value={categoryFilter}
          onChange={setCategoryFilter}
          style={{ width: 150 }}
          options={activeCategories.map((c) => ({ value: c.id, label: c.name }))}
        />
        <Select
          allowClear
          placeholder="Priority"
          value={priorityFilter}
          onChange={setPriorityFilter}
          style={{ width: 130 }}
          options={PRIORITIES.map((p) => ({ value: p, label: p[0].toUpperCase() + p.slice(1) }))}
        />
        <Tooltip
          title={
            hideDone
              ? `Completed tasks are hidden — showing only what's left. Click to bring ${
                  doneCount === 1 ? 'it' : 'them'
                } back.`
              : doneCount > 0
                ? `Hide the ${doneCount} finished ${
                    doneCount === 1 ? 'task' : 'tasks'
                  } so only what's left shows.`
                : 'Hides finished tasks so only what’s left shows. Nothing is done yet.'
          }
        >
          <Button
            size="small"
            shape="round"
            type={hideDone ? 'primary' : 'default'}
            icon={hideDone ? <EyeOff size={13} /> : <Eye size={13} />}
            onClick={() => setHideDone((v) => !v)}
          >
            {hideDone ? `Done hidden${doneCount ? ` (${doneCount})` : ''}` : 'Hide done'}
          </Button>
        </Tooltip>
        <span className="flex-1" />
        <span className="text-[12px] text-muted">
          {total} {total === 1 ? 'task' : 'tasks'}
        </span>
      </div>

      {!loaded ? (
        <ListSkeleton rows={6} />
      ) : filtered.length === 0 ? (
        <div className="card flex flex-col items-center gap-3 py-14 text-center" data-tone="pink">
          <TasksFigure size={110} />
          <p className="text-[14px] font-medium">Nothing here</p>
          <p className="max-w-[46ch] text-[13px] text-muted">
            {scope === 'today'
              ? 'No tasks scheduled for today. Add one above, or widen the range.'
              : 'Nothing matches these filters. Try a wider scope.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((group) => (
            <div key={group.date ?? 'all'} className="card p-4" data-tone="pink">
              {group.date && (
                <div className="card-label mb-2 flex items-center gap-2">
                  {group.date === date ? 'Today' : prettyDate(group.date)}
                  <span className="flex-1" />
                  <span className="chip bg-surface-2 text-muted">
                    {group.entries.filter((e) => e.status === 'done').length}/{group.entries.length}
                  </span>
                </div>
              )}
              <div className="-mx-1">
                {group.entries.map((entry) => (
                  <div key={`${entry.task.id}-${group.date}`} className="group/row flex items-center gap-1">
                    <div className="min-w-0 flex-1">
                      <TaskRow
                        entry={entry}
                        date={group.date ?? entry.task.scheduledDate ?? date}
                        categories={catMap}
                        onOpen={setOpenTaskId}
                      />
                    </div>
                    <Tooltip title="Delete task">
                      <Button
                        type="text"
                        size="small"
                        danger
                        className="opacity-0 transition-opacity group-hover/row:opacity-100"
                        icon={<Trash2 size={13} />}
                        onClick={async () => {
                          await repo.tasks.remove(entry.task.id)
                          toast.success(`Deleted "${entry.task.title}"`)
                        }}
                      />
                    </Tooltip>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <CategoryManager
        categories={categories}
        open={managing}
        onClose={() => setManaging(false)}
      />

      <TaskDetail
        task={openTask}
        categories={categories}
        open={!!openTask}
        onClose={() => setOpenTaskId(null)}
      />
    </Page>
  )
}

/** Full add form: title, category, priority, horizon, date and recurrence. */
function TaskComposer({
  date,
  categories,
}: {
  date: ISODate
  categories: ReturnType<typeof sortCategories>
}) {
  const [title, setTitle] = useState('')
  const [categoryId, setCategoryId] = useState<string | undefined>()
  const [priority, setPriority] = useState<Priority>('medium')
  const [horizon, setHorizon] = useState<Horizon>('daily')
  const [when, setWhen] = useState<ISODate>(date)
  const [repeats, setRepeats] = useState(false)
  const [saving, setSaving] = useState(false)
  const toast = useToast()

  const trimmed = title.trim()
  const resolvedCategory = categoryId ?? categories[0]?.id

  async function add() {
    if (!trimmed || saving || !resolvedCategory) return
    setSaving(true)
    try {
      const payload: Parameters<typeof createTask>[0] = {
        title: trimmed,
        categoryId: resolvedCategory,
        status: 'todo',
        priority,
        horizon,
        scheduledDate: when,
      }
      if (repeats) {
        // The horizon picks the natural cadence: a weekly task repeats weekly.
        payload.recurrence = {
          freq: horizon === 'monthly' ? 'monthly' : horizon === 'weekly' ? 'weekly' : 'daily',
          interval: 1,
        }
      }
      await createTask(payload)
      setTitle('')
      toast.success(`Added "${trimmed}"`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="card p-3" data-tone="blue">
      <div className="flex flex-wrap gap-2">
        <Input
          placeholder="What needs doing?"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onPressEnter={add}
          className="!min-w-[200px] !flex-1"
        />
        <Select
          value={resolvedCategory}
          onChange={setCategoryId}
          style={{ width: 140 }}
          placeholder="Category"
          options={categories.map((c) => ({
            value: c.id,
            label: <span className={`chip ${TONE_CHIP[c.tone]}`}>{c.name}</span>,
          }))}
        />
        <Select
          value={priority}
          onChange={setPriority}
          style={{ width: 116 }}
          options={PRIORITIES.map((p) => ({ value: p, label: p[0].toUpperCase() + p.slice(1) }))}
        />
        <Select
          value={horizon}
          onChange={setHorizon}
          style={{ width: 116 }}
          options={HORIZONS.map((h) => ({ value: h, label: h[0].toUpperCase() + h.slice(1) }))}
        />
        <DatePicker
          value={dayjs(when)}
          onChange={(d) => d && setWhen(d.format('YYYY-MM-DD'))}
          allowClear={false}
          style={{ width: 140 }}
        />
        <Tooltip title={`Repeat every ${horizon === 'daily' ? 'day' : horizon.replace('ly', '')}`}>
          <Button
            shape="round"
            type={repeats ? 'primary' : 'default'}
            onClick={() => setRepeats((v) => !v)}
          >
            {repeats ? 'Repeats' : 'One-off'}
          </Button>
        </Tooltip>
        <Button
          type="primary"
          icon={<Plus size={14} />}
          onClick={add}
          loading={saving}
          disabled={!trimmed}
        >
          Add
        </Button>
      </div>
    </div>
  )
}
