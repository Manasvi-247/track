'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import {
  Button,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Segmented,
  Select,
  Switch,
  TimePicker,
  Tooltip,
} from 'antd'
import dayjs from 'dayjs'
import {
  AlertTriangle,
  Copy,
  Download,
  ExternalLink,
  HardDrive,
  ShieldCheck,
  Upload,
} from 'lucide-react'
import { Page } from '@/components/AppShell'
import { Avatar } from '@/components/Avatar'
import { useSettings } from '@/hooks/useData'
import { backendMode, repo } from '@/lib/repo'
import { CardSkeleton } from '@/components/Skeletons'
import { useToast } from '@/hooks/useToast'
import { useTheme } from '@/store/theme'
import { formatBytes } from '@/lib/attachments'
import { downloadWorkbook, workbookFilename } from '@/lib/workbook'
import {
  downloadBackup,
  importEverything,
  storageEstimate,
  storageIsPersisted,
} from '@/lib/backupIo'
import {
  backupIsStale,
  countRows,
  daysSinceExport,
  validateImport,
  type ImportMode,
} from '@/domain/backup'
import { requestPersistence } from '@/lib/db'
import type { ThemeMode } from '@/lib/types'
import {
  getPasswordLogin,
  removePasswordLogin,
  savePasswordLogin,
  type FormState,
  type PasswordLoginInfo,
} from '@/server/passwordAuth'
import {
  createApiToken,
  listApiTokens,
  revokeApiToken,
  type TokenListResult,
} from '@/server/apiTokenActions'

export default function SettingsPage() {
  const settings = useSettings()

  const patch = (change: Parameters<typeof repo.settings.update>[0]) =>
    repo.settings.update(change)

  return (
    <Page title="Settings" subtitle="Everything is stored on this device">
      <div className="grid gap-4 lg:grid-cols-2">
        <ProfileCardSection name={settings.displayName} onChange={(v) => patch({ displayName: v })} />
        <PasswordLoginSection />
        <ApiTokensSection />
        <AgentGuideSection />
        <RhythmSection settings={settings} patch={patch} />
        <NotificationsSection settings={settings} patch={patch} />
        <RevisionSection settings={settings} patch={patch} />
        <DataSection settings={settings} />
        <StorageSection />
      </div>
    </Page>
  )
}

/**
 * Holds the place of an account-only section while the server answers.
 *
 * Signed out, those sections render nothing at all, so the placeholder is shown
 * only on the server backend — a local-only visitor would otherwise watch a
 * card appear and vanish.
 */
function AccountSectionSkeleton() {
  if (backendMode() !== 'server') return null
  return <CardSkeleton rows={2} />
}

function Section({
  title,
  tone,
  children,
}: {
  title: string
  tone: 'blue' | 'pink' | 'green' | 'yellow' | 'lav'
  children: React.ReactNode
}) {
  return (
    <div className="card p-4" data-tone={tone}>
      <p className="card-label mb-3">{title}</p>
      <div className="space-y-3.5">{children}</div>
    </div>
  )
}

