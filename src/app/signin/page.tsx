import Link from 'next/link'
import { redirect } from 'next/navigation'
import { auth, googleConfigured, signIn } from '@/server/auth'
import { Logo } from '@/components/AppShell'
import { GoogleButton } from './GoogleButton'

export const metadata = { title: 'Sign in — Trackr' }

/**
 * Sign-in.
 *
 * A server component so an already-signed-in visitor is redirected before
 * anything renders, rather than seeing a sign-in form flash past.
 */
export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>
}) {
  const session = await auth()
  const { next } = await searchParams
  const destination = next?.startsWith('/app') ? next : '/app'

  if (session?.user) redirect(destination)

  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-12">
      <div className="w-full max-w-[420px]">
        <div className="mb-7 flex justify-center">
          <Link href="/">
            <Logo />
          </Link>
        </div>

        <div className="card p-7" data-tone="blue">
          <h1 className="text-[22px] font-semibold tracking-[-0.02em]">Welcome back</h1>
          <p className="mt-1.5 text-[13px] text-muted">
            Sign in to reach your tasks, trackers and streak from anywhere.
          </p>

          {googleConfigured ? (
            <form
              className="mt-6"
              action={async () => {
                'use server'
                await signIn('google', { redirectTo: destination })
              }}
            >
              <GoogleButton />
            </form>
          ) : (
            <div className="mt-6 rounded-[10px] border border-warn bg-warn-soft px-3.5 py-3 text-[12.5px] text-warn-soft-fg">
              <b className="font-semibold">Google sign-in isn&rsquo;t configured yet.</b>
              <p className="mt-1 leading-relaxed">
                Add <code className="font-mono">AUTH_GOOGLE_ID</code> and{' '}
                <code className="font-mono">AUTH_GOOGLE_SECRET</code> to your{' '}
                <code className="font-mono">.env</code>, then restart the dev server.
              </p>
            </div>
          )}

          <p className="mt-6 border-t border-border pt-4 text-[11.5px] leading-relaxed text-muted">
            Trackr only ever asks Google for your name, email and avatar — enough to know whose
            data is whose, and nothing more.
          </p>
        </div>

        <p className="mt-5 text-center text-[12.5px] text-muted">
          <Link href="/" className="hover:text-foreground">
            ← Back to the front page
          </Link>
        </p>
      </div>
    </main>
  )
}
