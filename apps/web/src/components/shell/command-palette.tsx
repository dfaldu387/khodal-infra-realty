'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import {
  Building2, FileText, Handshake, LayoutDashboard, MapPinHouse,
  Plus, Search, Settings, Upload, Users, UsersRound,
} from 'lucide-react'
import {
  CommandDialog, CommandEmpty, CommandGroup, CommandInput,
  CommandItem, CommandList, CommandSeparator, CommandShortcut,
} from '@khodal/ui/command'
import { Button } from '@khodal/ui/button'
import { formatCurrency } from '@/lib/format'
import type { UserRole } from '@khodal/db/types'
import { visibleSections } from './nav-config'

interface SearchHit {
  id: string
  type: 'customer' | 'property' | 'deal' | 'invoice'
  title: string
  subtitle: string | null
  amount: number | null
  href: string
}

const TYPE_ICON = {
  customer: Users,
  property: MapPinHouse,
  deal: Handshake,
  invoice: FileText,
} as const

const TYPE_LABEL = {
  customer: 'Customers',
  property: 'Properties',
  deal: 'Deals',
  invoice: 'Invoices',
} as const

export function CommandPalette({ role }: { role: UserRole }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState('')
  const [hits, setHits] = React.useState<SearchHit[]>([])
  const [loading, setLoading] = React.useState(false)

  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setOpen((v) => !v)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  React.useEffect(() => {
    const term = query.trim()
    if (term.length < 2) {
      setHits([])
      return
    }
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: controller.signal })
        if (res.ok) setHits(((await res.json()) as { results: SearchHit[] }).results)
      } catch {
        // aborted or offline — the empty state covers it
      } finally {
        setLoading(false)
      }
    }, 180)

    return () => { clearTimeout(timer); controller.abort() }
  }, [query])

  function go(href: string) {
    setOpen(false)
    setQuery('')
    router.push(href)
  }

  const grouped = React.useMemo(() => {
    const map = new Map<SearchHit['type'], SearchHit[]>()
    for (const hit of hits) {
      const list = map.get(hit.type) ?? []
      list.push(hit)
      map.set(hit.type, list)
    }
    return [...map.entries()]
  }, [hits])

  const navItems = visibleSections(role).flatMap((s) => s.items)

  return (
    <>
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        className="text-muted-foreground h-8 w-full max-w-xs justify-start gap-2 px-2.5 font-normal"
      >
        <Search className="size-4" />
        <span className="text-[13px]">Search or jump to…</span>
        <kbd className="bg-muted ml-auto hidden rounded border px-1.5 py-0.5 text-[10px] font-medium sm:inline-block">
          ⌘K
        </kbd>
      </Button>

      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput
          placeholder="Search invoices, deals, customers, properties…"
          value={query}
          onValueChange={setQuery}
        />
        <CommandList>
          <CommandEmpty>
            {loading ? 'Searching…' : query.trim().length < 2 ? 'Type at least two characters.' : 'Nothing found.'}
          </CommandEmpty>

          {grouped.map(([type, items]) => {
            const Icon = TYPE_ICON[type]
            return (
              <CommandGroup key={type} heading={TYPE_LABEL[type]}>
                {items.map((hit) => (
                  <CommandItem key={`${hit.type}-${hit.id}`} value={`${hit.title} ${hit.subtitle ?? ''}`} onSelect={() => go(hit.href)}>
                    <Icon className="text-muted-foreground" />
                    <span className="truncate">{hit.title}</span>
                    {hit.subtitle && <span className="text-muted-foreground truncate text-xs">{hit.subtitle}</span>}
                    {hit.amount !== null && (
                      <CommandShortcut className="tabular">{formatCurrency(hit.amount)}</CommandShortcut>
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            )
          })}

          {hits.length > 0 && <CommandSeparator />}

          <CommandGroup heading="Go to">
            {navItems.map((item) => (
              <CommandItem key={item.href} value={`go ${item.label}`} onSelect={() => go(item.href)}>
                <item.icon className="text-muted-foreground" />
                {item.label}
                {item.shortcut && <CommandShortcut>{item.shortcut}</CommandShortcut>}
              </CommandItem>
            ))}
          </CommandGroup>

          <CommandGroup heading="Create">
            <CommandItem value="new deal" onSelect={() => go('/deals?new=1')}>
              <Plus className="text-muted-foreground" /> New deal
            </CommandItem>
            <CommandItem value="new property" onSelect={() => go('/properties?new=1')}>
              <Plus className="text-muted-foreground" /> New property
            </CommandItem>
            <CommandItem value="new customer" onSelect={() => go('/customers?new=1')}>
              <Plus className="text-muted-foreground" /> New customer
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  )
}

export const PALETTE_ICONS = {
  LayoutDashboard, Building2, Settings, Upload, UsersRound,
}
