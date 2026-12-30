import { CommandPalette } from './command-palette'
import { ThemeMenu } from './theme-menu'
import { UserMenu } from './user-menu'
import { MobileNav } from './mobile-nav'
import type { Session } from '@/lib/auth'

export function Topbar({ session }: { session: Session }) {
  const { profile, organization, email } = session

  return (
    <header className="bg-card/70 sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b px-4 backdrop-blur-xl">
      <MobileNav
        orgName={organization.name}
        role={profile.role}
      />
      <CommandPalette role={profile.role} />
      <div className="ml-auto flex items-center gap-1.5">
        <ThemeMenu />
        <div className="bg-border mx-1 hidden h-6 w-px sm:block" />
        <UserMenu
          name={profile.full_name || email}
          email={email}
          role={profile.role}
          avatarUrl={profile.avatar_url}
        />
      </div>
    </header>
  )
}
