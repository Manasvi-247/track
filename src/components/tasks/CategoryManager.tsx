'use client'

import { useState } from 'react'
import { Button, Input, Modal, Popconfirm, Select, Tooltip } from 'antd'
import { Archive, Palette, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { repo } from '@/lib/repo'
import { useToast } from '@/hooks/useToast'
import { nextOrder, sortCategories, TONE_CHIP, TONE_VAR } from '@/domain/categories'
import { ACCENT_TONES, type AccentTone, type TaskCategory } from '@/lib/types'

const TONE_LABEL: Record<AccentTone, string> = {
  primary: 'Blue',
  success: 'Green',
  info: 'Lavender',
  warn: 'Yellow',
  pink: 'Pink',
  danger: 'Red',
  neutral: 'Grey',
}

/**
 * Create and edit task categories.
 *
 * The built-in set is only a starting point. Built-ins can be renamed and
 * recoloured but not deleted — tasks point at them, and deleting one would
 * orphan history; archiving hides it from pickers while leaving old tasks
 * readable.
 */
export function CategoryManager({
  categories,
  open,
  onClose,
}: {
  categories: TaskCategory[]
  open: boolean
  onClose: () => void
}) {
  const [name, setName] = useState('')
  const [tone, setTone] = useState<AccentTone>('primary')
  const [saving, setSaving] = useState(false)
  const toast = useToast()

  const ordered = sortCategories(categories)
  const taken = new Set(ordered.map((c) => c.name.trim().toLowerCase()))

  const trimmed = name.trim()
  const duplicate = taken.has(trimmed.toLowerCase())

  async function add() {
    if (!trimmed || duplicate || saving) return
    setSaving(true)
    try {
      await repo.taskCategories.create({
        name: trimmed,
        tone,
        builtIn: false,
        order: nextOrder(categories),
        archived: false,
      })
      setName('')
      toast.success(`Category "${trimmed}" added`)
    } finally {
      setSaving(false)
    }
  }

  async function rename(cat: TaskCategory, next: string) {
    const value = next.trim()
    if (!value || value === cat.name) return
    await repo.taskCategories.update(cat.id, { name: value })
  }

  async function recolour(cat: TaskCategory, next: AccentTone) {
    await repo.taskCategories.update(cat.id, { tone: next })
  }

  async function toggleArchive(cat: TaskCategory) {
    await repo.taskCategories.update(cat.id, { archived: !cat.archived })
    toast.info(cat.archived ? `"${cat.name}" restored` : `"${cat.name}" archived`)
  }

  async function remove(cat: TaskCategory) {
    await repo.taskCategories.remove(cat.id)
    toast.success(`Category "${cat.name}" deleted`)
  }

  return (
    <Modal
      title="Task categories"
      open={open}
      onCancel={onClose}
      destroyOnHidden
      footer={<Button onClick={onClose}>Done</Button>}
      width={560}
    >
      <p className="mb-4 text-[12.5px] text-muted">
        Categories colour your task chips and row tints. Built-in ones can be renamed or
        recoloured but not deleted, since existing tasks point at them.
      </p>

      <div className="mb-4 flex flex-wrap gap-2">
        <Input
          placeholder="New category name…"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onPressEnter={add}
          status={duplicate ? 'error' : undefined}
          className="!min-w-[180px] !flex-1"
        />
        <Select
          value={tone}
          onChange={setTone}
          style={{ width: 132 }}
          options={ACCENT_TONES.map((t) => ({
            value: t,
            label: (
              <span className="flex items-center gap-2">
                <span
                  className="inline-block h-3 w-3 rounded-full"
                  style={{ background: TONE_VAR[t] }}
                />
                {TONE_LABEL[t]}
              </span>
            ),
          }))}
        />
        <Button
          type="primary"
          icon={<Plus size={14} />}
          onClick={add}
          loading={saving}
          disabled={!trimmed || duplicate}
        >
          Add
        </Button>
      </div>

      {duplicate && (
        <p className="-mt-2 mb-3 text-[12px] text-danger-soft-fg">
          A category called “{trimmed}” already exists.
        </p>
      )}

      <div className="max-h-[340px] space-y-1.5 overflow-y-auto pr-1">
        {ordered.map((cat) => (
          <div
            key={cat.id}
            className={`flex items-center gap-2 rounded-[10px] border border-border px-2.5 py-2 ${
              cat.archived ? 'opacity-55' : ''
            }`}
            style={{ background: `color-mix(in srgb, ${TONE_VAR[cat.tone]} 10%, transparent)` }}
          >
            <Input
              size="small"
              defaultValue={cat.name}
              onBlur={(e) => rename(cat, e.target.value)}
              onPressEnter={(e) => (e.target as HTMLInputElement).blur()}
              className="!w-[150px]"
            />

            <Select
              size="small"
              value={cat.tone}
              onChange={(t) => recolour(cat, t)}
              style={{ width: 118 }}
              suffixIcon={<Palette size={12} />}
              options={ACCENT_TONES.map((t) => ({
                value: t,
                label: (
                  <span className="flex items-center gap-1.5">
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-full"
                      style={{ background: TONE_VAR[t] }}
                    />
                    {TONE_LABEL[t]}
                  </span>
                ),
              }))}
            />

            <span className={`chip ${TONE_CHIP[cat.tone]}`}>{cat.name || '—'}</span>

            <span className="flex-1" />

            {cat.builtIn && <span className="text-[10.5px] text-muted">built-in</span>}

            <Tooltip title={cat.archived ? 'Restore' : 'Archive — hides it from pickers'}>
              <Button
                size="small"
                type="text"
                icon={cat.archived ? <RotateCcw size={13} /> : <Archive size={13} />}
                onClick={() => toggleArchive(cat)}
              />
            </Tooltip>

            {!cat.builtIn && (
              <Popconfirm
                title="Delete this category?"
                description="Tasks using it will show as uncategorised."
                okText="Delete"
                okButtonProps={{ danger: true }}
                onConfirm={() => remove(cat)}
              >
                <Tooltip title="Delete">
                  <Button size="small" type="text" danger icon={<Trash2 size={13} />} />
                </Tooltip>
              </Popconfirm>
            )}
          </div>
        ))}
      </div>
    </Modal>
  )
}
