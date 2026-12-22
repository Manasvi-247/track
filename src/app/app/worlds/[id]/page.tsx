'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { Button, Dropdown, Modal, Segmented } from 'antd'
import { CalendarPlus, ExternalLink, ListChecks, MoreHorizontal, Target, Trash2 } from 'lucide-react'
import { format } from 'date-fns'
import { Page } from '@/components/AppShell'
import { WorldToday } from '@/components/worlds/WorldToday'
import { WorldDayEditor } from '@/components/worlds/WorldDayEditor'
import { WorldRoadmap } from '@/components/worlds/WorldRoadmap'
import { WorldProblems, type ProblemFilter } from '@/components/worlds/WorldProblems'
import { ThinBar, useSolvedToggle } from '@/components/worlds/WorldShared'
import {
  useRevisionItems,
  useSettings,
  useTablesLoaded,
  useTaskCategories,
  useTasks,
  useTrackerEntries,
  useWorlds,
} from '@/hooks/useData'
import { CardSkeleton, ListSkeleton, SkeletonLine } from '@/components/Skeletons'
import { useToast } from '@/hooks/useToast'
import { repo } from '@/lib/repo'
import { TONE_VAR } from '@/domain/categories'
import { dayProgress, summarise, type DayProgress, type WorldSummary } from '@/domain/worlds'
import { deleteWorld } from '@/domain/worldActions'
import { createDayTasks, worldCategory } from '@/domain/worldTasks'
import { addDaysISO, daysBetween, fromISODate, today } from '@/lib/date'
import type { ISODate, RevisionItem, World } from '@/lib/types'

type View = 'today' | 'roadmap' | 'problems'

const PACE: Record<WorldSummary['pace'], { tone: string; text: (s: WorldSummary) => string }> = {
  'on-track': { tone: 'bg-success-soft text-success-soft-fg', text: () => 'On track' },
  ahead: { tone: 'bg-success-soft text-success-soft-fg', text: () => 'Ahead' },
  behind: {
    tone: 'bg-warn-soft text-warn-soft-fg',
    text: (s) => `Behind — ${s.backlog} problem${s.backlog === 1 ? '' : 's'} from earlier days`,
  },
  'not-started': { tone: 'bg-surface-2 text-muted', text: () => 'Not started' },
  done: { tone: 'bg-success text-success-fg', text: () => 'Done' },
  ended: { tone: 'bg-surface-2 text-muted', text: () => 'Ended' },
}

/**
 * One world: a study plan with its problems.
 *
 * Opens on Today, since that is what the page is for most days; the roadmap
 * and the full problem list sit one click away rather than on the same screen.
 */
