import { auth } from '@/server/auth'
import { userIdFromBearer } from '@/server/apiTokens'

/**
 * Who is signed in.
 *
 * The client uses this to decide whether the repository talks to the server or
 * stays on IndexedDB, so it has to be cheap and never cached.
 *
 * With an `Authorization: Bearer` API token it reports the token's owner
 * instead, so a script can check its token before writing anything; a token
 * that is unknown or expired is a 401.
 */
export async function GET(request: Request) {
  const headers = { 'cache-control': 'no-store' }

  const fromToken = await userIdFromBearer(request)
  if (fromToken === null) {
    return Response.json({ error: 'Invalid or expired API token' }, { status: 401, headers })
  }
  if (fromToken !== undefined) {
    return Response.json({ signedIn: true, id: fromToken, via: 'token' }, { headers })
  }

  const session = await auth()
  const user = session?.user
  return Response.json(
    user
      ? { signedIn: true, id: user.id, name: user.name, email: user.email, image: user.image }
      : { signedIn: false },
    { headers },
  )
}
