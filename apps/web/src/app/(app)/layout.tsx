import type { ReactNode } from 'react'
import { requireSession } from '@/lib/auth'
import { Sidebar } from '@/components/shell/sidebar'
import { Topbar } from '@/components/shell/topbar'
import { initials } from '@/lib/format'

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireSession()

  return (
    <div className="relative flex h-dvh overflow-hidden">
      {/* Ambient colour behind the glass. Decorative only. */}
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="ambient-orb -top-40 -left-32 size-[34rem] bg-brand-500/12" />
        <div className="ambient-orb top-1/4 -right-40 size-[30rem] bg-brand-400/8" />
        <div className="ambient-orb -bottom-48 left-1/3 size-[30rem] bg-gold-600/6" />
      </div>

      <Sidebar
        orgName={session.organization.name}
        orgInitials={initials(session.organization.name)}
        logoUrl={session.organization.logo_url}
        role={session.profile.role}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar session={session} />
        <main className="scrollbar-thin flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  )
}
