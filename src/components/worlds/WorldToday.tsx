'use client'

import { Button, Tooltip } from 'antd'
import { ChevronLeft, ChevronRight, Lightbulb, Pencil, Play } from 'lucide-react'
import { addRevisionItem } from '@/domain/revisionActions'
import { solvedOf, type DayProgress } from '@/domain/worlds'
import { prettyDate } from '@/lib/date'
import { useTimer } from '@/store/timer'
import { useToast } from '@/hooks/useToast'
import type { ISODate, RevisionItem, TrackerEntry, World } from '@/lib/types'
import { LoadPill, ProblemRow, problemName, ThinBar } from './WorldShared'

/** How many left-over problems the catch-up card lists before summarising. */
const CATCH_UP_LIMIT = 8

/**
 * The world's front page: one plan day, what to learn, what to solve.
 *
 * Everything else on the page is a step away; this view answers only "what
 * do I do now", plus what is still owed from earlier days.
 */
export function WorldToday({
  world,
  days,
  selected,
  onSelect,
  todayDate,
  revisionByEntry,
  revisionIntervals,
  busy,
  onToggle,
  onShowUnsolved,
  onEditDay,
  onAddDay,
}: {
  world: World
  days: DayProgress[]
  selected: ISODate
  onSelect: (d: ISODate) => void
  todayDate: ISODate
  revisionByEntry: Map<string, RevisionItem>
  revisionIntervals: number[]
  busy: ReadonlySet<string>
  onToggle: (e: TrackerEntry) => void
  onShowUnsolved: () => void
  /** Opens the day editor for a plan day. */
  onEditDay?: (d: ISODate) => void
  onAddDay?: () => void
}) {
  const index = days.findIndex((d) => d.day.date === selected)
  const current = index >= 0 ? days[index] : null
  const homeDate = (days.find((d) => d.day.date >= todayDate) ?? days[days.length - 1])?.day.date

  const leftOver = days
    .filter((d) => d.day.date < todayDate)
    .map((d) => ({ day: d, open: d.problems.filter((e) => !solvedOf(world, e)) }))
    .filter((g) => g.open.length > 0)

  if (days.length === 0) {
    return (
      <div className="card p-6 text-center text-[13px] text-muted" data-tone="lav">
        <p>This plan has no days yet.</p>
        {onAddDay && (
          <Button shape="round" type="primary" className="mt-3" onClick={onAddDay}>
            Add a day
          </Button>
        )}
      </div>
    )
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex items-center gap-2">
          <Button
            shape="circle"
            size="small"
            icon={<ChevronLeft size={15} />}
            disabled={index <= 0}
            onClick={() => onSelect(days[index - 1].day.date)}
            aria-label="Previous plan day"
          />
          <div className="min-w-0 text-center">
            <div className="text-[14px] font-semibold">{prettyDate(selected)}</div>
            <div className="text-[11.5px] text-muted">
              Day {index + 1} of {days.length}
            </div>
          </div>
          <Button
            shape="circle"
            size="small"
            icon={<ChevronRight size={15} />}
            disabled={index < 0 || index >= days.length - 1}
            onClick={() => onSelect(days[index + 1].day.date)}
            aria-label="Next plan day"
          />
          <span className="flex-1" />
          {homeDate && selected !== homeDate && (
            <Button size="small" shape="round" onClick={() => onSelect(homeDate)}>
              {homeDate === todayDate ? 'Today' : 'Next plan day'}
            </Button>
          )}
        </div>

        {current && (
          <DayCard
            world={world}
            progress={current}
            todayDate={todayDate}
            revisionByEntry={revisionByEntry}
            revisionIntervals={revisionIntervals}
            busy={busy}
            onToggle={onToggle}
            onEdit={onEditDay ? () => onEditDay(current.day.date) : undefined}
          />
        )}
      </div>

      <CatchUp
        world={world}
        groups={leftOver}
        busy={busy}
        onToggle={onToggle}
        onSelect={onSelect}
        onShowUnsolved={onShowUnsolved}
      />
    </div>
  )
}

