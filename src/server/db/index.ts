import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from './schema'

/**
 * The database client.
 *
 * Constructed at import, but no socket opens until the first query —
 * postgres.js connects lazily. That distinction is what lets a build succeed
 * without any database at all: Next evaluates every route module while
 * collecting page data, so this file runs during `next build`, but nothing it
 * does actually reaches a server.
 *
 * A missing DATABASE_URL therefore warns rather than throws. Throwing here
 * failed the build instead of the request — a deploy could only succeed if the
 * environment was already populated, which is a chicken-and-egg on any fresh
 * project. A misconfigured deployment should fail on its first request, where
 * the problem is legible, not at build time where it looks like a code error.
 *
 * The client is cached on `globalThis` in development because Next re-evaluates
 * modules on every edit, and a fresh pool per save exhausts the connection
 * limit within a few changes.
 */

const connectionString = process.env.DATABASE_URL
const isProduction = process.env.NODE_ENV === 'production'

if (!connectionString && isProduction) {
  console.error(
    '[db] DATABASE_URL is not set — every query will fail. ' +
      'Add it to the deployment environment.',
  )
}

const globalForDb = globalThis as unknown as { sql?: ReturnType<typeof postgres> }

const sql =
  globalForDb.sql ??
  postgres(connectionString ?? 'postgres://localhost:5433/trackr_dev', {
    // Pooled connections (Neon's pooler, PgBouncer) do not support prepared
    // statements, and the same code has to work against both.
    prepare: false,
    /*
     * One connection per instance in production.
     *
     * Every concurrent serverless function gets its own module scope and so its
     * own pool — a pool of 5 across 20 warm instances is 100 connections, which
     * exhausts a free-tier database on a mild traffic spike. Paired with the
     * provider's pooled connection string, the pooler does the multiplexing.
     */
    max: isProduction ? 1 : 5,
    // Don't hold a connection open for a function that has gone idle.
    idle_timeout: 20,
    connect_timeout: 10,
  })

if (!isProduction) globalForDb.sql = sql

export const db = drizzle(sql, { schema })
export { schema }
