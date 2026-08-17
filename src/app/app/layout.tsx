import { AppShell } from '@/components/AppShell'
import { ClientOnly, PageSkeleton } from '@/components/ClientOnly'

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell>
      <ClientOnly fallback={<PageSkeleton />}>{children}</ClientOnly>
    </AppShell>
  )
}
