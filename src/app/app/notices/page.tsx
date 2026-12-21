'use client'

import { useMemo, useState } from 'react'
import { Button, DatePicker, Input, Segmented, Select, TimePicker } from 'antd'
import dayjs from 'dayjs'
import { Plus, Search } from 'lucide-react'
import { Page } from '@/components/AppShell'
import { NoticeCard } from '@/components/notices/NoticeCard'
import { CalendarFigure } from '@/components/figures/Figures'
import { NotifyPrompt } from '@/components/notices/NotifyPrompt'
import { useDeadlineNotifications } from '@/hooks/useDeadlineNotifications'
import { useNotices, useSettings, useTablesLoaded } from '@/hooks/useData'
import { ListSkeleton } from '@/components/Skeletons'
import { repo } from '@/lib/repo'
import { useToast } from '@/hooks/useToast'
import { CATEGORY_SOLID } from '@/lib/notices'
import {
  BUCKET_LABEL,
  BUCKET_TONE,
  countByCategory,
  filterNotices,
  groupNotices,
} from '@/domain/notices'
import { today } from '@/lib/date'
import {
  CATEGORIES,
  NOTICE_KINDS,
  NOTICE_KIND_LABELS,
  type Category,
  type ISODate,
  type NoticeKind,
} from '@/lib/types'

/**
 * The notice board.
 *
 * Every deadline belongs to BITS or SST, and the board is grouped by how much
 * trouble each one is rather than by date — the question is "what bites me
 * first", not "what is chronologically next".
 */
