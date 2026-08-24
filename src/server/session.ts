import { auth } from './auth'

/**
 * The signed-in user's id, or null.
 *
 * Every data route funnels through this — ownership comes from the session
 * cookie and never from anything the client sends.
 */
export async function currentUserId(): Promise<string | null> {
  const session = await auth()
  return session?.user?.id ?? null
}

export function unauthorised() {
  return Response.json({ error: 'Not signed in' }, { status: 401 })
}

/**
 * Turns a thrown error into a response the client can act on.
 *
 * Without this a constraint violation surfaces as an empty 500 — the stack
 * goes to the server log and the browser is told nothing, which is the worst
 * of both. Postgres error codes map onto the status the client should see.
 */
export function failed(error: unknown) {
  const cause = (error as { cause?: { code?: string; message?: string } })?.cause
  const code = cause?.code
  const message = cause?.message ?? (error as Error)?.message ?? 'Unexpected error'

  // 23502 not-null, 23503 foreign key, 23505 unique — all bad requests, not
  // server faults, and all worth naming.
  const status = code && ['23502', '23503', '23505'].includes(code) ? 409 : 500
  console.error(error)
  return Response.json({ error: message, code }, { status })
}
