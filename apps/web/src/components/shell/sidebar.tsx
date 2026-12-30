'use client'

import * as React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { PanelLeft } from 'lucide-react'
import { cn } from '@khodal/ui/utils'
import { Tooltip, TooltipContent, TooltipTrigger } from '@khodal/ui/tooltip'
import { visibleSections } from './nav-config'
import type { UserRole } from '@khodal/db/types'

const COLLAPSE_KEY = 'feepulse.sidebar.collapsed'

export function Sidebar({
  orgName, logoUrl, role,
}: { orgName: string; orgInitials: string; logoUrl: string | null; role: UserRole }) {
  const pathname = usePathname()
  const sections = visibleSections(role)
  const [collapsed, setCollapsed] = React.useState(false)
  const [ready, setReady] = React.useState(false)

  React.useEffect(() => {
    setCollapsed(localStorage.getItem(COLLAPSE_KEY) === '1')
    setReady(true)
  }, [])

  function toggle() {
    setCollapsed((c) => {
      localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1')
      return !c
    })
  }

  return (
    <aside
      data-collapsed={collapsed}
      className={cn(
        'bg-sidebar text-sidebar-foreground border-sidebar-border hidden shrink-0 flex-col border-r backdrop-blur-2xl lg:flex',
        // Skip the width animation on first paint, or it slides open on load.
        ready && 'transition-[width] duration-200 ease-out',
        collapsed ? 'w-[68px]' : 'w-60',
      )}
    >
      {/* ---------------------------------------------------- brand lockup */}
      <div
        className={cn(
          'border-sidebar-border flex h-16 items-center border-b',
          collapsed ? 'justify-center px-2' : 'gap-2 px-3',
        )}
      >
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={toggle}
                aria-label="Expand sidebar"
                aria-expanded={false}
                className="hover:bg-sidebar-accent flex size-10 items-center justify-center rounded-lg transition-colors"
              >
                <BrandMark className="h-7 w-auto" alt={orgName} logoUrl={logoUrl} />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">Expand sidebar</TooltipContent>
          </Tooltip>
        ) : (
          <>
            <Link href="/dashboard" className="flex min-w-0 flex-1 items-center" aria-label={orgName}>
              <BrandLockup className="h-8 w-auto max-w-full" alt={orgName} logoUrl={logoUrl} />
            </Link>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={toggle}
                  aria-label="Collapse sidebar"
                  aria-expanded
                  className="hover:bg-sidebar-accent text-sidebar-muted hover:text-foreground flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors"
                >
                  <PanelLeft className="size-[17px]" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">Collapse sidebar</TooltipContent>
            </Tooltip>
          </>
        )}
      </div>

      {/* ---------------------------------------------------------- nav */}
      <nav className={cn('scrollbar-thin flex-1 overflow-y-auto py-4', collapsed ? 'px-2' : 'px-3')}>
        {sections.map((section) => (
          <div key={section.label} className="mb-5">
            {collapsed ? (
              <div className="bg-sidebar-border mx-auto mb-2 h-px w-6" />
            ) : (
              <p className="text-sidebar-muted px-2 pb-1.5 text-[10.5px] font-semibold tracking-[0.08em] uppercase">
                {section.label}
              </p>
            )}

            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`)

                const link = (
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'group relative flex h-9 items-center rounded-lg text-[13px] font-medium transition-colors',
                      collapsed ? 'justify-center px-0' : 'gap-3 px-2.5',
                      active
                        ? 'bg-sidebar-active text-foreground'
                        : 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-foreground',
                    )}
                  >
                    {active && (
                      <span className="bg-brand-500 absolute top-1/2 left-0 h-5 w-[3px] -translate-y-1/2 rounded-r-full" />
                    )}
                    <item.icon
                      className={cn(
                        'size-[17px] shrink-0 transition-colors',
                        active ? 'text-brand-600 dark:text-brand-400' : 'text-sidebar-muted group-hover:text-foreground',
                      )}
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                )

                return (
                  <li key={item.href}>
                    {collapsed ? (
                      <Tooltip>
                        <TooltipTrigger asChild>{link}</TooltipTrigger>
                        <TooltipContent side="right">{item.label}</TooltipContent>
                      </Tooltip>
                    ) : link}
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* -------------------------------------------------------- footer */}
      {!collapsed && (
        <div className="border-sidebar-border border-t p-3">
          <div className="bg-sidebar-accent flex items-center justify-between rounded-lg px-3 py-2">
            <span className="text-sidebar-muted text-[11.5px]">Quick search</span>
            <kbd className="border-sidebar-border bg-card text-muted-foreground rounded border px-1.5 py-0.5 font-sans text-[10px] font-medium">
              ⌘K
            </kbd>
          </div>
        </div>
      )}

    </aside>
  )
}

/* eslint-disable @next/next/no-img-element */

function BrandLockup({ className, alt, logoUrl }: { className?: string; alt: string; logoUrl: string | null }) {
  if (logoUrl) return <img src={logoUrl} alt={alt} className={cn('object-contain', className)} />
  return (
    <>
      <img src="/brand/khodal-lockup.png" alt={alt} className={cn('object-contain dark:hidden', className)} />
      <img src="/brand/khodal-lockup-dark.png" alt="" aria-hidden className={cn('hidden object-contain dark:block', className)} />
    </>
  )
}

function BrandMark({ className, alt, logoUrl }: { className?: string; alt: string; logoUrl: string | null }) {
  if (logoUrl) return <img src={logoUrl} alt={alt} className={cn('object-contain', className)} />
  return (
    <>
      <img src="/brand/khodal-mark.png" alt={alt} className={cn('object-contain dark:hidden', className)} />
      <img src="/brand/khodal-mark-dark.png" alt="" aria-hidden className={cn('hidden object-contain dark:block', className)} />
    </>
  )
}
