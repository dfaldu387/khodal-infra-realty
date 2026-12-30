'use client'

import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ChevronDown, LogOut, Settings, UserRound } from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@khodal/ui/avatar'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@khodal/ui/dropdown-menu'
import { RoleBadge } from '@/components/status-badge'
import { signOut } from '@/app/actions/auth'
import { initials } from '@/lib/format'
import { ROLE_META } from '@/lib/constants'
import type { UserRole } from '@khodal/db/types'

export function UserMenu({
  name, email, role, avatarUrl,
}: { name: string; email: string; role: UserRole; avatarUrl: string | null }) {
  const router = useRouter()

  async function onSignOut() {
    await signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {/* The name is shown, not just the initials — on a shared agency
            machine "who am I signed in as" has to be answerable at a glance. */}
        <button
          type="button"
          className="hover:bg-accent data-[state=open]:bg-accent flex h-10 items-center gap-2.5 rounded-full py-1 pr-2 pl-1 transition-colors"
        >
          <Avatar className="size-8">
            {avatarUrl && <AvatarImage src={avatarUrl} alt="" />}
            <AvatarFallback className="bg-brand-600 text-[11px] font-semibold text-white">
              {initials(name)}
            </AvatarFallback>
          </Avatar>
          <span className="hidden min-w-0 text-left sm:block">
            <span className="block max-w-[150px] truncate text-[13px] leading-tight font-medium">
              {name}
            </span>
            <span className="text-muted-foreground block text-[11px] leading-tight">
              {ROLE_META[role].label}
            </span>
          </span>
          <ChevronDown className="text-muted-foreground hidden size-3.5 shrink-0 sm:block" />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="font-normal">
          <div className="flex items-center gap-3">
            <Avatar className="size-9">
              {avatarUrl && <AvatarImage src={avatarUrl} alt="" />}
              <AvatarFallback className="bg-brand-600 text-[11px] font-semibold text-white">
                {initials(name)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="text-foreground truncate text-[13px] font-medium">{name}</p>
              <p className="text-muted-foreground truncate text-[11.5px]">{email}</p>
            </div>
          </div>
          <div className="pt-2.5"><RoleBadge role={role} /></div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings/profile"><UserRound /> My profile</Link>
        </DropdownMenuItem>
        {role === 'admin' && (
          <DropdownMenuItem asChild>
            <Link href="/settings"><Settings /> Agency settings</Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={onSignOut}>
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
