'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Archive, MapPinHouse, Pencil, Plus, Search } from 'lucide-react'
import { toast } from 'sonner'
import { RowActions } from '@/components/row-actions'
import { FilterBar } from '@/components/filters/filter-bar'
import { useFilters, useMultiValue, toggleInList } from '@/components/filters/use-filters'
import { withinNumberRange, type ActivePill, type FilterDef } from '@/components/filters/types'
import { archiveRecord } from '@/app/actions/directory'
import { Button } from '@khodal/ui/button'
import { Input } from '@khodal/ui/input'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@khodal/ui/table'
import { EmptyState } from '@/components/empty-state'
import { PropertyStatusBadge } from '@/components/status-badge'
import { Badge } from '@khodal/ui/badge'
import { PropertyFormDialog } from './property-form-dialog'
import { formatCurrency, formatNumber } from '@/lib/format'
import { PROPERTY_STATUSES, PROPERTY_TYPES } from '@/lib/constants'
import { cn } from '@khodal/ui/utils'
import type { Builder, Property } from '@khodal/db/types'

type Row = Property & { builder: Pick<Builder, 'id' | 'name'> | null }

const TYPE_LABEL = Object.fromEntries(PROPERTY_TYPES.map((t) => [t.value, t.label]))

export function PropertiesView({
  properties, builders, openNew, focusId,
}: {
  properties: Row[]
  builders: { id: string; name: string }[]
  openNew?: boolean
  focusId?: string
}) {
  const router = useRouter()
  const { values, set, reset, activeCount } = useFilters(['q', 'status', 'listing', 'ptype', 'city', 'builder', 'price'])
  const query = values.q ?? ''
  const statuses = useMultiValue(values.status)
  const [formOpen, setFormOpen] = React.useState(!!openNew)
  const [editing, setEditing] = React.useState<Row | null>(null)

  const preStatus = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    return properties.filter((p) => {
      if (values.listing && p.listing_type !== values.listing) return false
      if (values.ptype && p.property_type !== values.ptype) return false
      if (values.city && (p.city ?? '') !== values.city) return false
      if (values.builder && p.builder_id !== values.builder) return false
      // One price filter over both kinds of listing: rent uses the monthly
      // figure, sale the asking price, so the box means "what it costs".
      if (values.price) {
        const amount = Number(p.listing_type === 'rent' ? p.monthly_rent ?? 0 : p.price ?? 0)
        if (!withinNumberRange(amount, values.price)) return false
      }
      if (!q) return true
      return [p.title, p.code, p.locality, p.city, p.builder?.name]
        .some((v) => v?.toLowerCase().includes(q))
    })
  }, [properties, query, values.listing, values.ptype, values.city, values.builder, values.price])

  const filtered = React.useMemo(
    () => (statuses.length === 0 ? preStatus : preStatus.filter((p) => statuses.includes(p.status))),
    [preStatus, statuses],
  )

  const cityOptions = React.useMemo(() => {
    const set2 = new Set(properties.map((p) => p.city).filter(Boolean) as string[])
    return [...set2].sort().map((c) => ({ value: c, label: c }))
  }, [properties])

  const defs: FilterDef[] = React.useMemo(() => [
    {
      id: 'listing', type: 'select', label: 'Listing', placeholder: 'Sale or rent',
      options: [{ value: 'sale', label: 'For sale' }, { value: 'rent', label: 'For rent' }],
    },
    {
      id: 'ptype', type: 'select', label: 'Property type', placeholder: 'Any type',
      options: PROPERTY_TYPES.map((t) => ({ value: t.value, label: t.label })),
    },
    { id: 'city', type: 'select', label: 'City', options: cityOptions, placeholder: 'Any city' },
    { id: 'builder', type: 'select', label: 'Builder', options: builders.map((b) => ({ value: b.id, label: b.name })), placeholder: 'Any builder' },
    { id: 'price', type: 'number-range', label: 'Price / rent', prefix: '₹', step: 1000 },
  ], [cityOptions, builders])

  const pills: ActivePill[] = React.useMemo(() => {
    const out: ActivePill[] = []
    const add = (id: string, label: string, value: string) =>
      out.push({ id, label, value, onRemove: () => set(id, undefined) })
    if (values.listing) add('listing', 'Listing', values.listing === 'sale' ? 'For sale' : 'For rent')
    if (values.ptype) add('ptype', 'Type', PROPERTY_TYPES.find((t) => t.value === values.ptype)?.label ?? '—')
    if (values.city) add('city', 'City', values.city)
    if (values.builder) add('builder', 'Builder', builders.find((b) => b.id === values.builder)?.name ?? '—')
    if (values.price) add('price', 'Price', `₹ ${values.price.replace('..', ' – ')}`)
    return out
  }, [values, builders, set])

  function openEdit(property: Row) {
    setEditing(property)
    setFormOpen(true)
  }

  async function onArchive(property: Row) {
    const result = await archiveRecord('properties', property.id)
    if (!result.ok) { toast.error(result.error); return }
    toast.success(`${property.title} archived.`)
    router.refresh()
  }

  return (
    <div className="p-6">
      <FilterBar
        search={query}
        onSearch={(v) => set('q', v || undefined)}
        searchPlaceholder="Title, code, locality, city, builder…"
        chips={PROPERTY_STATUSES.map((st) => ({
          value: st.value,
          label: st.label,
          count: preStatus.filter((p) => p.status === st.value).length,
        }))}
        selectedChips={statuses}
        onToggleChip={(v) => set('status', toggleInList(statuses, v))}
        defs={defs}
        values={values}
        onChange={set}
        onReset={reset}
        activeCount={activeCount}
        pills={pills}
        resultLabel={
          <span>
            <span className="tabular text-foreground font-medium">{filtered.length}</span>
            {' of '}<span className="tabular">{properties.length}</span> listings
          </span>
        }
        actions={
          <Button size="sm" onClick={() => { setEditing(null); setFormOpen(true) }}>
            <Plus /> New property
          </Button>
        }
      />

      <div className="bg-card overflow-hidden rounded-xl border">
        {filtered.length === 0 ? (
          <EmptyState
            icon={MapPinHouse}
            title={properties.length === 0 ? 'No properties yet' : 'Nothing matches'}
            description={properties.length === 0
              ? 'Add your stock, or bring it across from Notion in the Import Center.'
              : 'Try a different search or listing type.'}
            action={
              <Button size="sm" onClick={() => { setEditing(null); setFormOpen(true) }}>
                <Plus /> New property
              </Button>
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted">
                <TableHead className="pl-4">Property</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Builder</TableHead>
                <TableHead>Location</TableHead>
                <TableHead className="text-right">Area</TableHead>
                <TableHead className="text-right">Price / rent</TableHead>
                <TableHead>Fee rule</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-10 pr-2"><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((p) => (
                <TableRow
                  key={p.id}
                  className={cn(focusId === p.id && 'bg-accent/50')}
                >
                  <TableCell className="max-w-[260px] pl-4">
                    <p className="truncate font-medium">{p.title}</p>
                    {p.code && <p className="text-muted-foreground text-[12px]">{p.code}</p>}
                  </TableCell>
                  <TableCell>
                    <Badge variant="plain" className="border bg-neutral-soft text-neutral-text">
                      {TYPE_LABEL[p.property_type] ?? p.property_type}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground max-w-[150px] truncate text-[13px]">
                    {p.builder?.name ?? '—'}
                  </TableCell>
                  <TableCell className="text-muted-foreground max-w-[160px] truncate text-[13px]">
                    {[p.locality, p.city].filter(Boolean).join(', ') || '—'}
                  </TableCell>
                  <TableCell className="tabular text-right text-[13px]">
                    {p.area_sqft ? `${formatNumber(p.area_sqft)} sq ft` : '—'}
                  </TableCell>
                  <TableCell className="tabular text-right font-medium">
                    {p.listing_type === 'rent'
                      ? p.monthly_rent ? `${formatCurrency(p.monthly_rent)}/mo` : '—'
                      : p.price ? formatCurrency(p.price) : '—'}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-[13px]">
                    {p.default_fee_value
                      ? p.default_fee_type === 'flat'
                        ? formatCurrency(p.default_fee_value)
                        : `${p.default_fee_value}%`
                      : 'Agency default'}
                  </TableCell>
                  <TableCell className="pr-4"><PropertyStatusBadge status={p.status} /></TableCell>
                  <TableCell className="pr-2 text-right">
                    <RowActions
                      label={`Actions for ${p.title}`}
                      actions={[
                        { label: 'Edit property', icon: Pencil, onSelect: () => openEdit(p) },
                        { label: 'Archive', icon: Archive, danger: true, onSelect: () => onArchive(p) },
                      ]}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <PropertyFormDialog
        open={formOpen}
        onOpenChange={(o) => { setFormOpen(o); if (!o) setEditing(null) }}
        builders={builders}
        property={editing}
      />
    </div>
  )
}
