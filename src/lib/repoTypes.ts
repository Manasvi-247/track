import type { Entity } from './types'

/**
 * The repository contract.
 *
 * Kept in its own module so the local (IndexedDB) and server (HTTP) backends
 * can both import it without importing each other — and so nothing that only
 * needs the types has to pull Dexie into a server bundle.
 */

export type NewOf<T extends Entity> = Omit<T, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'> &
  Partial<Pick<T, 'id'>>

/** Soft-deleted rows are invisible to every read path. */
export const alive = <T extends Entity>(row: T): boolean => !row.deletedAt

export interface Crud<T extends Entity> {
  all(): Promise<T[]>
  /**
   * Includes soft-deleted rows.
   *
   * Needed wherever a table has a unique index: a soft-deleted row still owns
   * its key, so re-creating that value would violate the constraint. Callers
   * revive the existing row instead.
   */
  allIncludingDeleted(): Promise<T[]>
  get(id: string): Promise<T | undefined>
  create(data: NewOf<T>): Promise<T>
  createMany(data: NewOf<T>[]): Promise<T[]>
  /**
   * Inserts only the rows whose ids are absent.
   *
   * Seeding cannot be a read-then-write pair: React StrictMode runs effects
   * twice in development and a second tab can start at the same moment, so two
   * callers both read an empty table and both insert the full set. The local
   * backend serialises this in one transaction and the server does it in one
   * statement; caller-supplied stable ids make a repeat run a no-op either way.
   */
  seedMissing(rows: (NewOf<T> & { id: string })[]): Promise<void>
  update(id: string, patch: Partial<T>): Promise<void>
  remove(id: string): Promise<void>
  restore(id: string): Promise<void>
  /** Permanently drops the row. Only used by import and compaction. */
  hardRemove(id: string): Promise<void>
}
