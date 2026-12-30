'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Archive, Building2, Pencil, Plus, Search } from 'lucide-react'
import { toast } from 'sonner'
import { RowActions } from '@/components/row-actions'
import { archiveRecord } from '@/app/actions/directory'
import { Button } from '@khodal/ui/button'
import { Input } from '@khodal/ui/input'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@khodal/ui/table'
import { EmptyState } from '@/components/empty-state'
import { BuilderFormDialog } from './builder-form-dialog'
import { formatCurrency } from '@/lib/format'
import type { Builder } from '@khodal/db/types'

type Row = Builder & { property_count: number }

export function BuildersView({ builders }: { builders: Row[] }) {
  const router = useRouter()
  const [query, setQuery] = React.useState('')
  const [formOpen, setFormOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<Builder | null>(null)

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return builders
    return builders.filter((b) =>
      [b.name, b.contact_person, b.city, b.phone].some((v) => v?.toLowerCase().includes(q)))
  }, [builders, query])

  async function onArchive(builder: Row) {
    const result = await archiveRecord('builders', builder.id)
    if (!result.ok) { toast.error(result.error); return }
    toast.success(`${builder.name} archived.`)
    router.refresh()
  }

  return (
    <div className="p-6">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-xs">
          <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
          <Input
            value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="Name, contact, city…" className="h-8 pl-8 text-[13px]"
          />
        </div>
        <Button size="sm" className="ml-auto" onClick={() => { setEditing(null); setFormOpen(true) }}>
          <Plus /> New builder
        </Button>
      </div>

      <div className="bg-card overflow-hidden rounded-xl border">
        {filtered.length === 0 ? (
          <EmptyState
            icon={Building2}
            title={builders.length === 0 ? 'No builders yet' : 'Nothing matches'}
            description="Add the developers whose stock you place, so fee rules carry across automatically."
            action={
              <Button size="sm" onClick={() => { setEditing(null); setFormOpen(true) }}>
                <Plus /> New builder
              </Button>
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted">
                <TableHead className="pl-4">Builder</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>City</TableHead>
                <TableHead>RERA</TableHead>
                <TableHead className="text-right">Listings</TableHead>
                <TableHead>Default fee</TableHead>
                <TableHead className="w-10 pr-2"><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((b) => (
                <TableRow key={b.id}>
                  <TableCell className="pl-4 font-medium">{b.name}</TableCell>
                  <TableCell className="text-muted-foreground text-[13px]">{b.contact_person ?? '—'}</TableCell>
                  <TableCell className="tabular text-[13px]">{b.phone ?? '—'}</TableCell>
                  <TableCell className="text-muted-foreground text-[13px]">{b.city ?? '—'}</TableCell>
                  <TableCell className="text-muted-foreground text-[13px]">{b.rera_number ?? '—'}</TableCell>
                  <TableCell className="tabular text-right">{b.property_count}</TableCell>
                  <TableCell className="text-[13px] font-medium">
                    {b.default_fee_type === 'flat'
                      ? formatCurrency(b.default_fee_value)
                      : `${b.default_fee_value}%`}
                  </TableCell>
                  <TableCell className="pr-2 text-right">
                    <RowActions
                      label={`Actions for ${b.name}`}
                      actions={[
                        {
                          label: 'Edit builder',
                          icon: Pencil,
                          onSelect: () => { setEditing(b); setFormOpen(true) },
                        },
                        {
                          label: 'Archive',
                          icon: Archive,
                          danger: true,
                          disabled: b.property_count > 0,
                          onSelect: () => onArchive(b),
                        },
                      ]}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <BuilderFormDialog
        open={formOpen}
        onOpenChange={(o) => { setFormOpen(o); if (!o) setEditing(null) }}
        builder={editing}
      />
    </div>
  )
}
