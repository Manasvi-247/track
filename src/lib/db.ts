import Dexie, { type Table } from 'dexie'
import type {
  BadgeAward,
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
  TaskCompletion,
  Tracker,
  TrackerEntry,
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
  taskCompletions!: Table<TaskCompletion, string>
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
  xpEvents!: Table<XpEvent, string>
  badges!: Table<BadgeAward, string>
  settings!: Table<Settings, string>

  constructor() {
    super('trackr')
    this.version(1).stores({
      tasks: 'id, scheduledDate, dueDate, status, horizon, type, goalId, routineTemplateId',
      taskCompletions: 'id, taskId, date, [taskId+date]',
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
  }
}

export const db = new TrackrDB()

/** The schema version stamped into exports, so imports can be validated. */
export const SCHEMA_VERSION = 1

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
