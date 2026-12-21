/**
 * Domain types for Trackr.
 *
 * Every persisted entity carries an id, timestamps and a soft-delete marker so
 * the local store can later be merged with a sync backend without a rewrite.
 */

export type ID = string
/** Calendar day, `YYYY-MM-DD`, always in the user's local time. */
export type ISODate = string
/** Instant, full ISO 8601 in UTC. */
export type ISODateTime = string

export interface Entity {
  id: ID
  createdAt: ISODateTime
  updatedAt: ISODateTime
  /** Soft delete. Rows are filtered out everywhere rather than dropped. */
  deletedAt?: ISODateTime | null
}

/* ------------------------------------------------------------------ tasks */

/** The accents a category may paint itself with. */
export const ACCENT_TONES = [
  'primary',
  'success',
  'info',
  'warn',
  'pink',
  'danger',
  'neutral',
] as const
export type AccentTone = (typeof ACCENT_TONES)[number]

/**
 * Task categories are data, not a fixed union.
 *
 * The built-ins below are seeded on first run, but they are ordinary rows: the
 * user can rename them, recolour them, and add their own. Built-ins cannot be
 * deleted, only archived, since existing tasks point at them.
 */
export interface TaskCategory extends Entity {
  name: string
  tone: AccentTone
  builtIn: boolean
  order: number
  archived: boolean
}

export const BUILTIN_CATEGORIES: { name: string; tone: AccentTone }[] = [
  { name: 'DSA', tone: 'primary' },
  { name: 'Reading', tone: 'success' },
  { name: 'Homework', tone: 'info' },
  { name: 'Essay', tone: 'warn' },
  { name: 'Exam prep', tone: 'pink' },
  { name: 'Project', tone: 'success' },
  { name: 'Other', tone: 'neutral' },
]

export const TASK_STATUSES = ['todo', 'in-progress', 'done', 'skipped'] as const
export type TaskStatus = (typeof TASK_STATUSES)[number]

export const PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const
export type Priority = (typeof PRIORITIES)[number]

export const HORIZONS = ['daily', 'weekly', 'monthly'] as const
export type Horizon = (typeof HORIZONS)[number]

export type RecurrenceFreq = 'daily' | 'weekly' | 'monthly'

export interface Recurrence {
  freq: RecurrenceFreq
  /** Every N days/weeks/months. */
  interval: number
  /** For weekly recurrence: 0 = Sunday … 6 = Saturday. */
  byWeekday?: number[]
  /** For monthly recurrence: day of month. Defaults to the start date's day. */
  byMonthDay?: number
  until?: ISODate | null
}

export interface Task extends Entity {
  /** Short human reference, e.g. `TRK-42`. Stable and never reused. */
  ref: string
  title: string
  /** Markdown body shown in the task detail view. */
  description?: string
  notes?: string
  /** Set when this task is a sub-task of another. */
  parentTaskId?: ID | null
  labels?: string[]
  categoryId: ID
  status: TaskStatus
  priority: Priority
  horizon: Horizon
  dueDate?: ISODate | null
  scheduledDate?: ISODate | null
  /** `HH:mm`, drives calendar placement. */
  scheduledTime?: string | null
  estimatedMinutes?: number | null
  recurrence?: Recurrence | null
  /** Set when this task was materialised from a routine template. */
  routineTemplateId?: ID | null
  goalId?: ID | null
  completedAt?: ISODateTime | null
}

/**
 * Completion state for one occurrence of a recurring task.
 * Non-recurring tasks use `Task.status` directly.
 */
export interface TaskCompletion extends Entity {
  taskId: ID
  date: ISODate
  status: TaskStatus
  completedAt?: ISODateTime | null
}

/* ------------------------------------------------- task detail: discussion */

export interface TaskComment extends Entity {
  taskId: ID
  /** Markdown. */
  body: string
  editedAt?: ISODateTime | null
}

/**
 * Attachment metadata.
 *
 * The bytes live behind an AttachmentStore keyed by `storageKey` — locally
 * that is a Blob in IndexedDB, and a remote store would swap in an object-
 * storage key without this row changing shape.
 */
export interface TaskAttachment extends Entity {
  taskId: ID
  name: string
  mimeType: string
  /** Bytes. */
  size: number
  storageKey: string
}

export const ACTIVITY_KINDS = [
  'created',
  'status',
  'priority',
  'category',
  'scheduled',
  'commented',
  'attached',
  'renamed',
] as const
export type ActivityKind = (typeof ACTIVITY_KINDS)[number]

/** One line in a task's history. `from`/`to` are display strings. */
export interface TaskActivity extends Entity {
  taskId: ID
  kind: ActivityKind
  at: ISODateTime
  from?: string | null
  to?: string | null
  detail?: string
}

