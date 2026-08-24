'use client'

import { useEffect, useRef, useState } from 'react'
import { Button, DatePicker, Drawer, Input, Popconfirm, Select, Tooltip } from 'antd'
import dayjs from 'dayjs'
import {
  Download,
  MessageSquare,
  Paperclip,
  Trash2,
  Upload,
} from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { PriorityIcon, PRIORITY_LABEL } from '@/components/PriorityIcon'
import { Avatar } from '@/components/Avatar'
import { useTaskActivity, useTaskAttachments, useTaskComments } from '@/hooks/useData'
import { prettyDate } from '@/lib/date'
import { repo } from '@/lib/repo'
import { useToast } from '@/hooks/useToast'
import { downloadAttachment, formatBytes } from '@/lib/attachments'
import {
  ACTIVITY_VERB,
  addComment,
  attachFile,
  logActivity,
  removeAttachment,
} from '@/domain/taskDetail'
import { sortCategories, TONE_CHIP } from '@/domain/categories'
import {
  PRIORITIES,
  TASK_STATUSES,
  type Priority,
  type Task,
  type TaskCategory,
  type TaskStatus,
} from '@/lib/types'

const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: 'Todo',
  'in-progress': 'In progress',
  done: 'Done',
  skipped: 'Skipped',
}

const ago = (iso: string) => {
  try {
    return formatDistanceToNow(new Date(iso), { addSuffix: true })
  } catch {
    return ''
  }
}

/**
 * Task detail, in the manner of an issue tracker.
 *
 * Properties live in a sidebar and edit in place — every change writes
 * immediately and records a line of history, so the activity feed below the
 * discussion is a true account of what happened rather than a summary.
 */
