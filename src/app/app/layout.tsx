import { AppShell } from '@/components/AppShell'
import { ClientOnly, PageSkeleton } from '@/components/ClientOnly'
import { DataBootstrap } from '@/components/DataBootstrap'
import { MigrateBanner } from '@/components/MigrateBanner'
import { WorldTaskSync } from '@/components/worlds/WorldTaskSync'
import { auth } from '@/server/auth'

/**
 * Resolves the session before anything reads data.
 *
 * This is what makes the whole app dynamic rather than static — unavoidable,
 * and only for `/app`. The landing page stays statically rendered because it
 * never asks who you are.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth()
  const user = session?.user ?? null

  return (
    <AppShell user={user ? { name: user.name, email: user.email, image: user.image } : null}>
      <DataBootstrap signedIn={Boolean(user)} />
      {user?.id && <MigrateBanner userId={user.id} />}
      <ClientOnly fallback={<PageSkeleton />}>
        <WorldTaskSync />
        {children}
      </ClientOnly>
    </AppShell>
  )
}
