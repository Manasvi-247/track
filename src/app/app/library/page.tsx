'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  Button,
  Input,
  Modal,
  Popconfirm,
  Rate,
  Segmented,
  Select,
  Tooltip,
} from 'antd'
import {
  BookOpen,
  ExternalLink,
  Eye,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react'
import { Page } from '@/components/AppShell'
import { Markdown } from '@/components/library/Markdown'
import { useNotes, useResources, useSettings, useTablesLoaded } from '@/hooks/useData'
import { CardGridSkeleton } from '@/components/Skeletons'
import { repo } from '@/lib/repo'
import { useToast } from '@/hooks/useToast'
import { addRevisionItem } from '@/domain/revisionActions'
import {
  filterNotes,
  filterResources,
  KIND_TONE,
  linkHost,
  noteExcerpt,
  parseTags,
  RESOURCE_KIND_LABELS,
  RESOURCE_STATUS_LABELS,
  STATUS_TONE,
  tagCloud,
} from '@/domain/library'
import { today } from '@/lib/date'
import { formatDistanceToNow } from 'date-fns'
import {
  RESOURCE_KINDS,
  type Note,
  type Resource,
  type ResourceKind,
  type ResourceStatus,
} from '@/lib/types'

type Tab = 'resources' | 'notes'

const ago = (iso: string) => {
  try {
    return formatDistanceToNow(new Date(iso), { addSuffix: true })
  } catch {
    return ''
  }
}

/**
 * Library.
 *
 * Two halves that share one search box: things to read, and what you thought
 * about them. Searching covers note bodies as well as titles, since a
 * half-remembered phrase is usually all you have.
 */
export default function LibraryPage() {
  const settings = useSettings()
  const resources = useResources()
  const notes = useNotes()
  const loaded = useTablesLoaded('resources', 'notes')

  const [tab, setTab] = useState<Tab>('resources')
  const [search, setSearch] = useState('')
  const [tag, setTag] = useState<string | undefined>()
  const [kind, setKind] = useState<ResourceKind | undefined>()
  const [status, setStatus] = useState<ResourceStatus | undefined>()

  const [editingNote, setEditingNote] = useState<Note | null>(null)
  const [noteOpen, setNoteOpen] = useState(false)
  const [resourceOpen, setResourceOpen] = useState(false)
  const [editingResource, setEditingResource] = useState<Resource | null>(null)

  const filter = { search, tag, kind, status }
  const shownResources = useMemo(() => filterResources(resources, filter), [resources, search, tag, kind, status])
  const shownNotes = useMemo(() => filterNotes(notes, { search, tag }), [notes, search, tag])
  const tags = useMemo(() => tagCloud(resources, notes), [resources, notes])

  return (
    <Page
      title="Library"
      subtitle="What to read, and what you made of it"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={tab}
            onChange={(v) => setTab(v as Tab)}
            options={[
              { label: `Resources (${resources.length})`, value: 'resources' },
              { label: `Notes (${notes.length})`, value: 'notes' },
            ]}
          />
          <Button
            type="primary"
            shape="round"
            icon={<Plus size={14} />}
            onClick={() => {
              if (tab === 'resources') {
                setEditingResource(null)
                setResourceOpen(true)
              } else {
                setEditingNote(null)
                setNoteOpen(true)
              }
            }}
          >
            {tab === 'resources' ? 'Add resource' : 'New note'}
          </Button>
        </div>
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input
          allowClear
          prefix={<Search size={13} className="text-muted" />}
          placeholder={tab === 'notes' ? 'Search titles and note text…' : 'Search the library…'}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ width: 250 }}
        />
        {tab === 'resources' && (
          <>
            <Select
              allowClear
              placeholder="Kind"
              value={kind}
              onChange={setKind}
              style={{ width: 130 }}
              options={RESOURCE_KINDS.map((k) => ({ value: k, label: RESOURCE_KIND_LABELS[k] }))}
            />
            <Select
              allowClear
              placeholder="Status"
              value={status}
              onChange={setStatus}
              style={{ width: 140 }}
              options={(['to-consume', 'in-progress', 'done'] as ResourceStatus[]).map((s) => ({
                value: s,
                label: RESOURCE_STATUS_LABELS[s],
              }))}
            />
          </>
        )}
        <span className="flex-1" />
        <span className="text-[12px] text-muted">
          {tab === 'resources' ? shownResources.length : shownNotes.length} shown
        </span>
      </div>

      {tags.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-1.5">
          <span className="card-label mr-1">Tags</span>
          {tags.slice(0, 12).map(({ tag: t, count }) => (
            <button
              key={t}
              onClick={() => setTag(tag === t ? undefined : t)}
              className={`chip transition-colors ${
                tag === t
                  ? 'bg-primary text-primary-fg'
                  : 'bg-surface-2 text-muted hover:bg-primary-soft hover:text-primary-soft-fg'
              }`}
            >
              {t} <span className="opacity-60">{count}</span>
            </button>
          ))}
          {tag && (
            <button onClick={() => setTag(undefined)} className="text-[11px] text-muted underline">
              clear
            </button>
          )}
        </div>
      )}

      {!loaded ? (
        <CardGridSkeleton count={6} rows={2} className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" />
      ) : tab === 'resources' ? (
        shownResources.length === 0 ? (
          <EmptyState
            icon={<BookOpen size={26} />}
            title={resources.length === 0 ? 'Nothing in the library yet' : 'Nothing matches'}
            body={
              resources.length === 0
                ? 'Save the videos, articles and courses you mean to get through. Rate them once you have, so you know what was worth it.'
                : 'Try a different kind, status or tag.'
            }
            onAdd={() => {
              setEditingResource(null)
              setResourceOpen(true)
            }}
            addLabel="Add a resource"
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {shownResources.map((r) => (
              <ResourceCard
                key={r.id}
                resource={r}
                dayStartHour={settings.dayStartHour}
                intervals={settings.revisionIntervals}
                onEdit={() => {
                  setEditingResource(r)
                  setResourceOpen(true)
                }}
              />
            ))}
          </div>
        )
      ) : shownNotes.length === 0 ? (
        <EmptyState
          icon={<Pencil size={24} />}
          title={notes.length === 0 ? 'No notes yet' : 'Nothing matches'}
          body={
            notes.length === 0
              ? 'Write things down in your own words — that is the part that makes them stick. Markdown works, and the search covers the body text.'
              : 'Try a different search or tag.'
          }
          onAdd={() => {
            setEditingNote(null)
            setNoteOpen(true)
          }}
          addLabel="Write a note"
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shownNotes.map((n) => (
            <NoteCard
              key={n.id}
              note={n}
              dayStartHour={settings.dayStartHour}
              intervals={settings.revisionIntervals}
              onEdit={() => {
                setEditingNote(n)
                setNoteOpen(true)
              }}
            />
          ))}
        </div>
      )}

      <ResourceForm
        resource={editingResource}
        open={resourceOpen}
        onClose={() => setResourceOpen(false)}
      />
      <NoteEditor note={editingNote} open={noteOpen} onClose={() => setNoteOpen(false)} />
    </Page>
  )
}

