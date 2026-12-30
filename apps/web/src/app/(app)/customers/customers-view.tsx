'use client'

import * as React from 'react'
import Link from 'next/link'
import { Archive, Eye, Pencil, Plus, Search, Users } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@khodal/ui/button'
import { Input } from '@khodal/ui/input'
import { Badge } from '@khodal/ui/badge'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@khodal/ui/table'
import { EmptyState } from '@/components/empty-state'
import { DuesIndicator } from '@/components/status-badge'
import { RowActions } from '@/components/row-actions'
import { FilterBar } from '@/components/filters/filter-bar'
import { useFilters } from '@/components/filters/use-filters'
import { withinNumberRange, type ActivePill, type FilterDef } from '@/components/filters/types'
import { CUSTOMER_TYPES, INDIAN_STATES } from '@/lib/constants'
import { archiveRecord } from '@/app/actions/directory'
import { CustomerFormDialog } from './customer-form-dialog'
import { formatCurrency } from '@/lib/format'
import { cn } from '@khodal/ui/utils'
import type { CustomerWithTotals } from '@khodal/db/types'

export function CustomersView({
  customers, openNew,
}: { customers: CustomerWithTotals[]; openNew?: boolean }) {
  const router = useRouter()
  const { values, set, reset, activeCount } = useFilters(['q', 'type', 'city', 'dues', 'balance'])
  const query = values.q ?? ''
  const [formOpen, setFormOpen] = React.useState(!!openNew)
  const [editing, setEditing] = React.useState<CustomerWithTotals | null>(null)

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    return customers.filter((c) => {
      if (values.dues === 'yes' && c.outstanding <= 0) return false
      if (values.dues === 'no' && c.outstanding > 0) return false
      if (values.type && c.customer_type !== values.type) return false
      if (values.city && (c.city ?? '') !== values.city) return false
      if (!withinNumberRange(c.outstanding, values.balance)) return false
      if (!q) return true
      return [c.name, c.company_name, c.phone, c.email, c.city]
        .some((v) => v?.toLowerCase().includes(q))
    })
  }, [customers, query, values.dues, values.type, values.city, values.balance])

  const cityOptions = React.useMemo(() => {
    const set2 = new Set(customers.map((c) => c.city).filter(Boolean) as string[])
    return [...set2].sort().map((c) => ({ value: c, label: c }))
  }, [customers])

  const defs: FilterDef[] = React.useMemo(() => [
    {
      id: 'dues', type: 'select', label: 'Dues', placeholder: 'Any',
      options: [{ value: 'yes', label: 'Has outstanding dues' }, { value: 'no', label: 'No dues' }],
    },
    {
      id: 'type', type: 'select', label: 'Customer type', placeholder: 'Any type',
      options: CUSTOMER_TYPES.map((t) => ({ value: t.value, label: t.label })),
    },
    { id: 'city', type: 'select', label: 'City', options: cityOptions, placeholder: 'Any city' },
    { id: 'balance', type: 'number-range', label: 'Outstanding', prefix: '₹', step: 1000 },
  ], [cityOptions])

  const pills: ActivePill[] = React.useMemo(() => {
    const out: ActivePill[] = []
    const add = (id: string, label: string, value: string) =>
      out.push({ id, label, value, onRemove: () => set(id, undefined) })
    if (values.dues) add('dues', 'Dues', values.dues === 'yes' ? 'Outstanding' : 'None')
    if (values.type) add('type', 'Type', values.type)
    if (values.city) add('city', 'City', values.city)
    if (values.balance) add('balance', 'Outstanding', `₹ ${values.balance.replace('..', ' – ')}`)
    return out
  }, [values, set])

  async function onArchive(customer: CustomerWithTotals) {
    const result = await archiveRecord('customers', customer.id)
    if (!result.ok) { toast.error(result.error); return }
    toast.success(`${customer.name} archived.`)
    router.refresh()
  }

  const totalDue = filtered.reduce((s, c) => s + c.outstanding, 0)
  const withDues = customers.filter((c) => c.outstanding > 0).length

  return (
    <div className="p-6">
      <FilterBar
        search={query}
        onSearch={(v) => set('q', v || undefined)}
        searchPlaceholder="Name, company, phone, email…"
        chips={[
          { value: 'yes', label: 'With dues', dot: 'bg-danger-text', count: withDues },
          { value: 'no', label: 'No dues', dot: 'bg-success-text', count: customers.length - withDues },
        ]}
        selectedChips={values.dues ? [values.dues] : []}
        onToggleChip={(v) => set('dues', values.dues === v ? undefined : v)}
        defs={defs}
        values={values}
        onChange={set}
        onReset={reset}
        activeCount={activeCount}
        pills={pills}
        resultLabel={
          <span>
            <span className="tabular text-foreground font-medium">{filtered.length}</span>
            {' of '}<span className="tabular">{customers.length}</span>
            {' · outstanding '}
            <span className="tabular text-danger-text font-medium">{formatCurrency(totalDue)}</span>
          </span>
        }
        actions={
          <Button size="sm" onClick={() => { setEditing(null); setFormOpen(true) }}>
            <Plus /> New customer
          </Button>
        }
      />

      <div className="bg-card overflow-hidden rounded-xl border">
        {filtered.length === 0 ? (
          <EmptyState
            icon={Users}
            title={customers.length === 0 ? 'No customers yet' : 'Nothing matches'}
            description={customers.length === 0
              ? 'Add them one by one, or bring the whole list across in the Import Center.'
              : 'Try a different search.'}
            action={
              <Button size="sm" onClick={() => { setEditing(null); setFormOpen(true) }}>
                <Plus /> New customer
              </Button>
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted">
                <TableHead className="pl-4">Customer</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>City</TableHead>
                <TableHead className="text-right">Deals</TableHead>
                <TableHead className="text-right">Billed</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead>Balance</TableHead>
                <TableHead className="w-10 pr-2"><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="max-w-[240px] pl-4">
                    <Link href={`/customers/${c.id}`} className="font-medium underline-offset-4 hover:underline">
                      {c.name}
                    </Link>
                    {c.company_name && c.company_name !== c.name && (
                      <p className="text-muted-foreground truncate text-[12px]">{c.company_name}</p>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant="plain" className="border bg-neutral-soft text-neutral-text capitalize">
                      {c.customer_type}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-[13px]">
                    <p className="tabular">{c.phone ?? '—'}</p>
                    {c.email && <p className="text-muted-foreground truncate text-[12px]">{c.email}</p>}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-[13px]">{c.city ?? '—'}</TableCell>
                  <TableCell className="tabular text-right">{c.deal_count}</TableCell>
                  <TableCell className="tabular text-right">{formatCurrency(c.total_billed)}</TableCell>
                  <TableCell className="tabular text-right text-success-text">{formatCurrency(c.total_paid)}</TableCell>
                  <TableCell><DuesIndicator outstanding={c.outstanding} /></TableCell>
                  <TableCell className="pr-2 text-right">
                    <RowActions
                      label={`Actions for ${c.name}`}
                      actions={[
                        {
                          label: 'Edit customer',
                          icon: Pencil,
                          onSelect: () => { setEditing(c); setFormOpen(true) },
                        },
                        {
                          label: 'View details',
                          icon: Eye,
                          onSelect: () => router.push(`/customers/${c.id}`),
                        },
                        {
                          label: 'Archive',
                          icon: Archive,
                          danger: true,
                          disabled: c.outstanding > 0,
                          onSelect: () => onArchive(c),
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

      <CustomerFormDialog
        open={formOpen}
        onOpenChange={(o) => { setFormOpen(o); if (!o) setEditing(null) }}
        customer={editing}
      />
    </div>
  )
}
