'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { Menu } from 'lucide-react'
import { Button } from '@khodal/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetBody } from '@khodal/ui/sheet'
import { cn } from '@khodal/ui/utils'
import { visibleSections } from './nav-config'
import type { UserRole } from '@khodal/db/types'

export function MobileNav({ orgName, role }: { orgName: string; role: UserRole }) {
  const [open, setOpen] = useState(false)
  const pathname = usePathname()

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <Button variant="ghost" size="icon-sm" className="lg:hidden" onClick={() => setOpen(true)} aria-label="Open navigation">
        <Menu className="size-4" />
      </Button>
      <SheetContent side="left" className="sm:max-w-xs">
        <SheetHeader><SheetTitle>{orgName}</SheetTitle></SheetHeader>
        <SheetBody className="px-2">
          {visibleSections(role).map((section) => (
            <div key={section.label} className="mb-4">
              <p className="text-muted-foreground px-2 pb-1 text-[11px] font-medium uppercase">{section.label}</p>
              <ul className="space-y-0.5">
                {section.items.map((item) => {
                  const active = pathname === item.href || pathname.startsWith(`${item.href}/`)
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setOpen(false)}
                        className={cn(
                          'flex h-9 items-center gap-2.5 rounded-md px-2 text-sm font-medium',
                          active ? 'bg-accent text-foreground' : 'text-muted-foreground hover:bg-accent',
                        )}
                      >
                        <item.icon className="size-4" />
                        {item.label}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </SheetBody>
      </SheetContent>
    </Sheet>
  )
}