function EmptyState({
  icon,
  title,
  body,
  onAdd,
  addLabel,
}: {
  icon: React.ReactNode
  title: string
  body: string
  onAdd: () => void
  addLabel: string
}) {
  return (
    <div className="card flex flex-col items-center gap-3 py-16 text-center" data-tone="lav">
      <span className="flex h-14 w-14 items-center justify-center rounded-[16px] bg-info-soft text-info-soft-fg">
        {icon}
      </span>
      <p className="text-[15px] font-medium">{title}</p>
      <p className="max-w-[52ch] text-[13px] text-muted">{body}</p>
      <Button type="primary" shape="round" icon={<Plus size={14} />} onClick={onAdd}>
        {addLabel}
      </Button>
    </div>
  )
}

function ResourceCard({
  resource,
  dayStartHour,
  intervals,
  onEdit,
}: {
  resource: Resource
  dayStartHour: number
  intervals: number[]
  onEdit: () => void
}) {
  const toast = useToast()
  const host = linkHost(resource.url)

  const cycleStatus = async () => {
    const next: ResourceStatus =
      resource.status === 'to-consume'
        ? 'in-progress'
        : resource.status === 'in-progress'
          ? 'done'
          : 'to-consume'
    await repo.resources.update(resource.id, { status: next })
  }

  return (
    <div className="card flex flex-col p-4" data-tone="blue">
      <div className="mb-2 flex items-start gap-2">
        <span className={`chip shrink-0 ${KIND_TONE[resource.kind]}`}>
          {RESOURCE_KIND_LABELS[resource.kind]}
        </span>
        <span className="flex-1" />
        <Tooltip title="Click to move it along">
          <button onClick={cycleStatus} className={`chip ${STATUS_TONE[resource.status]}`}>
            {RESOURCE_STATUS_LABELS[resource.status]}
          </button>
        </Tooltip>
      </div>

      <h3 className="text-[14.5px] font-semibold leading-snug">{resource.title}</h3>

      {host && (
        <a
          href={resource.url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1 inline-flex items-center gap-1 text-[11.5px] text-primary-soft-fg hover:underline"
        >
          {host} <ExternalLink size={11} />
        </a>
      )}

      {resource.notes && (
        <p className="mt-2 line-clamp-3 text-[12px] text-muted">{resource.notes}</p>
      )}

      {resource.tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {resource.tags.map((t) => (
            <span key={t} className="chip bg-surface-2 text-muted">
              {t}
            </span>
          ))}
        </div>
      )}

      <div className="flex-1" />

      <div className="mt-3 flex items-center gap-1 border-t border-border pt-2.5">
        <Rate
          value={resource.rating ?? 0}
          count={5}
          style={{ fontSize: 13 }}
          onChange={(v) => repo.resources.update(resource.id, { rating: v })}
        />
        <span className="flex-1" />
        <Tooltip title="Send to revision">
          <Button
            size="small"
            type="text"
            icon={<RotateCcw size={13} />}
            onClick={async () => {
              await addRevisionItem(resource.title, intervals, today(dayStartHour), {
                sourceUrl: resource.url,
                resourceId: resource.id,
              })
              toast.success('Queued for revision')
            }}
          />
        </Tooltip>
        <Tooltip title="Edit">
          <Button size="small" type="text" icon={<Pencil size={13} />} onClick={onEdit} />
        </Tooltip>
        <Popconfirm
          title="Remove this resource?"
          okText="Remove"
          okButtonProps={{ danger: true }}
          onConfirm={async () => {
            await repo.resources.remove(resource.id)
            toast.success('Removed from the library')
          }}
        >
          <Button size="small" type="text" danger icon={<Trash2 size={13} />} />
        </Popconfirm>
      </div>
    </div>
  )
}

