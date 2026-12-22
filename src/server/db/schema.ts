import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import type { AdapterAccountType } from 'next-auth/adapters'

/**
 * The server schema.
 *
 * Every domain row carries a `userId` from the outset. Retro-fitting tenancy is
 * the kind of migration that leaks data if a single query is missed, so the
 * column exists before there is a second user to need it.
 *
 * Ids stay text rather than serial: the client already mints UUIDv7s, and
 * keeping them means a row created offline or restored from a backup keeps its
 * identity rather than being renumbered.
 */

/* ------------------------------------------------------------------ auth */

export const users = pgTable('user', {
  id: text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text('name'),
  email: text('email').unique(),
  emailVerified: timestamp('emailVerified', { mode: 'date' }),
  image: text('image'),
})

export const accounts = pgTable(
  'account',
  {
    userId: text('userId')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').$type<AdapterAccountType>().notNull(),
    provider: text('provider').notNull(),
    providerAccountId: text('providerAccountId').notNull(),
    refresh_token: text('refresh_token'),
    access_token: text('access_token'),
    expires_at: integer('expires_at'),
    token_type: text('token_type'),
    scope: text('scope'),
    id_token: text('id_token'),
    session_state: text('session_state'),
  },
  (account) => [primaryKey({ columns: [account.provider, account.providerAccountId] })],
)

export const sessions = pgTable('session', {
  sessionToken: text('sessionToken').primaryKey(),
  userId: text('userId')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  expires: timestamp('expires', { mode: 'date' }).notNull(),
})

export const verificationTokens = pgTable(
  'verificationToken',
  {
    identifier: text('identifier').notNull(),
    token: text('token').notNull(),
    expires: timestamp('expires', { mode: 'date' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.identifier, t.token] })],
)

/**
 * A username and password that open an account.
 *
 * Kept beside the Auth.js tables rather than as columns on `user`, which the
 * adapter owns. One login per account and one account per username — the same
 * pair is meant to be shared by everyone who uses the account, so there is no
 * notion of a second login pointing at the same user.
 *
 * Usernames are stored already lower-cased, so the unique constraint is also a
 * case-insensitive one.
 */
