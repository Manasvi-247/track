'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button, Progress } from 'antd'
import { Globe, Plus } from 'lucide-react'
import { Page } from '@/components/AppShell'
import { NewWorldModal } from '@/components/worlds/NewWorldModal'
import { CARD_TONE, dayLabel, paceLine } from '@/components/dashboard/WorldCard'
import { useSettings, useTablesLoaded, useTrackerEntries, useWorlds } from '@/hooks/useData'
import { CardGridSkeleton } from '@/components/Skeletons'
import { TONE_VAR } from '@/domain/categories'
import { summarise } from '@/domain/worlds'
import { prettyDate, today } from '@/lib/date'
import type { ISODate, TrackerEntry, World } from '@/lib/types'

/**
 * Worlds.
 *
 * Each card answers "where am I in this plan" without opening it: which day it
 * is, today's topic, how much is solved, and whether earlier days left work
 * behind. Everything else lives on the world's own page.
 */
export default function WorldsPage() {
  const router = useRouter()
  const settings = useSettings()
  const worlds = useWorlds()
  const entries = useTrackerEntries()
  const loaded = useTablesLoaded('worlds', 'trackerEntries')
  const [creating, setCreating] = useState(false)

  const date = today(settings.dayStartHour)
  // Running and upcoming first, then finished ones, each by start date.
  const shown = useMemo(
    () =>
      worlds
        .filter((w) => !w.archived)
        .sort((a, b) => Number(a.end < date) - Number(b.end < date) || a.start.localeCompare(b.start)),
    [worlds, date],
  )

  return (
    <Page
      title="Worlds"
      subtitle="Each world keeps one study plan in one place"
      actions={
        shown.length > 0 && (
          <Button type="primary" shape="round" icon={<Plus size={14} />} onClick={() => setCreating(true)}>
            New world
          </Button>
        )
      }
    >
      {!loaded ? (
        <CardGridSkeleton count={3} rows={3} />
      ) : shown.length === 0 ? (
        <div className="card flex flex-col items-center gap-3 py-16 text-center" data-tone="lav">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary-soft text-primary-soft-fg">
            <Globe size={26} />
          </span>
          <p className="text-[15px] font-medium">No worlds yet</p>
          <p className="max-w-[52ch] text-[13px] text-muted">
            Turn a day-by-day study plan into one place: today&apos;s topic and problems, a
            roadmap, and your progress. Import your plan as a CSV and the problems land in a
            tracker you can tick off.
          </p>
          <Button type="primary" shape="round" icon={<Plus size={14} />} onClick={() => setCreating(true)}>
            Create your first world
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((w) => (
            <WorldTile key={w.id} world={w} entries={entries} date={date} />
          ))}
        </div>
      )}

      <NewWorldModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(world) => {
          setCreating(false)
          router.push(`/app/worlds/${world.id}`)
        }}
      />
    </Page>
  )
}

function WorldTile({ world, entries, date }: { world: World; entries: TrackerEntry[]; date: ISODate }) {
  const s = useMemo(() => summarise(world, entries, date), [world, entries, date])
  const colour = TONE_VAR[world.tone]
  const pace = paceLine(s)
  const topic = s.current
    ? `${s.current.day.date === date ? 'Today' : 'Next'}: ${s.current.day.topic || 'Untitled day'}`
    : 'No more days planned'

  return (
    <Link
      href={`/app/worlds/${world.id}`}
      className="card block p-4 transition-shadow hover:shadow-md"
      data-tone={CARD_TONE[world.tone]}
    >
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colour }} />
        <b className="truncate text-[15px] font-semibold">{world.name}</b>
        <span className="flex-1" />
        <span className="shrink-0 text-[11.5px] text-muted">{dayLabel(world, date)}</span>
      </div>
      <p className="mt-0.5 text-[11.5px] text-muted">
        {prettyDate(world.start)} – {prettyDate(world.end)}
      </p>

      <p className="mt-3 truncate text-[13px] font-medium">{topic}</p>

      <div className="mt-3">
        <div className="flex items-baseline text-[12px]">
          <span className="text-muted">Problems solved</span>
          <span className="flex-1" />
          <span className="tnum">
            {s.solved} / {s.total}
          </span>
        </div>
        <Progress
          percent={s.total ? Math.round((s.solved / s.total) * 100) : 0}
          showInfo={false}
          size="small"
          strokeColor={colour}
        />
      </div>

      <span className={`chip mt-2 ${pace.className}`}>{pace.text}</span>
    </Link>
  )
}