function NoteCard({
  note,
  dayStartHour,
  intervals,
  onEdit,
}: {
  note: Note
  dayStartHour: number
  intervals: number[]
  onEdit: () => void
}) {
  const toast = useToast()
  const [preview, setPreview] = useState(false)

  return (
    <div className="card flex flex-col p-4" data-tone={note.pinned ? 'yellow' : 'pink'}>
      <div className="mb-1.5 flex items-start gap-2">
        <h3 className="min-w-0 flex-1 text-[14.5px] font-semibold leading-snug">{note.title}</h3>
        <Tooltip title={note.pinned ? 'Unpin' : 'Pin to the top'}>
          <Button
            size="small"
            type="text"
            icon={note.pinned ? <Pin size={13} /> : <PinOff size={13} />}
            onClick={() => repo.notes.update(note.id, { pinned: !note.pinned })}
          />
        </Tooltip>
      </div>

      {preview ? (
        <div className="rounded-[10px] bg-surface-2/60 p-2.5">
          <Markdown source={note.body} />
        </div>
      ) : (
        <p className="line-clamp-3 text-[12.5px] text-muted">{noteExcerpt(note.body, 220)}</p>
      )}

      {note.tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {note.tags.map((t) => (
            <span key={t} className="chip bg-surface-2 text-muted">
              {t}
            </span>
          ))}
        </div>
      )}

      <div className="flex-1" />

      <div className="mt-3 flex items-center gap-1 border-t border-border pt-2.5">
        <span className="text-[10.5px] text-muted">edited {ago(note.updatedAt)}</span>
        <span className="flex-1" />
        <Tooltip title={preview ? 'Collapse' : 'Render markdown'}>
          <Button
            size="small"
            type="text"
            icon={<Eye size={13} />}
            onClick={() => setPreview((v) => !v)}
          />
        </Tooltip>
        <Tooltip title="Send to revision">
          <Button
            size="small"
            type="text"
            icon={<RotateCcw size={13} />}
            onClick={async () => {
              await addRevisionItem(note.title, intervals, today(dayStartHour), { noteId: note.id })
              toast.success('Queued for revision')
            }}
          />
        </Tooltip>
        <Tooltip title="Edit">
          <Button size="small" type="text" icon={<Pencil size={13} />} onClick={onEdit} />
        </Tooltip>
        <Popconfirm
          title="Delete this note?"
          okText="Delete"
          okButtonProps={{ danger: true }}
          onConfirm={async () => {
            await repo.notes.remove(note.id)
            toast.success('Note deleted')
          }}
        >
          <Button size="small" type="text" danger icon={<Trash2 size={13} />} />
        </Popconfirm>
      </div>
    </div>
  )
}