export function TaskDetail({
  task,
  categories,
  open,
  onClose,
}: {
  task: Task | null
  categories: TaskCategory[]
  open: boolean
  onClose: () => void
}) {
  const comments = useTaskComments(task?.id)
  const files = useTaskAttachments(task?.id)
  const activity = useTaskActivity(task?.id)
  const toast = useToast()

  const [draft, setDraft] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setTitle(task?.title ?? '')
    setDescription(task?.description ?? '')
    setDraft('')
  }, [task?.id, task?.title, task?.description])

  if (!task) return null
  const ordered = sortCategories(categories.filter((c) => !c.archived))

  /**
   * Writes one field, logs it, and says so.
   *
   * The confirmation is not decoration. These edits can move a task out of the
   * list you are looking at — rescheduling to tomorrow empties it from the
   * "Today" view — and with no acknowledgement the row simply vanishes, which
   * reads as the task having been deleted rather than moved.
   */
  async function patch<K extends keyof Task>(
    key: K,
    value: Task[K],
    kind: Parameters<typeof logActivity>[1],
    labels?: { from?: string; to?: string },
    message?: string,
  ) {
    if (!task) return
    await repo.tasks.update(task.id, { [key]: value } as Partial<Task>)
    await logActivity(task.id, kind, labels)
    if (message) toast.success(message)
  }

  async function saveTitle() {
    const next = title.trim()
    if (!next || next === task!.title) return
    await patch('title', next, 'renamed', { from: task!.title, to: next })
    toast.success('Title updated')
  }

  async function saveDescription() {
    if (description === (task!.description ?? '')) return
    await repo.tasks.update(task!.id, { description })
    toast.success('Description saved')
  }

  async function onFiles(list: FileList | null) {
    if (!list?.length) return
    for (const file of Array.from(list)) {
      await attachFile(task!.id, file)
    }
    toast.success(`Attached ${list.length} file${list.length === 1 ? '' : 's'}`)
    if (fileInput.current) fileInput.current.value = ''
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      // Never wider than the window, so the panel stays usable on a phone.
      size="min(760px, 100vw)"
      title={
        <div className="flex items-center gap-2.5">
          <span className="tnum rounded-md bg-surface-2 px-2 py-0.5 text-[11.5px] font-semibold text-muted">
            {task.ref}
          </span>
          <PriorityIcon priority={task.priority} />
          <span className="text-[13px] font-normal text-muted">
            opened {ago(task.createdAt)}
          </span>
        </div>
      }
    >
      <div className="grid gap-6 md:grid-cols-[1fr_210px]">
        <div className="min-w-0">
          <Input.TextArea
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={saveTitle}
            autoSize
            variant="borderless"
            className="!px-0 !text-[20px] !font-semibold !leading-snug"
          />

          <div className="mt-4">
            <p className="card-label mb-1.5">Description</p>
            <Input.TextArea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onBlur={saveDescription}
              autoSize={{ minRows: 3 }}
              placeholder="Add more detail… markdown welcome."
            />
          </div>

          <section className="mt-6">
            <p className="card-label mb-2 flex items-center gap-1.5">
              <Paperclip size={12} /> Attachments {files.length > 0 && `· ${files.length}`}
            </p>

            <input
              ref={fileInput}
              type="file"
              multiple
              hidden
              onChange={(e) => onFiles(e.target.files)}
            />

            <div className="space-y-1.5">
              {files.map((f) => (
                <div
                  key={f.id}
                  className="flex items-center gap-2.5 rounded-[10px] border border-border px-3 py-2"
                >
                  <Paperclip size={13} className="shrink-0 text-muted" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px]">{f.name}</span>
                    <span className="block text-[10.5px] text-muted">
                      {formatBytes(f.size)} · {ago(f.createdAt)}
                    </span>
                  </span>
                  <Tooltip title="Download">
                    <Button
                      size="small"
                      type="text"
                      icon={<Download size={13} />}
                      onClick={async () => {
                        const ok = await downloadAttachment(f.storageKey, f.name)
                        if (!ok) toast.error('Those bytes are missing from local storage')
                      }}
                    />
                  </Tooltip>
                  <Popconfirm
                    title="Remove this file?"
                    okText="Remove"
                    okButtonProps={{ danger: true }}
                    onConfirm={async () => {
                      await removeAttachment(f)
                      toast.success('Attachment removed')
                    }}
                  >
                    <Button size="small" type="text" danger icon={<Trash2 size={13} />} />
                  </Popconfirm>
                </div>
              ))}
            </div>

            <Button
              size="small"
              shape="round"
              className="mt-2"
              icon={<Upload size={13} />}
              onClick={() => fileInput.current?.click()}
            >
              Attach a file
            </Button>
          </section>

          <section className="mt-7">
            <p className="card-label mb-2 flex items-center gap-1.5">
              <MessageSquare size={12} /> Comments {comments.length > 0 && `· ${comments.length}`}
            </p>

            <div className="space-y-3">
              {comments.map((c) => (
                <div key={c.id} className="flex gap-2.5">
                  <Avatar name="You" size={26} />
                  <div className="min-w-0 flex-1 rounded-[10px] border border-border px-3 py-2">
                    <div className="mb-1 flex items-center gap-2 text-[11px] text-muted">
                      <b className="font-semibold text-foreground">You</b>
                      {ago(c.createdAt)}
                      {c.editedAt && <span>· edited</span>}
                      <span className="flex-1" />
                      <Button
                        size="small"
                        type="text"
                        danger
                        icon={<Trash2 size={12} />}
                        onClick={() => repo.taskComments.remove(c.id)}
                      />
                    </div>
                    <p className="whitespace-pre-wrap text-[12.5px]">{c.body}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-3 flex gap-2.5">
              <Avatar name="You" size={26} />
              <div className="flex-1">
                <Input.TextArea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Leave a note for future you…"
                  autoSize={{ minRows: 2 }}
                />
                <Button
                  type="primary"
                  size="small"
                  shape="round"
                  className="mt-2"
                  disabled={!draft.trim()}
                  onClick={async () => {
                    await addComment(task.id, draft)
                    setDraft('')
                  }}
                >
                  Comment
                </Button>
              </div>
            </div>
          </section>

          <section className="mt-7">
            <p className="card-label mb-2">Activity</p>
            <ol className="space-y-2 border-l border-border pl-4">
              {activity.map((a) => (
                <li key={a.id} className="relative text-[12px] text-muted">
                  <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-border" />
                  <b className="font-medium text-foreground">You</b> {ACTIVITY_VERB[a.kind]}
                  {a.from && a.to && (
                    <>
                      {' '}
                      from <b className="font-medium text-foreground">{a.from}</b> to{' '}
                      <b className="font-medium text-foreground">{a.to}</b>
                    </>
                  )}
                  {!a.from && a.to && a.kind !== 'created' && (
                    <>
                      {' '}
                      <b className="font-medium text-foreground">{a.to}</b>
                    </>
                  )}
                  <span className="ml-1.5 opacity-70">{ago(a.at)}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        {/* properties rail */}
        <aside className="space-y-3.5 md:border-l md:border-border md:pl-5">
          <Field label="Status">
            <Select
              size="small"
              value={task.status}
              onChange={(v) =>
                patch(
                  'status',
                  v,
                  'status',
                  { from: STATUS_LABEL[task.status], to: STATUS_LABEL[v] },
                  `Status → ${STATUS_LABEL[v]}`,
                )
              }
              className="!w-full"
              options={TASK_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))}
            />
          </Field>

          <Field label="Priority">
            <Select
              size="small"
              value={task.priority}
              onChange={(v: Priority) =>
                patch(
                  'priority',
                  v,
                  'priority',
                  { from: PRIORITY_LABEL[task.priority], to: PRIORITY_LABEL[v] },
                  `Priority → ${PRIORITY_LABEL[v]}`,
                )
              }
              className="!w-full"
              options={PRIORITIES.map((p) => ({
                value: p,
                label: (
                  <span className="flex items-center gap-2">
                    <PriorityIcon priority={p} size={13} />
                    {PRIORITY_LABEL[p]}
                  </span>
                ),
              }))}
            />
          </Field>

          <Field label="Category">
            <Select
              size="small"
              value={task.categoryId}
              onChange={(v) => {
                const from = ordered.find((c) => c.id === task.categoryId)?.name
                const to = ordered.find((c) => c.id === v)?.name
                patch('categoryId', v, 'category', { from, to }, to ? `Moved to ${to}` : undefined)
              }}
              className="!w-full"
              options={ordered.map((c) => ({
                value: c.id,
                label: <span className={`chip ${TONE_CHIP[c.tone]}`}>{c.name}</span>,
              }))}
            />
          </Field>

          <Field label="Scheduled">
            <DatePicker
              size="small"
              className="!w-full"
              value={task.scheduledDate ? dayjs(task.scheduledDate) : null}
              onChange={(d) => {
                const to = d ? d.format('YYYY-MM-DD') : null
                patch(
                  'scheduledDate',
                  to,
                  'scheduled',
                  { from: task.scheduledDate ?? undefined, to: to ?? 'unscheduled' },
                  // Names the destination, because that is where the task went
                  // when it disappeared from the current range.
                  to ? `Moved to ${prettyDate(to)}` : 'Unscheduled',
                )
              }}
            />
          </Field>

          <div className="border-t border-border pt-3 text-[11px] text-muted">
            <div>Created {ago(task.createdAt)}</div>
            <div>Updated {ago(task.updatedAt)}</div>
          </div>
        </aside>
      </div>
    </Drawer>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="card-label mb-1">{label}</p>
      {children}
    </div>
  )
}