export default function WorldPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const toast = useToast()
  const tasks = useTasks()
  const categories = useTaskCategories()
  const [addingTasks, setAddingTasks] = useState(false)

  /** For worlds made before days were mirrored into Tasks: one task per day that lacks one. */
  async function addDayTasks() {
    if (!world || addingTasks) return
    setAddingTasks(true)
    try {
      const category = worldCategory(world, tasks, categories)
      const counts = new Map(days.map((d) => [d.day.id, d.total]))
      const missing = world.days.filter((d) => !d.taskId)
      const ids = await createDayTasks(
        world,
        missing.map((day) => ({ day, problems: counts.get(day.id) ?? 0 })),
        category,
      )
      const byDay = new Map(missing.map((d, i) => [d.id, ids[i]]))
      const next = world.days.map((d) => (byDay.has(d.id) ? { ...d, taskId: byDay.get(d.id) } : d))
      const added = missing.length
      await repo.worlds.update(world.id, { days: next })
      toast.success(`Added ${added} day${added === 1 ? '' : 's'} to Tasks`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not add the tasks.')
    } finally {
      setAddingTasks(false)
    }
  }
  const settings = useSettings()
  const worlds = useWorlds()
  const world = worlds.find((w) => w.id === id && !w.deletedAt)
  const entries = useTrackerEntries(world?.trackerId ?? '__none__')
  const revisionItems = useRevisionItems()
  const { toggle, busy } = useSolvedToggle(world)

  const date = today(settings.dayStartHour)
  const [view, setView] = useState<View>('today')
  const [picked, setPicked] = useState<ISODate | null>(null)
  const [filter, setFilter] = useState<ProblemFilter>('all')
  const [query, setQuery] = useState('')
  const [deleting, setDeleting] = useState(false)
  // "Not found" only once the worlds have loaded; until then it is just slow.
  const loaded = useTablesLoaded('worlds', 'trackerEntries')
  /**
   * The day open in the editor, held as it was when opened (null progress
   * adds a new day), so saving or deleting does not reshape the closing modal.
   */
  const [editing, setEditing] = useState<{ progress: DayProgress | null } | null>(null)

  // The calendar links to a plan day with ?day=YYYY-MM-DD.
  useEffect(() => {
    const day = new URLSearchParams(window.location.search).get('day')
    if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) setPicked(day)
  }, [])


  const days = useMemo(() => (world ? dayProgress(world, entries, date) : []), [world, entries, date])
  const summary = useMemo(() => (world ? summarise(world, entries, date) : null), [world, entries, date])

  const revisionByEntry = useMemo(() => {
    const ids = new Set(entries.map((e) => e.id))
    const map = new Map<string, RevisionItem>()
    for (const r of revisionItems) {
      if (!r.deletedAt && r.trackerEntryId && ids.has(r.trackerEntryId)) map.set(r.trackerEntryId, r)
    }
    return map
  }, [entries, revisionItems])

  if (!world || !summary) {
    if (!loaded) return <WorldSkeleton />
    return (
      <Page title="World not found">
        {(
          <div className="card p-6 text-[13px] text-muted">
            This world may have been deleted.{' '}
            <Link href="/app/worlds" className="font-medium text-foreground underline">
              Back to worlds
            </Link>
          </div>
        )}
      </Page>
    )
  }

  const selected = picked ?? summary.current?.day.date ?? days[days.length - 1]?.day.date ?? date
  const lastDay = days[days.length - 1]?.day.date
  const revisionDue = [...revisionByEntry.values()].filter((r) => r.nextDueDate <= date).length

  function openDay(d: ISODate) {
    setPicked(d)
    setView('today')
  }

  return (
    <Page
      title={world.name}
      subtitle={subtitleFor(world, date)}
      actions={
        <div className="flex items-center gap-2">
          <Segmented
            value={view}
            onChange={(v) => setView(v as View)}
            options={[
              { label: 'Today', value: 'today' },
              { label: 'Roadmap', value: 'roadmap' },
              { label: 'Problems', value: 'problems' },
            ]}
          />
          <Dropdown
            trigger={['click']}
            menu={{
              items: [
                { key: 'add-day', icon: <CalendarPlus size={14} />, label: 'Add a day' },
                ...(world.days.some((d) => !d.taskId)
                  ? [{ key: 'tasks', icon: <ListChecks size={14} />, label: 'Add days to Tasks', disabled: addingTasks }]
                  : []),
                { key: 'tracker', icon: <ExternalLink size={14} />, label: 'Open problem list in Trackers' },
                ...(world.goalId ? [{ key: 'goal', icon: <Target size={14} />, label: 'Open goal' }] : []),
                { type: 'divider' as const },
                { key: 'delete', icon: <Trash2 size={14} />, label: 'Delete world', danger: true },
              ],
              onClick: ({ key }) => {
                if (key === 'add-day') setEditing({ progress: null })
                else if (key === 'tasks') void addDayTasks()
                // Leaving for another page opens a tab, so the world stays where it was.
                else if (key === 'tracker') window.open(`/app/trackers?t=${world.trackerId}`, '_blank', 'noopener')
                else if (key === 'goal') window.open('/app/goals', '_blank', 'noopener')
                else if (key === 'delete') setDeleting(true)
              },
            }}
          >
            <Button shape="circle" icon={<MoreHorizontal size={16} />} aria-label="More" />
          </Dropdown>
        </div>
      }
    >
      <SummaryStrip world={world} summary={summary} revisionDue={revisionDue} />

      {view === 'today' && (
        <WorldToday
          world={world}
          days={days}
          selected={selected}
          onSelect={setPicked}
          todayDate={date}
          revisionByEntry={revisionByEntry}
          revisionIntervals={settings.revisionIntervals}
          busy={busy}
          onToggle={toggle}
          onShowUnsolved={() => {
            setFilter('todo')
            setQuery('')
            setView('problems')
          }}
          onEditDay={(d) => setEditing({ progress: days.find((p) => p.day.date === d) ?? null })}
          onAddDay={() => setEditing({ progress: null })}
        />
      )}
      {view === 'roadmap' && (
        <WorldRoadmap world={world} days={days} todayDate={date} onOpenDay={openDay} />
      )}
      {view === 'problems' && (
        <WorldProblems
          world={world}
          days={days}
          filter={filter}
          onFilter={setFilter}
          query={query}
          onQuery={setQuery}
          busy={busy}
          onToggle={toggle}
          todayDate={date}
        />
      )}

      <WorldDayEditor
        world={world}
        progress={editing?.progress ?? null}
        defaultDate={lastDay ? addDaysISO(lastDay, 1) : date}
        open={editing !== null}
        onClose={() => setEditing(null)}
        onSaved={(d) => {
          if (d) openDay(d)
          else setPicked(null)
        }}
      />

      <DeleteWorldModal
        world={world}
        problemCount={summary.total}
        open={deleting}
        onClose={() => setDeleting(false)}
        onDeleted={() => {
          toast.success(`“${world.name}” deleted`)
          router.push('/app/worlds')
        }}
      />
    </Page>
  )
}