export default function NoticesPage() {
  const settings = useSettings()
  const notices = useNotices()
  const loaded = useTablesLoaded('notices')
  const date = today(settings.dayStartHour)

  const [category, setCategory] = useState<Category | 'all'>('all')
  const [kind, setKind] = useState<NoticeKind | undefined>()
  const [includeDone, setIncludeDone] = useState(false)
  const [search, setSearch] = useState('')

  const counts = useMemo(() => countByCategory(notices), [notices])
  const hasTimedDeadlines = notices.some((n) => !n.deletedAt && !n.done && n.dueTime)

  // Fires reminders a configurable lead time before each timed cut-off.
  useDeadlineNotifications(notices, settings)

  const groups = useMemo(
    () => groupNotices(filterNotices(notices, { category, kind, includeDone, search }), date),
    [notices, category, kind, includeDone, search, date],
  )

  const total = groups.reduce((n, g) => n + g.items.length, 0)
  // Summed over CATEGORIES rather than named individually — naming them meant
  // a new category was silently left out of the headline count.
  const outstanding = CATEGORIES.reduce((n, c) => n + counts[c], 0)

  return (
    <Page
      title="Notice board"
      subtitle={
        outstanding > 0
          ? `${outstanding} open deadline${outstanding === 1 ? '' : 's'} — ${CATEGORIES.filter(
              (c) => counts[c] > 0,
            )
              .map((c) => `${counts[c]} ${c}`)
              .join(', ')}`
          : 'Tests, assignments and forms for BITS, SST and anything else'
      }
    >
      <NotifyPrompt settings={settings} hasTimedDeadlines={hasTimedDeadlines} />

      <NoticeComposer date={date} />

      <div className="mb-4 mt-4 flex flex-wrap items-center gap-2">
        <Segmented
          value={category}
          onChange={(v) => setCategory(v as Category | 'all')}
          options={[
            { label: 'All', value: 'all' },
            ...CATEGORIES.map((c) => ({ label: `${c} (${counts[c]})`, value: c })),
          ]}
        />
        <Select
          allowClear
          placeholder="Kind"
          value={kind}
          onChange={setKind}
          style={{ width: 140 }}
          options={NOTICE_KINDS.map((k) => ({ value: k, label: NOTICE_KIND_LABELS[k] }))}
        />
        <Input
          allowClear
          prefix={<Search size={13} className="text-muted" />}
          placeholder="Search deadlines…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ width: 210 }}
        />
        <Button
          size="small"
          shape="round"
          type={includeDone ? 'primary' : 'default'}
          onClick={() => setIncludeDone((v) => !v)}
        >
          {includeDone ? 'Showing done' : 'Show done'}
        </Button>
        <span className="flex-1" />
        <span className="text-[12px] text-muted">
          {total} shown
        </span>
      </div>

      {!loaded ? (
        <div className="space-y-5">
          <ListSkeleton rows={3} />
          <ListSkeleton rows={2} />
        </div>
      ) : groups.length === 0 ? (
        <div className="card flex flex-col items-center gap-3 py-16 text-center" data-tone="pink">
          <CalendarFigure size={116} />
          <p className="text-[14px] font-medium">
            {notices.length === 0 ? 'No deadlines yet' : 'Nothing matches those filters'}
          </p>
          <p className="max-w-[48ch] text-[13px] text-muted">
            {notices.length === 0
              ? 'Add your tests, assignments and form cut-offs. Anything due soon also shows up on the dashboard.'
              : 'Try a different programme or kind, or show completed deadlines.'}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {groups.map((group) => (
            <section key={group.bucket}>
              <div className="mb-2 flex items-center gap-2">
                <span className={`chip ${BUCKET_TONE[group.bucket]}`}>
                  {BUCKET_LABEL[group.bucket]}
                </span>
                <span className="text-[11.5px] text-muted">
                  {group.items.length} {group.items.length === 1 ? 'item' : 'items'}
                </span>
              </div>
              <div className="space-y-2">
                {group.items.map((n) => (
                  <NoticeCard key={n.id} notice={n} today={date} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </Page>
  )
}

/** Add a deadline. Category is mandatory — every notice belongs to a programme. */
function NoticeComposer({ date }: { date: ISODate }) {
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<Category>('BITS')
  const [kind, setKind] = useState<NoticeKind>('assignment')
  const [due, setDue] = useState<ISODate>(date)
  const [dueTime, setDueTime] = useState<string | null>(null)
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const toast = useToast()

  const trimmed = title.trim()

  async function add() {
    if (!trimmed || saving) return
    setSaving(true)
    try {
      await repo.notices.create({
        title: trimmed,
        kind,
        category,
        dueDate: due,
        dueTime,
        notes: notes.trim() || undefined,
        done: false,
        completedAt: null,
      })
      setTitle('')
      setNotes('')
      setDueTime(null)
      toast.success(`${category} ${NOTICE_KIND_LABELS[kind].toLowerCase()} added`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="card p-3" data-tone="blue">
      <div className="flex flex-wrap gap-2">
        <Input
          placeholder="What's the deadline?"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onPressEnter={add}
          className="!min-w-[200px] !flex-1"
        />

        {/* Programme is a two-way switch rather than a dropdown — there are
            only ever two, and the colour doubles as the legend. */}
        <Segmented
          value={category}
          onChange={(v) => setCategory(v as Category)}
          options={CATEGORIES.map((c) => ({
            value: c,
            label: (
              <span className="flex items-center gap-1.5">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ background: CATEGORY_SOLID[c].bg }}
                />
                {c}
              </span>
            ),
          }))}
        />

        <Select
          value={kind}
          onChange={setKind}
          style={{ width: 140 }}
          options={NOTICE_KINDS.map((k) => ({ value: k, label: NOTICE_KIND_LABELS[k] }))}
        />
        <DatePicker
          value={dayjs(due)}
          onChange={(d) => d && setDue(d.format('YYYY-MM-DD'))}
          allowClear={false}
          style={{ width: 140 }}
        />
        <TimePicker
          value={dueTime ? dayjs(dueTime, 'HH:mm') : null}
          onChange={(t) => setDueTime(t ? t.format('HH:mm') : null)}
          format="HH:mm"
          placeholder="Time"
          style={{ width: 104 }}
        />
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

      <Input
        placeholder="Notes — room number, submission link, what to bring…"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        onPressEnter={add}
        variant="borderless"
        className="!mt-1.5 !px-1 !text-[12.5px]"
      />
    </div>
  )
}