/** Singleton counters, e.g. the next task reference number. */
export interface Counter {
  id: string
  value: number
}

/* --------------------------------------------------------------- trackers */

export const COLUMN_KINDS = [
  'text',
  'number',
  'checkbox',
  'select',
  'date',
  'duration',
  'url',
] as const
export type ColumnKind = (typeof COLUMN_KINDS)[number]

export type Aggregate = 'sum' | 'avg' | 'count' | 'max'

export interface TrackerColumn {
  id: ID
  name: string
  kind: ColumnKind
  /** Choices for `select` columns. */
  options?: string[]
  aggregate?: Aggregate
}

export interface Tracker extends Entity {
  name: string
  icon?: string
  /** One of the accent token names: primary | info | success | warn | danger. */
  color: string
  columns: TrackerColumn[]
}

export type CellValue = string | number | boolean | null

export interface TrackerEntry extends Entity {
  trackerId: ID
  date: ISODate
  values: Record<ID, CellValue>
}

/* ------------------------------------------------------ focus & distraction */

export interface FocusSession extends Entity {
  startedAt: ISODateTime
  endedAt?: ISODateTime | null
  /** Filled in when the session is stopped. */
  durationSec: number
  label?: string
  taskId?: ID | null
  trackerId?: ID | null
  goalId?: ID | null
}

export const DISTRACTION_REASONS = [
  'phone',
  'social',
  'people',
  'snack',
  'daydream',
  'other',
] as const
export type DistractionReason = (typeof DISTRACTION_REASONS)[number]

export interface Distraction extends Entity {
  /** Null when logged outside a focus session. */
  sessionId?: ID | null
  at: ISODateTime
  reason: DistractionReason
  note?: string
}

/* ---------------------------------------------------------------- goals */

export type GoalMetricKind =
  | 'tasks-completed'
  | 'focus-minutes'
  | 'tracker-entries'
  | 'tracker-column-sum'
  | 'manual'

export interface GoalMetric {
  kind: GoalMetricKind
  target: number
  trackerId?: ID | null
  columnId?: ID | null
}

export type GoalStatus = 'active' | 'achieved' | 'missed' | 'archived'

export interface Goal extends Entity {
  title: string
  description?: string
  start: ISODate
  end: ISODate
  metric: GoalMetric
  /** Only used when `metric.kind === 'manual'`; other kinds are computed. */
  manualValue?: number
  status: GoalStatus
}

/* ------------------------------------------------------ routine templates */

export interface RoutineItem {
  id: ID
  title: string
  categoryId: ID
  priority: Priority
  estimatedMinutes?: number | null
  /** `HH:mm` */
  time?: string | null
  /** 0 = Sunday … 6 = Saturday. */
  weekdays: number[]
}

export interface RoutineTemplate extends Entity {
  name: string
  isActive: boolean
  items: RoutineItem[]
}

/* -------------------------------------------------------------- revision */

export type ReviewResult = 'again' | 'ok' | 'easy'

export interface ReviewLog {
  date: ISODate
  result: ReviewResult
}

export interface RevisionItem extends Entity {
  title: string
  sourceUrl?: string
  trackerEntryId?: ID | null
  resourceId?: ID | null
  noteId?: ID | null
  /** Index into the configured interval ladder. */
  stage: number
  nextDueDate: ISODate
  history: ReviewLog[]
}

/* --------------------------------------------------------------- library */

export const RESOURCE_KINDS = [
  'video',
  'article',
  'book',
  'course',
  'playlist',
  'pdf',
  'other',
] as const
export type ResourceKind = (typeof RESOURCE_KINDS)[number]

export type ResourceStatus = 'to-consume' | 'in-progress' | 'done'

export interface Resource extends Entity {
  title: string
  url?: string
  kind: ResourceKind
  tags: string[]
  status: ResourceStatus
  rating?: number | null
  notes?: string
}

export interface Note extends Entity {
  title: string
  /** Markdown. */
  body: string
  tags: string[]
  pinned: boolean
  linkedResourceId?: ID | null
}

/* ------------------------------------------------------------- day marks */

export const DAY_MARK_KINDS = ['office', 'off', 'sick', 'travel'] as const
export type DayMarkKind = (typeof DAY_MARK_KINDS)[number]

/**
 * A day flagged as excused.
 *
 * Office days are the motivating case: a full day at the office eats the study
 * window, and a streak that punishes you for showing up to work is a streak
 * that teaches the wrong lesson. Excused days are stepped over when counting
 * streaks rather than counted as failures.
 */
export interface DayMark extends Entity {
  date: ISODate
  kind: DayMarkKind
  note?: string
}