function subtitleFor(world: World, date: ISODate): string {
  const short = (d: ISODate) => format(fromISODate(d), 'd MMM')
  const range = `${short(world.start)} – ${short(world.end)}`
  const length = daysBetween(world.start, world.end) + 1
  if (date < world.start) {
    const n = daysBetween(date, world.start)
    return `${range} · Starts in ${n} day${n === 1 ? '' : 's'}`
  }
  if (date > world.end) return `${range} · Ended`
  return `${range} · Day ${daysBetween(world.start, date) + 1} of ${length}`
}

function SummaryStrip({
  world,
  summary,
  revisionDue,
}: {
  world: World
  summary: WorldSummary
  revisionDue: number
}) {
  const pace = PACE[summary.pace]
  return (
    <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-4">
      <Stat label="Solved">
        <div className="tnum text-[15px] font-semibold">
          {summary.solved} <span className="text-[12px] font-normal text-muted">/ {summary.total}</span>
        </div>
        <div className="mt-1.5">
          <ThinBar ratio={summary.total ? summary.solved / summary.total : 0} color={TONE_VAR[world.tone]} />
        </div>
      </Stat>
      <Stat label="Pace">
        <span className={`chip max-w-full whitespace-normal text-[11px] ${pace.tone}`}>{pace.text(summary)}</span>
      </Stat>
      <Stat label="Days done">
        <div className="tnum text-[15px] font-semibold">
          {summary.daysDone} <span className="text-[12px] font-normal text-muted">/ {summary.dayCount}</span>
        </div>
      </Stat>
      <Link href="/app/revision" target="_blank" rel="noopener" className="block">
        <Stat label="Revision due">
          <div className="tnum text-[15px] font-semibold">
            {revisionDue}{' '}
            <span className="text-[12px] font-normal text-muted">
              {revisionDue === 1 ? 'problem' : 'problems'}
            </span>
          </div>
        </Stat>
      </Link>
    </div>
  )
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="h-full rounded-[12px] border border-border bg-surface px-3 py-2.5">
      <div className="card-label mb-1">{label}</div>
      {children}
    </div>
  )
}

/**
 * Deleting asks what to do with the problems, since a tracker full of ticks
 * can be worth keeping even when the plan is not.
 */
function DeleteWorldModal({
  world,
  problemCount,
  open,
  onClose,
  onDeleted,
}: {
  world: World
  problemCount: number
  open: boolean
  onClose: () => void
  onDeleted: () => void
}) {
  const toast = useToast()
  const [busy, setBusy] = useState<'keep' | 'all' | null>(null)

  async function run(keepData: boolean) {
    setBusy(keepData ? 'keep' : 'all')
    try {
      await deleteWorld(world, keepData)
      onDeleted()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not delete the world.')
      setBusy(null)
    }
  }

  return (
    <Modal
      open={open}
      onCancel={onClose}
      destroyOnHidden
      title={`Delete “${world.name}”?`}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button shape="round" onClick={onClose} disabled={!!busy}>
            Cancel
          </Button>
          <Button shape="round" loading={busy === 'keep'} disabled={busy === 'all'} onClick={() => void run(true)}>
            Delete world only
          </Button>
          <Button
            shape="round"
            danger
            type="primary"
            loading={busy === 'all'}
            disabled={busy === 'keep'}
            onClick={() => void run(false)}
          >
            Delete world and its problems
          </Button>
        </div>
      }
    >
      <p className="text-[13px] text-muted">
        “Delete world only” removes the plan but keeps its {problemCount} problems in Trackers
        {world.goalId ? ' and its goal in Goals' : ''}. “Delete world and its problems” removes those too.
      </p>
    </Modal>
  )
}

/** The world page's shape while its rows load: header, four stats, the day and the side panel. */
function WorldSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy aria-label="Loading world">
      <div className="flex flex-col gap-2">
        <SkeletonLine width={180} height={24} />
        <SkeletonLine width={220} height={12} />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <CardSkeleton key={i} rows={1} />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <ListSkeleton rows={6} />
        <CardSkeleton rows={2} />
      </div>
    </div>
  )
}