export const passwordLogins = pgTable('password_login', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  username: text('username').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  /** Consecutive wrong passwords; reset on a successful sign-in. */
  failedAttempts: integer('failed_attempts').notNull().default(0),
  lockedUntil: timestamp('locked_until', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

/* -------------------------------------------------------- shared columns */

/**
 * The columns every domain table shares.
 *
 * `deletedAt` stays a soft delete so a sync or restore can reproduce a deletion
 * rather than silently resurrecting the row, exactly as the local store did.
 */
const owned = () => ({
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
})

/* ----------------------------------------------------------------- tasks */

export const taskCategories = pgTable(
  'task_category',
  {
    ...owned(),
    name: text('name').notNull(),
    tone: text('tone').notNull(),
    builtIn: boolean('built_in').notNull().default(false),
    order: integer('order').notNull().default(0),
    archived: boolean('archived').notNull().default(false),
  },
  (t) => [index('task_category_user_idx').on(t.userId)],
)

export const tasks = pgTable(
  'task',
  {
    ...owned(),
    ref: text('ref').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    notes: text('notes'),
    parentTaskId: text('parent_task_id'),
    labels: jsonb('labels').$type<string[]>(),
    categoryId: text('category_id').notNull(),
    status: text('status').notNull(),
    priority: text('priority').notNull(),
    horizon: text('horizon').notNull(),
    dueDate: text('due_date'),
    scheduledDate: text('scheduled_date'),
    scheduledTime: text('scheduled_time'),
    estimatedMinutes: integer('estimated_minutes'),
    recurrence: jsonb('recurrence'),
    routineTemplateId: text('routine_template_id'),
    goalId: text('goal_id'),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (t) => [
    index('task_user_idx').on(t.userId),
    index('task_scheduled_idx').on(t.userId, t.scheduledDate),
    // References are per-user and must not collide within an account.
    unique('task_ref_per_user').on(t.userId, t.ref),
  ],
)

export const taskCompletions = pgTable(
  'task_completion',
  {
    ...owned(),
    taskId: text('task_id').notNull(),
    date: text('date').notNull(),
    status: text('status').notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (t) => [
    index('completion_user_idx').on(t.userId),
    // One row per task per day — the local store enforced this by compound key.
    uniqueIndex('completion_task_date_idx').on(t.userId, t.taskId, t.date),
  ],
)

export const taskComments = pgTable(
  'task_comment',
  {
    ...owned(),
    taskId: text('task_id').notNull(),
    body: text('body').notNull(),
    editedAt: timestamp('edited_at', { withTimezone: true }),
  },
  (t) => [index('comment_task_idx').on(t.userId, t.taskId)],
)

export const taskAttachments = pgTable(
  'task_attachment',
  {
    ...owned(),
    taskId: text('task_id').notNull(),
    name: text('name').notNull(),
    mimeType: text('mime_type').notNull(),
    size: integer('size').notNull(),
    storageKey: text('storage_key').notNull(),
  },
  (t) => [index('attachment_task_idx').on(t.userId, t.taskId)],
)

export const taskActivity = pgTable(
  'task_activity',
  {
    ...owned(),
    taskId: text('task_id').notNull(),
    kind: text('kind').notNull(),
    at: timestamp('at', { withTimezone: true }).notNull(),
    from: text('from'),
    to: text('to'),
    detail: text('detail'),
  },
  (t) => [index('activity_task_idx').on(t.userId, t.taskId)],
)

/* -------------------------------------------------------------- trackers */

export const trackers = pgTable(
  'tracker',
  {
    ...owned(),
    name: text('name').notNull(),
    icon: text('icon'),
    color: text('color').notNull(),
    columns: jsonb('columns').notNull(),
  },
  (t) => [index('tracker_user_idx').on(t.userId)],
)

export const trackerEntries = pgTable(
  'tracker_entry',
  {
    ...owned(),
    trackerId: text('tracker_id').notNull(),
    date: text('date').notNull(),
    values: jsonb('values').notNull(),
  },
  (t) => [index('entry_tracker_idx').on(t.userId, t.trackerId, t.date)],
)

/* ------------------------------------------------------ focus & distraction */

export const focusSessions = pgTable(
  'focus_session',
  {
    ...owned(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    durationSec: integer('duration_sec').notNull().default(0),
    label: text('label'),
    taskId: text('task_id'),
    trackerId: text('tracker_id'),
    goalId: text('goal_id'),
  },
  (t) => [index('session_user_started_idx').on(t.userId, t.startedAt)],
)

export const distractions = pgTable(
  'distraction',
  {
    ...owned(),
    sessionId: text('session_id'),
    at: timestamp('at', { withTimezone: true }).notNull(),
    reason: text('reason').notNull(),
    note: text('note'),
  },
  (t) => [index('distraction_user_idx').on(t.userId, t.at)],
)

/* ----------------------------------------------------------------- goals */

export const goals = pgTable(
  'goal',
  {
    ...owned(),
    title: text('title').notNull(),
    description: text('description'),
    start: text('start').notNull(),
    end: text('end').notNull(),
    metric: jsonb('metric').notNull(),
    manualValue: real('manual_value'),
    status: text('status').notNull(),
  },
  (t) => [index('goal_user_idx').on(t.userId, t.status)],
)

export const routineTemplates = pgTable(
  'routine_template',
  {
    ...owned(),
    name: text('name').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    items: jsonb('items').notNull(),
  },
  (t) => [index('routine_user_idx').on(t.userId)],
)

/* -------------------------------------------------------------- revision */

export const revisionItems = pgTable(
  'revision_item',
  {
    ...owned(),
    title: text('title').notNull(),
    sourceUrl: text('source_url'),
    trackerEntryId: text('tracker_entry_id'),
    resourceId: text('resource_id'),
    noteId: text('note_id'),
    stage: integer('stage').notNull().default(0),
    nextDueDate: text('next_due_date').notNull(),
    history: jsonb('history').notNull(),
  },
  (t) => [index('revision_due_idx').on(t.userId, t.nextDueDate)],
)

/* --------------------------------------------------------------- library */

export const resources = pgTable(
  'resource',
  {
    ...owned(),
    title: text('title').notNull(),
    url: text('url'),
    kind: text('kind').notNull(),
    tags: jsonb('tags').$type<string[]>().notNull(),
    status: text('status').notNull(),
    rating: integer('rating'),
    notes: text('notes'),
  },
  (t) => [index('resource_user_idx').on(t.userId, t.status)],
)

export const notes = pgTable(
  'note',
  {
    ...owned(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    tags: jsonb('tags').$type<string[]>().notNull(),
    pinned: boolean('pinned').notNull().default(false),
    linkedResourceId: text('linked_resource_id'),
  },
  (t) => [index('note_user_idx').on(t.userId)],
)

/* ------------------------------------------------------- days & deadlines */

export const dayMarks = pgTable(
  'day_mark',
  {
    ...owned(),
    date: text('date').notNull(),
    kind: text('kind').notNull(),
    note: text('note'),
  },
  // One mark per day per user; the local store learned this the hard way.
  (t) => [uniqueIndex('day_mark_user_date_idx').on(t.userId, t.date)],
)

export const notices = pgTable(
  'notice',
  {
    ...owned(),
    title: text('title').notNull(),
    kind: text('kind').notNull(),
    category: text('category').notNull(),
    dueDate: text('due_date').notNull(),
    dueTime: text('due_time'),
    notes: text('notes'),
    done: boolean('done').notNull().default(false),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (t) => [index('notice_user_due_idx').on(t.userId, t.dueDate)],
)

/* ---------------------------------------------------------------- worlds */

export const worlds = pgTable(
  'world',
  {
    ...owned(),
    name: text('name').notNull(),
    tone: text('tone').notNull(),
    start: text('start').notNull(),
    end: text('end').notNull(),
    trackerId: text('tracker_id').notNull(),
    problemColumnId: text('problem_column_id').notNull(),
    solvedColumnId: text('solved_column_id').notNull(),
    goalId: text('goal_id'),
    // A plan is read and written whole, and is a few hundred rows at most.
    days: jsonb('days').notNull(),
    archived: boolean('archived').notNull().default(false),
  },
  (t) => [index('world_user_idx').on(t.userId)],
)

/* ---------------------------------------------------------- gamification */

export const xpEvents = pgTable(
  'xp_event',
  {
    ...owned(),
    at: timestamp('at', { withTimezone: true }).notNull(),
    amount: integer('amount').notNull(),
    reason: text('reason').notNull(),
    refId: text('ref_id'),
  },
  (t) => [index('xp_user_idx').on(t.userId, t.at)],
)

export const badges = pgTable(
  'badge',
  {
    ...owned(),
    key: text('key').notNull(),
    earnedAt: timestamp('earned_at', { withTimezone: true }).notNull(),
  },
  // A badge is earned once per user.
  (t) => [uniqueIndex('badge_user_key_idx').on(t.userId, t.key)],
)

/* -------------------------------------------------------------- settings */

export const userSettings = pgTable('user_settings', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  displayName: text('display_name').notNull().default(''),
  theme: text('theme').notNull().default('system'),
  dayStartHour: integer('day_start_hour').notNull().default(4),
  streakMinMinutes: integer('streak_min_minutes').notNull().default(25),
  revisionIntervals: jsonb('revision_intervals').$type<number[]>().notNull(),
  revisionDailyLimit: integer('revision_daily_limit').notNull().default(20),
  notifications: jsonb('notifications').notNull(),
  lastExportAt: timestamp('last_export_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

/** Per-user reference counter, replacing the local singleton. */
export const counters = pgTable(
  'counter',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    value: integer('value').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.name] })],
)

/* ------------------------------------------------------------ api tokens */

/**
 * Personal API tokens: a bearer credential that acts as the account, for
 * scripts and agents that cannot carry a session cookie.
 *
 * Only a SHA-256 of the token is stored. The token itself is 32 random bytes,
 * so a slow password hash would add nothing but latency to every request.
 */
export const apiTokens = pgTable(
  'api_token',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    /** The first characters of the token, so the owner can tell tokens apart. */
    prefix: text('prefix').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    /** Null never expires. */
    expiresAt: timestamp('expires_at', { withTimezone: true }),
  },
  (t) => [index('api_token_user_idx').on(t.userId)],
)
