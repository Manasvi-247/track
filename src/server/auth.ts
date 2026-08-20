import NextAuth, { type DefaultSession } from 'next-auth'
import Google from 'next-auth/providers/google'
import { DrizzleAdapter } from '@auth/drizzle-adapter'
import { db } from './db'
import { accounts, sessions, users, verificationTokens } from './db/schema'

/**
 * Authentication.
 *
 * Google is the only provider: this app holds a person's study history, and
 * every extra sign-in route is another way for that to be reached. Sessions are
 * stored in the database rather than a JWT so that signing out, or revoking a
 * device, takes effect immediately instead of waiting for a token to expire.
 */

declare module 'next-auth' {
  interface Session {
    user: { id: string } & DefaultSession['user']
  }
}

/** Sign-in is only offered when the OAuth client is actually configured. */
export const googleConfigured = Boolean(
  process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET,
)

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: DrizzleAdapter(db, {
    usersTable: users,
    accountsTable: accounts,
    sessionsTable: sessions,
    verificationTokensTable: verificationTokens,
  }),
  providers: googleConfigured ? [Google] : [],
  session: { strategy: 'database' },
  pages: { signIn: '/signin' },
  callbacks: {
    /**
     * Puts the user id on the session.
     *
     * Every query is scoped by it, so it has to be present on the session
     * object rather than looked up again per request.
     */
    session({ session, user }) {
      if (user) session.user.id = user.id
      return session
    },
  },
  trustHost: true,
})
