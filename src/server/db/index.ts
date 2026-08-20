import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from './schema'

/**
 * The database client.
 *
 * A single connection is reused across hot reloads in development — Next
 * re-evaluates modules on every change, and a fresh pool each time exhausts the
 * server's connection limit within a few edits.
 *
 * `prepare: false` because pooled connections (Neon's pooler, PgBouncer) do not
 * support prepared statements, and the same code has to work in both places.
 */
const connectionString = process.env.DATABASE_URL

if (!connectionString && process.env.NODE_ENV === 'production') {
  throw new Error('DATABASE_URL is required in production')
}

const globalForDb = globalThis as unknown as { sql?: ReturnType<typeof postgres> }

const sql =
  globalForDb.sql ??
  postgres(connectionString ?? 'postgres://localhost:5433/trackr_dev', {
    prepare: false,
    max: 5,
  })

if (process.env.NODE_ENV !== 'production') globalForDb.sql = sql

export const db = drizzle(sql, { schema })
export { schema }