function DayCard({
  world,
  progress,
  todayDate,
  revisionByEntry,
  revisionIntervals,
  busy,
  onToggle,
  onEdit,
}: {
  world: World
  progress: DayProgress
  todayDate: ISODate
  revisionByEntry: Map<string, RevisionItem>
  revisionIntervals: number[]
  busy: ReadonlySet<string>
  onToggle: (e: TrackerEntry) => void
  onEdit?: () => void
}) {
  const { day, problems, solved, total } = progress
  const toast = useToast()
  const session = useTimer((s) => s.session)
  const start = useTimer((s) => s.start)

  async function revise(entry: TrackerEntry) {
    const item = await addRevisionItem(problemName(world, entry), revisionIntervals, todayDate, {
      trackerEntryId: entry.id,
    })
    if (item) toast.success('Added to revision')
  }

  return (
    <div className="card flex flex-col gap-4 p-4 md:p-5">
      {/* Actions share the pill's row so the topic gets the card's full width. */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <LoadPill load={day.load} />
          <span className="flex-1" />
          {onEdit && (
            <Tooltip title="Edit this day">
              <Button size="small" shape="round" type="text" icon={<Pencil size={13} />} onClick={onEdit}>
                Edit
              </Button>
            </Tooltip>
          )}
          <Tooltip title={session ? 'A focus session is already running' : undefined}>
            <Button
              size="small"
              shape="round"
              icon={<Play size={13} />}
              disabled={!!session}
              onClick={() =>
                void start({
                  label: `${world.name}: ${day.topic}`,
                  trackerId: world.trackerId,
                  goalId: world.goalId ?? null,
                })
              }
            >
              Start focus
            </Button>
          </Tooltip>
        </div>
        <h2 className="text-[20px] font-semibold leading-snug">{day.topic}</h2>
      </div>

      {(day.learn || day.classTopics) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {day.learn && (
            <div>
              <span className="field-label">Learn first</span>
              <p className="whitespace-pre-line text-[13px] leading-relaxed">{day.learn}</p>
            </div>
          )}
          {day.classTopics && (
            <div>
              <span className="field-label">Scaler Topics</span>
              <p className="whitespace-pre-line text-[13px] leading-relaxed">{day.classTopics}</p>
            </div>
          )}
        </div>
      )}

      {day.practiceNote && (
        <div className="flex gap-2.5 rounded-[10px] bg-primary-soft px-3 py-2.5 text-[13px] text-primary-soft-fg">
          <Lightbulb size={15} className="mt-0.5 shrink-0" />
          <p className="whitespace-pre-line leading-relaxed">{day.practiceNote}</p>
        </div>
      )}

      {total > 0 && (
        <div>
          <div className="mb-1.5 flex items-center gap-3">
            <span className="field-label mb-0">Problems</span>
            <span className="flex-1" />
            <span className="tnum text-[12px] text-muted">
              {solved} of {total} done
            </span>
          </div>
          <div className="mb-2">
            <ThinBar ratio={solved / total} color="var(--success)" />
          </div>
          <div className="-mx-2 flex flex-col">
            {problems.map((e) => {
              const inRevision = revisionByEntry.has(e.id)
              return (
                <ProblemRow
                  key={e.id}
                  world={world}
                  entry={e}
                  busy={busy.has(e.id)}
                  onToggle={onToggle}
                  trailing={
                    inRevision ? (
                      <span className="shrink-0 text-[11.5px] text-muted">In revision</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void revise(e)}
                        className="shrink-0 text-[11.5px] font-medium text-muted transition-opacity hover:text-foreground [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:focus-visible:opacity-100 [@media(hover:hover)]:group-hover:opacity-100"
                      >
                        Revise later
                      </button>
                    )
                  }
                />
              )
            })}
          </div>
        </div>
      )}

      {total === 0 && !day.practiceNote && (
        <p className="text-[13px] text-muted">No problems planned for this day.</p>
      )}

      {day.notes && (
        <p className="whitespace-pre-line border-t border-border pt-3 text-[12px] text-muted">
          {day.notes}
        </p>
      )}
    </div>
  )
}

function CatchUp({
  world,
  groups,
  busy,
  onToggle,
  onSelect,
  onShowUnsolved,
}: {
  world: World
  groups: { day: DayProgress; open: TrackerEntry[] }[]
  busy: ReadonlySet<string>
  onToggle: (e: TrackerEntry) => void
  onSelect: (d: ISODate) => void
  onShowUnsolved: () => void
}) {
  const totalOpen = groups.reduce((n, g) => n + g.open.length, 0)

  // Oldest first, cut once the limit is reached, so the card stays short.
  let budget = CATCH_UP_LIMIT
  const shown = groups
    .map((g) => {
      const take = g.open.slice(0, Math.max(0, budget))
      budget -= take.length
      return { ...g, open: take }
    })
    .filter((g) => g.open.length > 0)
  const hidden = totalOpen - shown.reduce((n, g) => n + g.open.length, 0)

  return (
    <div className="card flex h-fit flex-col gap-3 p-4" data-tone={totalOpen > 0 ? 'yellow' : 'green'}>
      <div className="flex items-baseline gap-2">
        <span className="card-label">Catch up</span>
        <span className="flex-1" />
        {totalOpen > 0 && <span className="tnum text-[12px] text-muted">{totalOpen} left</span>}
      </div>

      {totalOpen === 0 ? (
        <p className="text-[13px] text-muted">Nothing left over from earlier days.</p>
      ) : (
        <>
          {shown.map(({ day, open }) => (
            <div key={day.day.id}>
              <button
                type="button"
                onClick={() => onSelect(day.day.date)}
                className="mb-0.5 block w-full truncate text-left text-[11.5px] font-medium text-muted hover:text-foreground"
              >
                {prettyDate(day.day.date)} · {day.day.topic}
              </button>
              <div className="-mx-2 flex flex-col">
                {open.map((e) => (
                  <ProblemRow
                    key={e.id}
                    world={world}
                    entry={e}
                    busy={busy.has(e.id)}
                    onToggle={onToggle}
                  />
                ))}
              </div>
            </div>
          ))}
          {hidden > 0 && (
            <Button type="link" size="small" className="self-start px-0" onClick={onShowUnsolved}>
              and {hidden} more
            </Button>
          )}
        </>
      )}
    </div>
  )
}
