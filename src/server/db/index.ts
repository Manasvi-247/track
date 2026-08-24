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

const isProduction = process.env.NODE_ENV === 'production'

const sql =
  globalForDb.sql ??
  postgres(connectionString ?? 'postgres://localhost:5433/trackr_dev', {
    prepare: false,
    /*
     * One connection per instance in production.
     *
     * Every concurrent serverless function gets its own module scope and so its
     * own pool — a pool of 5 across 20 warm instances is 100 connections, which
     * exhausts a free-tier database on a mild traffic spike. Pair this with the
     * provider's pooled connection string (Neon's `-pooler` host) and the
     * pooler does the multiplexing instead.
     */
    max: isProduction ? 1 : 5,
    // Don't hold a connection open for a function that has gone idle.
    idle_timeout: 20,
    connect_timeout: 10,
  })

if (process.env.NODE_ENV !== 'production') globalForDb.sql = sql

export const db = drizzle(sql, { schema })
export { schema }
