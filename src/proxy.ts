import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

/**
 * Route protection.
 *
 * Only checks for the presence of a session cookie — verifying it would mean
 * a database round trip on every request, including static assets. The pages
 * themselves call `auth()` and are the real gate; this exists to bounce an
 * anonymous visitor to sign-in without rendering the app shell first.
 */
const PROTECTED = /^\/app(\/|$)/

export function proxy(request: NextRequest) {
  if (!PROTECTED.test(request.nextUrl.pathname)) return NextResponse.next()

  /*
   * Fail open until sign-in can actually succeed, since guarding the app with
   * nothing to sign in with would only lock its owner out.
   *
   * Password sign-in needs nothing but the database, so a configured database
   * is enough to arm the gate. Google alone counts only with both halves of the
   * client: checking just the id once armed the gate while the secret was still
   * blank, behind a button that could never work.
   */
  const passwordSignIn = Boolean(process.env.DATABASE_URL)
  const googleSignIn = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET)
  if (!passwordSignIn && !googleSignIn) {
    return NextResponse.next()
  }

  const hasSession =
    request.cookies.has('authjs.session-token') ||
    request.cookies.has('__Secure-authjs.session-token')

  if (hasSession) return NextResponse.next()

  const signin = new URL('/signin', request.url)
  // Come back to where they were trying to go once signed in.
  signin.searchParams.set('next', request.nextUrl.pathname)
  return NextResponse.redirect(signin)
}

export const config = {
  matcher: ['/app/:path*'],
}
