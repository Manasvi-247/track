import { auth } from '@/server/auth'

/**
 * Who is signed in.
 *
 * The client uses this to decide whether the repository talks to the server or
 * stays on IndexedDB, so it has to be cheap and never cached.
 */
export async function GET() {
  const session = await auth()
  const user = session?.user
  return Response.json(
    user
      ? { signedIn: true, id: user.id, name: user.name, email: user.email, image: user.image }
      : { signedIn: false },
    { headers: { 'cache-control': 'no-store' } },
  )
}
