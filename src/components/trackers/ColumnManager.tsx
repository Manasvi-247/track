'use client'

import { useState } from 'react'
import { Button, Input, Modal, Popconfirm, Select, Tooltip } from 'antd'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { uuidv7 } from '@/lib/id'
import { repo } from '@/lib/repo'
import { useToast } from '@/hooks/useToast'
import { isNumericKind } from '@/domain/trackers'
import { COLUMN_KINDS, type ColumnKind, type Tracker, type TrackerColumn } from '@/lib/types'

export const KIND_LABEL: Record<ColumnKind, string> = {
  text: 'Text',
  number: 'Number',
  checkbox: 'Checkbox',
  select: 'Choice',
  date: 'Date',
  duration: 'Duration (min)',
  url: 'Link',
}

/** Which roll-ups make sense for a column kind. */
function aggregatesFor(kind: ColumnKind): { value: string; label: string }[] {
  const none = { value: '', label: 'No summary' }
  if (isNumericKind(kind)) {
    return [
      none,
      { value: 'sum', label: 'Sum' },
      { value: 'avg', label: 'Average' },
      { value: 'max', label: 'Maximum' },
      { value: 'count', label: 'Count filled' },
    ]
  }
  if (kind === 'checkbox') return [none, { value: 'count', label: 'Count ticked' }]
  return [none, { value: 'count', label: 'Count filled' }]
}

/**
 * Edit a tracker's shape.
 *
 * Deleting a column drops its data from every row, so it confirms — and says
 * how many rows are affected rather than warning in the abstract.
 */
export function ColumnManager({
  tracker,
  rowCount,
  open,
  onClose,
}: {
  tracker: Tracker
  rowCount: number
  open: boolean
  onClose: () => void
}) {
  const [name, setName] = useState('')
  const [kind, setKind] = useState<ColumnKind>('text')
  const toast = useToast()

  const save = (columns: TrackerColumn[]) => repo.trackers.update(tracker.id, { columns })

  async function addColumn() {
    const trimmed = name.trim()
    if (!trimmed) return
    const column: TrackerColumn = {
      id: uuidv7(),
      name: trimmed,
      kind,
      options: kind === 'select' ? [] : undefined,
    }
    await save([...tracker.columns, column])
    setName('')
    toast.success(`Column “${trimmed}” added`)
  }

  async function patch(id: string, change: Partial<TrackerColumn>) {
    await save(tracker.columns.map((c) => (c.id === id ? { ...c, ...change } : c)))
  }

  async function move(index: number, delta: number) {
    const next = [...tracker.columns]
    const target = index + delta
    if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    await save(next)
  }

  async function remove(column: TrackerColumn) {
    await save(tracker.columns.filter((c) => c.id !== column.id))
    toast.success(`Column “${column.name}” removed`)
  }

  return (
    <Modal
      title={`Columns · ${tracker.name}`}
      open={open}
      onCancel={onClose}
      destroyOnHidden
      footer={<Button onClick={onClose}>Done</Button>}
      width={640}
    >
      <div className="mb-4 flex flex-wrap gap-2">
        <Input
          placeholder="New column name…"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onPressEnter={addColumn}
          className="!min-w-[160px] !flex-1"
        />
        <Select
          value={kind}
          onChange={setKind}
          style={{ width: 150 }}
          options={COLUMN_KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] }))}
        />
        <Button type="primary" icon={<Plus size={14} />} onClick={addColumn} disabled={!name.trim()}>
          Add
        </Button>
      </div>

      <div className="max-h-[380px] space-y-2 overflow-y-auto pr-1">
        {tracker.columns.map((column, i) => (
          <div key={column.id} className="rounded-[10px] border border-border p-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                size="small"
                defaultValue={column.name}
                onBlur={(e) => patch(column.id, { name: e.target.value.trim() || column.name })}
                className="!w-[150px]"
              />
              <Select
                size="small"
                value={column.kind}
                onChange={(k) =>
                  patch(column.id, {
                    kind: k,
                    // A roll-up that no longer applies would render as nonsense.
                    aggregate: undefined,
                    options: k === 'select' ? (column.options ?? []) : undefined,
                  })
                }
                style={{ width: 140 }}
                options={COLUMN_KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] }))}
              />
              <Select
                size="small"
                value={column.aggregate ?? ''}
                onChange={(v) =>
                  patch(column.id, { aggregate: (v || undefined) as TrackerColumn['aggregate'] })
                }
                style={{ width: 140 }}
                options={aggregatesFor(column.kind)}
              />

              <span className="flex-1" />

              <Tooltip title="Move left">
                <Button
                  size="small"
                  type="text"
                  disabled={i === 0}
                  icon={<ArrowUp size={13} />}
                  onClick={() => move(i, -1)}
                />
              </Tooltip>
              <Tooltip title="Move right">
                <Button
                  size="small"
                  type="text"
                  disabled={i === tracker.columns.length - 1}
                  icon={<ArrowDown size={13} />}
                  onClick={() => move(i, 1)}
                />
              </Tooltip>
              <Popconfirm
                title="Delete this column?"
                description={
                  rowCount > 0
                    ? `Its values will be dropped from all ${rowCount} rows.`
                    : 'The tracker has no rows yet.'
                }
                okText="Delete"
                okButtonProps={{ danger: true }}
                onConfirm={() => remove(column)}
              >
                <Button size="small" type="text" danger icon={<Trash2 size={13} />} />
              </Popconfirm>
            </div>

            {column.kind === 'select' && (
              <Select
                size="small"
                mode="tags"
                value={column.options ?? []}
                onChange={(options) => patch(column.id, { options })}
                placeholder="Type a choice and press enter…"
                className="!mt-2 !w-full"
              />
            )}
          </div>
        ))}
      </div>
    </Modal>
  )
}
