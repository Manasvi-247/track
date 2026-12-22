import Dexie, { type Table } from 'dexie'
import type {
  BadgeAward,
  Counter,
  DayMark,
  Distraction,
  FocusSession,
  Goal,
  Note,
  Notice,
  Resource,
  RevisionItem,
  RoutineTemplate,
  Settings,
  Task,
  TaskActivity,
  TaskAttachment,
  TaskCategory,
  TaskComment,
  TaskCompletion,
  Tracker,
  TrackerEntry,
  World,
  XpEvent,
} from './types'

/**
 * The local store.
 *
 * `deletedAt` is deliberately not indexed — IndexedDB cannot index null, and
 * every read path filters soft-deleted rows in JS anyway.
 */
export class TrackrDB extends Dexie {
  tasks!: Table<Task, string>
  taskCategories!: Table<TaskCategory, string>
  taskCompletions!: Table<TaskCompletion, string>
  taskComments!: Table<TaskComment, string>
  taskAttachments!: Table<TaskAttachment, string>
  taskActivity!: Table<TaskActivity, string>
  counters!: Table<Counter, string>
  /**
   * Attachment bytes, kept in their own table so the metadata stays light and
   * a remote store can replace this without touching anything else.
   */
  attachmentBlobs!: Table<{ key: string; blob: Blob }, string>
  trackers!: Table<Tracker, string>
  trackerEntries!: Table<TrackerEntry, string>
  focusSessions!: Table<FocusSession, string>
  distractions!: Table<Distraction, string>
  goals!: Table<Goal, string>
  routineTemplates!: Table<RoutineTemplate, string>
  revisionItems!: Table<RevisionItem, string>
  resources!: Table<Resource, string>
  notes!: Table<Note, string>
  dayMarks!: Table<DayMark, string>
  notices!: Table<Notice, string>
  worlds!: Table<World, string>
  xpEvents!: Table<XpEvent, string>
  badges!: Table<BadgeAward, string>
  settings!: Table<Settings, string>

  constructor() {
    super('trackr')
    this.version(1).stores({
      tasks: 'id, scheduledDate, dueDate, status, horizon, categoryId, goalId, routineTemplateId',
      taskCategories: 'id, order',
      taskCompletions: 'id, taskId, date, [taskId+date]',
      taskComments: 'id, taskId, createdAt',
      taskAttachments: 'id, taskId, storageKey',
      taskActivity: 'id, taskId, at',
      counters: 'id',
      attachmentBlobs: 'key',
      trackers: 'id, name',
      trackerEntries: 'id, trackerId, date, [trackerId+date]',
      focusSessions: 'id, startedAt, endedAt, taskId, trackerId, goalId',
      distractions: 'id, at, sessionId, reason',
      goals: 'id, status, end',
      routineTemplates: 'id, name',
      revisionItems: 'id, nextDueDate',
      resources: 'id, status, kind',
      notes: 'id, title',
      dayMarks: 'id, &date, kind',
      notices: 'id, dueDate, category, kind',
      xpEvents: 'id, at, reason',
      badges: 'id, &key',
      settings: 'id',
    })
    // Worlds arrived later; Dexie carries every other store forward unchanged.
    this.version(2).stores({ worlds: 'id' })
  }
}

/**
 * True only in a browser with IndexedDB.
 *
 * Client components are still rendered on the server for the initial HTML, so
 * every data path has to tolerate there being no database at all.
 */
export const isBrowser =
  typeof window !== 'undefined' && typeof indexedDB !== 'undefined'

let instance: TrackrDB | null = null

/**
 * The database, created on first use in the browser.
 *
 * Lazy rather than module-scope so importing anything from the data layer
 * during server rendering never constructs a Dexie instance.
 */
export function getDb(): TrackrDB {
  if (!isBrowser) {
    throw new Error('getDb() called outside the browser — guard with isBrowser')
  }
  if (!instance) instance = new TrackrDB()
  return instance
}

/** The schema version stamped into exports, so imports can be validated. */
export const SCHEMA_VERSION = 2

/**
 * Ask the browser to keep our data around. Without this, IndexedDB can be
 * evicted under storage pressure — and this app is the only copy of the data.
 */
export async function requestPersistence(): Promise<boolean> {
  if (!navigator.storage?.persist) return false
  try {
    if (await navigator.storage.persisted()) return true
    return await navigator.storage.persist()
  } catch {
    return false
  }
}