function ResourceForm({
  resource,
  open,
  onClose,
}: {
  resource: Resource | null
  open: boolean
  onClose: () => void
}) {
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [kind, setKind] = useState<ResourceKind>('article')
  const [tags, setTags] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setTitle(resource?.title ?? '')
    setUrl(resource?.url ?? '')
    setKind(resource?.kind ?? 'article')
    setTags(resource?.tags.join(', ') ?? '')
    setNotes(resource?.notes ?? '')
  }, [open, resource])

  async function save() {
    const trimmed = title.trim()
    if (!trimmed || saving) return
    setSaving(true)
    try {
      const payload = {
        title: trimmed,
        url: url.trim() || undefined,
        kind,
        tags: parseTags(tags),
        notes: notes.trim() || undefined,
      }
      if (resource) {
        await repo.resources.update(resource.id, payload)
        toast.success('Resource updated')
      } else {
        await repo.resources.create({ ...payload, status: 'to-consume', rating: null })
        toast.success(`“${trimmed}” saved`)
      }
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title={resource ? 'Edit resource' : 'Add resource'}
      open={open}
      onCancel={onClose}
      destroyOnHidden
      onOk={save}
      okText={resource ? 'Save' : 'Add'}
      confirmLoading={saving}
      okButtonProps={{ disabled: !title.trim() }}
      width={520}
    >
      <div className="space-y-3">
        <div>
          <label className="field-label">Title</label>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} onPressEnter={save} />
        </div>
        <div>
          <label className="field-label">Link</label>
          <Input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://…"
            onPressEnter={save}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="field-label">Kind</label>
            <Select
              value={kind}
              onChange={setKind}
              className="!w-full"
              options={RESOURCE_KINDS.map((k) => ({ value: k, label: RESOURCE_KIND_LABELS[k] }))}
            />
          </div>
          <div>
            <label className="field-label">Tags</label>
            <Input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="dsa, graphs"
            />
          </div>
        </div>
        <div>
          <label className="field-label">Why it matters</label>
          <Input.TextArea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            autoSize={{ minRows: 2 }}
            placeholder="What you want out of it"
          />
        </div>
      </div>
    </Modal>
  )
}

function NoteEditor({
  note,
  open,
  onClose,
}: {
  note: Note | null
  open: boolean
  onClose: () => void
}) {
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [tags, setTags] = useState('')
  const [showPreview, setShowPreview] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setTitle(note?.title ?? '')
    setBody(note?.body ?? '')
    setTags(note?.tags.join(', ') ?? '')
    setShowPreview(false)
  }, [open, note])

  async function save() {
    const trimmed = title.trim()
    if (!trimmed || saving) return
    setSaving(true)
    try {
      const payload = { title: trimmed, body, tags: parseTags(tags) }
      if (note) {
        await repo.notes.update(note.id, payload)
        toast.success('Note saved')
      } else {
        await repo.notes.create({ ...payload, pinned: false })
        toast.success(`“${trimmed}” written`)
      }
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title={note ? 'Edit note' : 'New note'}
      open={open}
      onCancel={onClose}
      destroyOnHidden
      onOk={save}
      okText="Save"
      confirmLoading={saving}
      okButtonProps={{ disabled: !title.trim() }}
      width={680}
    >
      <div className="space-y-3">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Note title"
          className="!text-[15px] !font-semibold"
        />

        <div className="flex items-center gap-2">
          <Input
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="Tags — graphs, os"
            className="!flex-1"
          />
          <Segmented
            value={showPreview ? 'preview' : 'write'}
            onChange={(v) => setShowPreview(v === 'preview')}
            options={[
              { label: 'Write', value: 'write' },
              { label: 'Preview', value: 'preview' },
            ]}
          />
        </div>

        {showPreview ? (
          <div className="min-h-[220px] rounded-[10px] border border-border bg-surface-2/50 p-3">
            <Markdown source={body} />
          </div>
        ) : (
          <Input.TextArea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            autoSize={{ minRows: 10, maxRows: 20 }}
            placeholder={'# Heading\n\nMarkdown works — **bold**, `code`, - lists, > quotes and [links](https://example.com).'}
            className="!font-mono !text-[12.5px]"
          />
        )}
      </div>
    </Modal>
  )
}