function Row({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-medium">{label}</div>
        {hint && <div className="mt-0.5 text-[11.5px] leading-snug text-muted">{hint}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

function ProfileCardSection({
  name,
  onChange,
}: {
  name: string
  onChange: (v: string) => void
}) {
  const [draft, setDraft] = useState(name)
  const mode = useTheme((s) => s.mode)
  const setMode = useTheme((s) => s.setMode)

  useEffect(() => setDraft(name), [name])

  return (
    <Section title="You" tone="lav">
      <div className="flex items-center gap-3">
        <Avatar name={draft || 'You'} size={44} ring />
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => onChange(draft.trim())}
          onPressEnter={(e) => (e.target as HTMLInputElement).blur()}
          placeholder="Your name"
        />
      </div>

      <Row label="Theme" hint="System follows your OS and needs no JavaScript to apply.">
        <Segmented
          value={mode}
          onChange={(v) => setMode(v as ThemeMode)}
          options={[
            { label: 'Light', value: 'light' },
            { label: 'Dark', value: 'dark' },
            { label: 'System', value: 'system' },
          ]}
        />
      </Row>
    </Section>
  )
}

/**
 * A username and password that open this same account.
 *
 * The way to share one account — and its data — with someone who signs in
 * without your Google account. Only shown when signed in: signed out there is
 * no account to attach a password to.
 */
function PasswordLoginSection() {
  const toast = useToast()
  const [info, setInfo] = useState<PasswordLoginInfo | null>(null)
  const [editing, setEditing] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [state, save, saving] = useActionState<FormState, FormData>(savePasswordLogin, {})

  useEffect(() => {
    // A failed lookup settles to "nothing to show" rather than a skeleton forever.
    void getPasswordLogin()
      .then(setInfo)
      .catch(() => setInfo({ signedIn: false, username: null }))
  }, [state])

  // Close the form once a save lands. Keyed on `state` alone — a fresh object
  // per submit — so a re-render can never toast the same save twice.
  useEffect(() => {
    if (state.ok) {
      setEditing(false)
      toast.success('Password sign-in saved. Other devices were signed out.')
    }
  }, [state])

  if (!info) return <AccountSectionSkeleton />
  if (!info.signedIn) return null

  const remove = async () => {
    setRemoving(true)
    try {
      const result = await removePasswordLogin()
      if (result.error) toast.error(result.error)
      else {
        toast.success('Password sign-in removed')
        setInfo(await getPasswordLogin())
      }
    } finally {
      setRemoving(false)
    }
  }

  const status = (field: FormState['field']) =>
    state.error && state.field === field ? ('error' as const) : undefined

  return (
    <Section title="Password sign-in" tone="green">
      <Row
        label={info.username ? `Username: ${info.username}` : 'Not set up'}
        hint="Anyone with this username and password signs in to this account and sees the same data."
      >
        <div className="flex gap-2">
          {info.username && !editing && (
            <Popconfirm
              title="Remove password sign-in?"
              description="Anyone using it will be signed out."
              okText="Remove"
              okButtonProps={{ danger: true }}
              onConfirm={remove}
            >
              <Button shape="round" loading={removing}>
                Remove
              </Button>
            </Popconfirm>
          )}
          {!editing && (
            <Button shape="round" type="primary" onClick={() => setEditing(true)}>
              {info.username ? 'Change' : 'Set up'}
            </Button>
          )}
        </div>
      </Row>

      {editing && (
        <form action={save} className="space-y-2.5">
          <Input
            name="username"
            defaultValue={info.username ?? ''}
            placeholder="Username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            status={status('username')}
          />
          <Input.Password
            name="password"
            placeholder={info.username ? 'New password' : 'Password'}
            autoComplete="new-password"
            required
            status={status('password')}
          />
          <Input.Password
            name="confirm"
            placeholder="Confirm password"
            autoComplete="new-password"
            required
            status={status('confirm')}
          />
          {state.error && <p className="text-[12px] text-danger-soft-fg">{state.error}</p>}
          <p className="text-[11.5px] leading-snug text-muted">
            Saving signs out every other device, so a changed password locks out the old one at
            once.
          </p>
          <div className="flex justify-end gap-2">
            <Button shape="round" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button shape="round" type="primary" htmlType="submit" loading={saving}>
              Save
            </Button>
          </div>
        </form>
      )}
    </Section>
  )
}

/**
 * Personal API tokens, for scripts and agents that read or write this account
 * over HTTP. Only shown when signed in — signed out the data lives on this
 * device and there is no API to call.
 */
function ApiTokensSection() {
  const toast = useToast()
  const [list, setList] = useState<TokenListResult | null>(null)
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [lifetime, setLifetime] = useState<number | 'never'>(90)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fresh, setFresh] = useState<string | null>(null)

  const reload = () =>
    listApiTokens()
      .then(setList)
      .catch(() => setList({ signedIn: false, tokens: [] }))

  useEffect(() => {
    void reload()
  }, [])

  if (!list) return <AccountSectionSkeleton />
  if (!list.signedIn) return null

  const create = async () => {
    setBusy(true)
    setError(null)
    try {
      const result = await createApiToken(name, lifetime === 'never' ? null : lifetime)
      if (result.error || !result.token) {
        setError(result.error ?? 'Could not create the token.')
        return
      }
      setFresh(result.token)
      setCreating(false)
      setName('')
      await reload()
    } finally {
      setBusy(false)
    }
  }

  const revoke = async (id: string) => {
    const result = await revokeApiToken(id)
    if (result.error) toast.error(result.error)
    else toast.success('Token revoked')
    await reload()
  }

  const copy = async () => {
    if (!fresh) return
    try {
      await navigator.clipboard.writeText(fresh)
      toast.success('Token copied')
    } catch {
      toast.error('Couldn’t copy — select the text and copy it yourself.')
    }
  }

  const when = (iso: string | null, empty: string) =>
    iso ? dayjs(iso).format('D MMM YYYY') : empty
  const expired = (iso: string | null) => Boolean(iso && dayjs(iso).isBefore(dayjs()))

  return (
    <Section title="API tokens" tone="pink">
      <Row
        label="Personal API tokens"
        hint="A token acts as this account. Send it as “Authorization: Bearer <token>” to /api/data/… from a script or an AI agent."
      >
        {!creating && (
          <Button shape="round" type="primary" onClick={() => setCreating(true)}>
            New token
          </Button>
        )}
      </Row>

      {fresh && (
        <div className="space-y-2 rounded-xl border border-dashed border-[var(--border)] p-3">
          <p className="text-[12.5px] font-medium">
            Copy it now — it won’t be shown again.
          </p>
          <div className="flex gap-2">
            <Input readOnly value={fresh} onFocus={(e) => e.target.select()} className="font-mono" />
            <Button shape="round" onClick={copy}>
              Copy
            </Button>
          </div>
          <div className="flex justify-end">
            <Button size="small" type="text" onClick={() => setFresh(null)}>
              Done
            </Button>
          </div>
        </div>
      )}

      {creating && (
        <div className="space-y-2.5">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onPressEnter={create}
            placeholder="Name, e.g. Seeding agent"
            maxLength={60}
            autoFocus
          />
          <Row label="Expires">
            <Select
              value={lifetime}
              onChange={setLifetime}
              style={{ width: 140 }}
              options={[
                { value: 30, label: 'In 30 days' },
                { value: 90, label: 'In 90 days' },
                { value: 365, label: 'In 1 year' },
                { value: 'never', label: 'Never' },
              ]}
            />
          </Row>
          {error && <p className="text-[12px] text-danger-soft-fg">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button
              shape="round"
              onClick={() => {
                setCreating(false)
                setError(null)
              }}
            >
              Cancel
            </Button>
            <Button shape="round" type="primary" loading={busy} disabled={!name.trim()} onClick={create}>
              Create token
            </Button>
          </div>
        </div>
      )}

      {list.tokens.length === 0 ? (
        <p className="text-[12px] text-muted">No tokens yet.</p>
      ) : (
        <ul className="divide-y divide-[var(--border)]">
          {list.tokens.map((t) => (
            <li key={t.id} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-medium">{t.name}</div>
                <div className="mt-0.5 text-[11.5px] leading-snug text-muted">
                  <span className="font-mono">{t.prefix}…</span> · created {when(t.createdAt, '')} ·{' '}
                  {t.lastUsedAt ? `last used ${when(t.lastUsedAt, '')}` : 'never used'} ·{' '}
                  {expired(t.expiresAt)
                    ? 'expired'
                    : t.expiresAt
                      ? `expires ${when(t.expiresAt, '')}`
                      : 'never expires'}
                </div>
              </div>
              <Popconfirm
                title="Revoke this token?"
                description="Anything using it stops working at once."
                okText="Revoke"
                okButtonProps={{ danger: true }}
                onConfirm={() => revoke(t.id)}
              >
                <Button size="small" shape="round" danger>
                  Revoke
                </Button>
              </Popconfirm>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}

/** Where an AI agent learns the data API. Served as a static file from /public. */
const AGENT_GUIDE_PATH = '/agent-guide.md'

/**
 * Points at the guide an AI agent needs alongside a token: the endpoints,
 * every table's fields and the rules that keep worlds, goals and trackers in
 * step. A link rather than inline text, so the agent can fetch it itself.
 */
function AgentGuideSection() {
  const toast = useToast()

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${AGENT_GUIDE_PATH}`)
      toast.success('Guide link copied')
    } catch {
      toast.error('Couldn’t copy — open the guide and copy its address instead.')
    }
  }

  return (
    <Section title="AI agents" tone="lav">
      <p className="text-[12.5px] leading-snug text-muted">
        Create an API token, then give your agent the token and this guide. It explains
        every table and how to keep worlds, trackers and goals in step.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button shape="round" type="primary" icon={<Copy size={14} />} onClick={copyLink}>
          Copy guide link
        </Button>
        <Button
          shape="round"
          icon={<ExternalLink size={14} />}
          href={AGENT_GUIDE_PATH}
          target="_blank"
          rel="noopener noreferrer"
        >
          Open guide
        </Button>
        <Button
          shape="round"
          icon={<Download size={14} />}
          href={AGENT_GUIDE_PATH}
          download="trackr-agent-guide.md"
        >
          Download
        </Button>
      </div>
    </Section>
  )
}

function RhythmSection({
  settings,
  patch,
}: {
  settings: ReturnType<typeof useSettings>
  patch: (c: Parameters<typeof repo.settings.update>[0]) => void
}) {
  return (
    <Section title="Your day" tone="blue">
      <Row
        label="A new day starts at"
        hint="Study past midnight still counts as the day before, up to this hour."
      >
        <Select
          value={settings.dayStartHour}
          onChange={(v) => patch({ dayStartHour: v })}
          style={{ width: 116 }}
          options={Array.from({ length: 12 }, (_, h) => ({
            value: h,
            label: `${String(h).padStart(2, '0')}:00`,
          }))}
        />
      </Row>

      <Row
        label="Minutes that keep a streak alive"
        hint="A day counts if you complete a task, or focus for at least this long."
      >
        <InputNumber
          min={5}
          max={480}
          value={settings.streakMinMinutes}
          onChange={(v) => v && patch({ streakMinMinutes: v })}
          suffix="min"
          style={{ width: 116 }}
        />
      </Row>
    </Section>
  )
}

function NotificationsSection({
  settings,
  patch,
}: {
  settings: ReturnType<typeof useSettings>
  patch: (c: Parameters<typeof repo.settings.update>[0]) => void
}) {
  const n = settings.notifications
  return (
    <Section title="Reminders" tone="yellow">
      <Row label="Deadline reminders" hint="Fires before a deadline that has a cut-off time.">
        <Switch
          checked={n.taskReminders}
          onChange={(v) => patch({ notifications: { ...n, taskReminders: v } })}
        />
      </Row>

      <Row label="How far ahead">
        <Select
          value={n.deadlineLeadMinutes}
          disabled={!n.taskReminders}
          onChange={(v) => patch({ notifications: { ...n, deadlineLeadMinutes: v } })}
          style={{ width: 168 }}
          options={[
            { value: 30, label: '30 minutes before' },
            { value: 60, label: '1 hour before' },
            { value: 120, label: '2 hours before' },
            { value: 360, label: '6 hours before' },
            { value: 1440, label: 'A day before' },
          ]}
        />
      </Row>

      <Row label="Daily revision digest" hint="One summary of what is due for review.">
        <div className="flex items-center gap-2">
          <TimePicker
            value={dayjs(n.revisionDigestTime, 'HH:mm')}
            onChange={(t) =>
              t && patch({ notifications: { ...n, revisionDigestTime: t.format('HH:mm') } })
            }
            format="HH:mm"
            disabled={!n.revisionDigest}
            style={{ width: 96 }}
            allowClear={false}
          />
          <Switch
            checked={n.revisionDigest}
            onChange={(v) => patch({ notifications: { ...n, revisionDigest: v } })}
          />
        </div>
      </Row>
    </Section>
  )
}

function RevisionSection({
  settings,
  patch,
}: {
  settings: ReturnType<typeof useSettings>
  patch: (c: Parameters<typeof repo.settings.update>[0]) => void
}) {
  const ladder = settings.revisionIntervals.join(', ')
  const [draft, setDraft] = useState(ladder)
  useEffect(() => setDraft(ladder), [ladder])

  function commit() {
    const parsed = draft
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0)
    if (parsed.length === 0) {
      setDraft(ladder)
      return
    }
    patch({ revisionIntervals: [...new Set(parsed)].sort((a, b) => a - b) })
  }

  return (
    <Section title="Revision" tone="pink">
      <Row label="Spacing ladder" hint="Days between reviews as an item climbs the ladder.">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onPressEnter={(e) => (e.target as HTMLInputElement).blur()}
          style={{ width: 160 }}
        />
      </Row>

      <Row label="Daily review cap" hint="Stops a week away turning into an unclearable wall.">
        <InputNumber
          min={1}
          max={200}
          value={settings.revisionDailyLimit}
          onChange={(v) => v && patch({ revisionDailyLimit: v })}
          style={{ width: 116 }}
        />
      </Row>
    </Section>
  )
}

/* -------------------------------------------------------------- backups */

function DataSection({ settings }: { settings: ReturnType<typeof useSettings> }) {
  const toast = useToast()
  const fileInput = useRef<HTMLInputElement>(null)

  const [includeFiles, setIncludeFiles] = useState(true)
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<{ file: ReturnType<typeof validateImport> } | null>(null)
  const [mode, setMode] = useState<ImportMode>('merge')

  const since = daysSinceExport(settings.lastExportAt, new Date())
  const stale = backupIsStale(settings.lastExportAt, new Date())

  async function doExport() {
    setBusy(true)
    try {
      const size = await downloadBackup(includeFiles)
      toast.success(`Backup downloaded — ${formatBytes(size)}`)
    } catch {
      toast.error('Could not build the backup')
    } finally {
      setBusy(false)
    }
  }

  async function exportWorkbook() {
    setBusy(true)
    try {
      const sheets = await downloadWorkbook(workbookFilename(new Date()))
      toast.success(`Spreadsheet downloaded — ${sheets} sheets`)
    } catch {
      toast.error('Could not build the spreadsheet')
    } finally {
      setBusy(false)
    }
  }

  async function onFile(list: FileList | null) {
    const f = list?.[0]
    if (!f) return
    try {
      const parsed = JSON.parse(await f.text())
      setPending({ file: validateImport(parsed) })
    } catch {
      toast.error('That file is not valid JSON')
    }
    if (fileInput.current) fileInput.current.value = ''
  }

  async function confirmImport() {
    if (!pending?.file.ok) return
    setBusy(true)
    try {
      const result = await importEverything(pending.file.file, mode)
      toast.success(
        `Restored ${result.rowsWritten} rows across ${result.tablesWritten} tables` +
          (result.attachmentsWritten ? ` · ${result.attachmentsWritten} files` : ''),
      )
      setPending(null)
    } catch {
      toast.error('The restore failed — your data is unchanged')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section title="Backup" tone="green">
      {stale && (
        <div className="flex items-start gap-2.5 rounded-[10px] border border-warn bg-warn-soft px-3 py-2.5 text-[12px] text-warn-soft-fg">
          <AlertTriangle size={14} className="mt-px shrink-0" />
          <span>
            {since === null
              ? 'You have never exported a backup. This data lives only in this browser — clearing site data would erase it.'
              : `Your last backup was ${since} days ago.`}
          </span>
        </div>
      )}

      <Row
        label="Export everything"
        hint={
          since === null
            ? 'One JSON file with every task, tracker, session and deadline.'
            : `Last exported ${since === 0 ? 'today' : `${since} days ago`}.`
        }
      >
        <Button
          type="primary"
          icon={<Download size={14} />}
          loading={busy}
          onClick={doExport}
          shape="round"
        >
          Export
        </Button>
      </Row>

      <Row
        label="Include attached files"
        hint="Embeds file bytes as base64. Larger backup, but genuinely complete."
      >
        <Switch checked={includeFiles} onChange={setIncludeFiles} />
      </Row>

      <Row
        label="Spreadsheet"
        hint="One .xlsx file with a tab per tracker, plus tasks, deadlines, sessions and goals."
      >
        <Button
          icon={<Download size={14} />}
          onClick={exportWorkbook}
          loading={busy}
          shape="round"
        >
          Export sheets
        </Button>
      </Row>

      <div className="border-t border-border pt-3.5">
        <Row label="Restore from a backup" hint="Merge keeps newer local edits; replace overwrites.">
          <>
            <input
              ref={fileInput}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => onFile(e.target.files)}
            />
            <Button icon={<Upload size={14} />} shape="round" onClick={() => fileInput.current?.click()}>
              Choose file
            </Button>
          </>
        </Row>
      </div>

      <Modal
        open={!!pending}
        onCancel={() => setPending(null)}
        title="Restore backup"
        okText={mode === 'replace' ? 'Replace everything' : 'Merge in'}
        okButtonProps={{
          danger: mode === 'replace',
          loading: busy,
          disabled: !pending?.file.ok,
        }}
        onOk={confirmImport}
      >
        {pending && !pending.file.ok ? (
          <p className="text-[13px] text-danger-soft-fg">{pending.file.error}</p>
        ) : pending?.file.ok ? (
          <>
            <p className="text-[13px]">
              This backup holds <b>{countRows(pending.file.file)}</b> rows, written{' '}
              {new Date(pending.file.file.exportedAt).toLocaleString()}.
            </p>
            <div className="mt-3">
              <Segmented
                value={mode}
                onChange={(v) => setMode(v as ImportMode)}
                options={[
                  { label: 'Merge', value: 'merge' },
                  { label: 'Replace', value: 'replace' },
                ]}
              />
            </div>
            <p className="mt-2.5 text-[12px] text-muted">
              {mode === 'merge'
                ? 'Rows are matched by id and the newer copy wins, so anything you have changed here since the backup survives.'
                : 'Every table is cleared first. Anything not in this file is lost.'}
            </p>
          </>
        ) : null}
      </Modal>
    </Section>
  )
}

function StorageSection() {
  const [est, setEst] = useState<{ used: number; quota: number } | null>(null)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const toast = useToast()

  useEffect(() => {
    void storageEstimate().then(setEst)
    void storageIsPersisted().then(setPersisted)
  }, [])

  const pct = est && est.quota > 0 ? Math.min(100, (est.used / est.quota) * 100) : 0

  return (
    <Section title="Storage" tone="blue">
      <Row
        label="Used on this device"
        hint={est ? `${formatBytes(est.used)} of about ${formatBytes(est.quota)}` : 'Unavailable'}
      >
        <HardDrive size={16} className="text-muted" />
      </Row>

      {est && (
        <div className="h-[6px] overflow-hidden rounded-full bg-surface-2">
          <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(pct, 1)}%` }} />
        </div>
      )}

      <Row
        label="Eviction protection"
        hint={
          persisted
            ? 'Granted — the browser will not clear this data to reclaim space.'
            : 'Not granted. The browser may clear this data under storage pressure.'
        }
      >
        {persisted ? (
          <span className="chip bg-success-soft text-success-soft-fg">
            <ShieldCheck size={11} /> Protected
          </span>
        ) : (
          <Button
            size="small"
            shape="round"
            onClick={async () => {
              const ok = await requestPersistence()
              setPersisted(ok)
              toast[ok ? 'success' : 'info'](
                ok ? 'Storage is now protected' : 'The browser declined — export regularly',
              )
            }}
          >
            Request
          </Button>
        )}
      </Row>

      <div className="border-t border-border pt-3.5">
        <Row label="Delete everything" hint="Wipes this device's copy. There is no undo.">
          <Popconfirm
            title="Erase all Trackr data?"
            description="Export first if you might want it back."
            okText="Erase"
            okButtonProps={{ danger: true }}
            onConfirm={async () => {
              indexedDB.deleteDatabase('trackr')
              toast.success('Erased — reloading')
              window.setTimeout(() => window.location.reload(), 800)
            }}
          >
            <Tooltip title="Irreversible">
              <Button danger size="small" shape="round">
                Erase
              </Button>
            </Tooltip>
          </Popconfirm>
        </Row>
      </div>
    </Section>
  )
}