export const DAY_MARK_LABELS: Record<DayMarkKind, string> = {
  office: 'Office day',
  off: 'Day off',
  sick: 'Sick day',
  travel: 'Travelling',
}

/* ---------------------------------------------------------- notice board */

/**
 * Which stream a deadline belongs to.
 *
 * "Other" catches everything that is neither programme — a visa appointment,
 * a scholarship form — so those still get a countdown instead of living in
 * someone's head.
 */
export const CATEGORIES = ['BITS', 'SST', 'Other'] as const
export type Category = (typeof CATEGORIES)[number]

export const NOTICE_KINDS = ['test', 'assignment', 'form', 'exam', 'other'] as const
export type NoticeKind = (typeof NOTICE_KINDS)[number]

export const NOTICE_KIND_LABELS: Record<NoticeKind, string> = {
  test: 'Test',
  assignment: 'Assignment',
  form: 'Form',
  exam: 'Exam',
  other: 'Other',
}

export interface Notice extends Entity {
  title: string
  kind: NoticeKind
  category: Category
  /** The deadline itself. */
  dueDate: ISODate
  /** Optional `HH:mm` cut-off, for forms that close at a specific time. */
  dueTime?: string | null
  notes?: string
  done: boolean
  completedAt?: ISODateTime | null
}

/* ---------------------------------------------------------------- worlds */

export const DAY_LOADS = ['light', 'heavy', 'revision'] as const
export type DayLoad = (typeof DAY_LOADS)[number]

/** One day of a world's plan. Its problems are tracker rows dated to it. */
export interface WorldDay {
  id: ID
  date: ISODate
  load: DayLoad
  topic: string
  /** What to read or watch before practising. */
  learn?: string
  /** Which classes this day follows up on. */
  classTopics?: string
  /** The task that stands for this day in Tasks; it ticks itself off once every problem is solved. */
  taskId?: ID | null
  /** Practice that is an instruction ("redo every unsolved problem…") rather than a list of problems. */
  practiceNote?: string
  notes?: string
}

/**
 * A world: one study plan, in one place.
 *
 * It owns no data of its own beyond the plan's days. Its problems are rows of
 * an ordinary tracker and its target is an ordinary goal, so they also appear
 * — and stay editable — under Trackers and Goals; the world is the view that
 * ties them to a calendar.
 */
export interface World extends Entity {
  name: string
  tone: AccentTone
  start: ISODate
  end: ISODate
  trackerId: ID
  /** The tracker columns the world reads: the problem's name, and whether it is solved. */
  problemColumnId: ID
  solvedColumnId: ID
  goalId?: ID | null
  days: WorldDay[]
  archived: boolean
}

/* ---------------------------------------------------------- gamification */

export type XpReason =
  | 'task-completed'
  | 'focus-time'
  | 'revision-review'
  | 'tracker-entry'
  | 'streak-bonus'

export interface XpEvent extends Entity {
  at: ISODateTime
  amount: number
  reason: XpReason
  refId?: ID | null
}

export interface BadgeAward extends Entity {
  key: string
  earnedAt: ISODateTime
}

/* -------------------------------------------------------------- settings */

export type ThemeMode = 'light' | 'dark' | 'system'

export interface NotificationPrefs {
  taskReminders: boolean
  /** Minutes before a timed deadline to send its reminder. */
  deadlineLeadMinutes: number
  revisionDigest: boolean
  /** `HH:mm` — when the daily revision digest fires. */
  revisionDigestTime: string
  longSessionNudge: boolean
  longSessionMinutes: number
}

export interface Settings {
  /** Fixed primary key so there is exactly one settings row. */
  id: 'settings'
  /** Shown in the greeting and used for the avatar's initials. */
  displayName: string
  theme: ThemeMode
  /** Hour (0–23) at which a new day begins — late-night study counts as "today". */
  dayStartHour: number
  /** Minutes of focus that, on their own, keep a streak alive. */
  streakMinMinutes: number
  /** Spaced-revision ladder, in days. */
  revisionIntervals: number[]
  revisionDailyLimit: number
  notifications: NotificationPrefs
  lastExportAt?: ISODateTime | null
  updatedAt: ISODateTime
}

export const DEFAULT_SETTINGS: Omit<Settings, 'updatedAt'> = {
  id: 'settings',
  displayName: '',
  theme: 'system',
  dayStartHour: 4,
  streakMinMinutes: 25,
  revisionIntervals: [1, 3, 7, 21],
  revisionDailyLimit: 20,
  notifications: {
    taskReminders: true,
    deadlineLeadMinutes: 120,
    revisionDigest: true,
    revisionDigestTime: '09:00',
    longSessionNudge: false,
    longSessionMinutes: 90,
  },
  lastExportAt: null,
}
