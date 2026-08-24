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
   * With no OAuth client configured there is nothing to sign in with, so
   * guarding the app would only lock its owner out of it. Protection switches
   * itself on the moment credentials exist.
   */
  // Fail open until sign-in can actually succeed. Checking only the client id
  // armed the gate while the secret was still blank, which locked the app
  // behind a sign-in button that could never work.
  if (!process.env.AUTH_GOOGLE_ID || !process.env.AUTH_GOOGLE_SECRET) {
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
