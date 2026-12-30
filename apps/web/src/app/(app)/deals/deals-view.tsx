'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  Columns3, FileText, Handshake, LayoutList, Loader2, Pencil, Plus, Receipt, Search, Trash2, XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@khodal/ui/button'
import { Input } from '@khodal/ui/input'
import { Card } from '@khodal/ui/card'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@khodal/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@khodal/ui/tabs'
import { EmptyState } from '@/components/empty-state'
import { DealStatusBadge, InvoiceStatusBadge } from '@/components/status-badge'
import { DealFormDialog, type PickLists } from './deal-form-dialog'
import { RowActions } from '@/components/row-actions'
import { FilterBar } from '@/components/filters/filter-bar'
import { useFilters, useMultiValue, toggleInList } from '@/components/filters/use-filters'
import {
  withinDateRange, withinNumberRange, type ActivePill, type FilterDef,
} from '@/components/filters/types'
import { deleteDeal, raiseInvoice, setDealStatus } from '@/app/actions/deals'
import { formatCurrency, formatDate } from '@/lib/format'
import { DEAL_STATUS_META } from '@/lib/constants'
import { cn } from '@khodal/ui/utils'
import type { DealStatus, DealWithRelations, UserRole } from '@khodal/db/types'

const KANBAN_COLUMNS: DealStatus[] = ['active', 'invoiced', 'completed', 'cancelled']

const FILTER_KEYS = ['q', 'status', 'agent', 'customer', 'type', 'closed', 'fee', 'invoiced']

export function DealsView({
  deals, picks, canManageMoney, role, currentUserId, defaultWindow, openNew, focusId,
}: {
  deals: DealWithRelations[]
  picks: PickLists
  canManageMoney: boolean
  role: UserRole
  currentUserId: string
  defaultWindow: number
  openNew?: boolean
  focusId?: string
}) {
  const router = useRouter()
  const [view, setView] = React.useState<'table' | 'board'>('table')
  const { values, set, reset, activeCount } = useFilters(FILTER_KEYS)
  const query = values.q ?? ''
  const statuses = useMultiValue(values.status)
  const [formOpen, setFormOpen] = React.useState(!!openNew)
  const [editing, setEditing] = React.useState<DealWithRelations | null>(null)
  const [busyId, setBusyId] = React.useState<string | null>(null)

  function openEdit(deal: DealWithRelations) {
    setEditing(deal)
    setFormOpen(true)
  }

  async function onCancelDeal(deal: DealWithRelations) {
    setBusyId(deal.id)
    const result = await setDealStatus(deal.id, 'cancelled')
    setBusyId(null)
    if (!result.ok) { toast.error(result.error); return }
    toast.success(`${deal.deal_number} cancelled.`)
    router.refresh()
  }

  async function onDeleteDeal(deal: DealWithRelations) {
    setBusyId(deal.id)
    const result = await deleteDeal(deal.id)
    setBusyId(null)
    if (!result.ok) { toast.error(result.error); return }
    toast.success(`${deal.deal_number} deleted.`)
    router.refresh()
  }

  /**
   * A deal that has already been invoiced must not be deleted — the
   * invoice and any payments against it hang off this row. Cancelling is
   * the reversible option, so that is what stays available.
   */
  function actionsFor(deal: DealWithRelations) {
    const invoiced = deal.invoices.length > 0
    return [
      { label: 'Edit deal', icon: Pencil, onSelect: () => openEdit(deal) },
      ...(canManageMoney && deal.status !== 'cancelled'
        ? [{ label: 'Cancel deal', icon: XCircle, onSelect: () => onCancelDeal(deal) }]
        : []),
      ...(canManageMoney
        ? [{
            label: invoiced ? 'Invoiced — keep' : 'Delete deal',
            icon: Trash2,
            danger: true,
            disabled: invoiced || busyId === deal.id,
            onSelect: () => onDeleteDeal(deal),
          }]
        : []),
    ]
  }

  // Counts on the chips come from everything except the status filter,
  // so they keep telling you how many of each there are.
  const preStatus = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    return deals.filter((d) => {
      if (values.agent && d.assigned_agent_id !== values.agent) return false
      if (values.customer && d.customer_id !== values.customer) return false
      if (values.type && d.deal_type !== values.type) return false
      if (values.invoiced === 'yes' && d.invoices.length === 0) return false
      if (values.invoiced === 'no' && d.invoices.length > 0) return false
      if (!withinDateRange(d.closed_on, values.closed)) return false
      if (!withinNumberRange(Number(d.fee_amount), values.fee)) return false
      if (!q) return true
      return [d.deal_number, d.customer?.name, d.property?.title, d.builder?.name, d.agent?.full_name]
        .some((v) => v?.toLowerCase().includes(q))
    })
  }, [deals, query, values.agent, values.customer, values.type, values.invoiced, values.closed, values.fee])

  const filtered = React.useMemo(
    () => (statuses.length === 0 ? preStatus : preStatus.filter((d) => statuses.includes(d.status))),
    [preStatus, statuses],
  )

  const chips = React.useMemo(
    () => KANBAN_COLUMNS.map((st) => ({
      value: st,
      label: DEAL_STATUS_META[st].label,
      count: preStatus.filter((d) => d.status === st).length,
    })),
    [preStatus],
  )

  const { agentOptions, customerOptions } = React.useMemo(() => {
    const agents = new Map<string, string>()
    const customers = new Map<string, string>()
    for (const d of deals) {
      if (d.assigned_agent_id && d.agent?.full_name) agents.set(d.assigned_agent_id, d.agent.full_name)
      if (d.customer_id && d.customer?.name) {
        customers.set(d.customer_id, d.customer.company_name || d.customer.name)
      }
    }
    const sort = (m: Map<string, string>) =>
      [...m].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label))
    return { agentOptions: sort(agents), customerOptions: sort(customers) }
  }, [deals])

  const defs: FilterDef[] = React.useMemo(() => [
    { id: 'agent', type: 'select', label: 'Agent', options: agentOptions, placeholder: 'Any agent' },
    { id: 'customer', type: 'select', label: 'Customer', options: customerOptions, placeholder: 'Any customer' },
    {
      id: 'type', type: 'select', label: 'Deal type', placeholder: 'Any type',
      options: [{ value: 'sale', label: 'Sale' }, { value: 'rent', label: 'Rent / Lease' }],
    },
    { id: 'closed', type: 'date-range', label: 'Closed on' },
    { id: 'fee', type: 'number-range', label: 'Fee amount', prefix: '₹', step: 1000 },
    {
      id: 'invoiced', type: 'select', label: 'Invoice raised', placeholder: 'Any',
      options: [{ value: 'yes', label: 'Raised' }, { value: 'no', label: 'Not raised' }],
    },
  ], [agentOptions, customerOptions])

  const pills: ActivePill[] = React.useMemo(() => {
    const out: ActivePill[] = []
    const add = (id: string, label: string, value: string) =>
      out.push({ id, label, value, onRemove: () => set(id, undefined) })
    if (values.agent) add('agent', 'Agent', agentOptions.find((a) => a.value === values.agent)?.label ?? '—')
    if (values.customer) add('customer', 'Customer', customerOptions.find((c) => c.value === values.customer)?.label ?? '—')
    if (values.type) add('type', 'Type', values.type === 'sale' ? 'Sale' : 'Rent / Lease')
    if (values.closed) add('closed', 'Closed', values.closed.replace('..', ' → '))
    if (values.fee) add('fee', 'Fee', `₹ ${values.fee.replace('..', ' – ')}`)
    if (values.invoiced) add('invoiced', 'Invoice', values.invoiced === 'yes' ? 'Raised' : 'Not raised')
    return out
  }, [values, agentOptions, customerOptions, set])

  const totals = React.useMemo(() => ({
    fees: filtered.reduce((s, d) => s + Number(d.fee_amount), 0),
    due: filtered.reduce((s, d) => s + d.invoices.reduce((t, i) => t + Number(i.balance_due), 0), 0),
  }), [filtered])

  async function onRaiseInvoice(dealId: string) {
    setBusyId(dealId)
    const result = await raiseInvoice({ deal_id: dealId })
    setBusyId(null)
    if (result.ok) {
      toast.success(result.message ?? 'Invoice raised.')
      router.refresh()
    } else {
      toast.error(result.error)
    }
  }

  return (
    <div className="p-6">
      <FilterBar
        search={query}
        onSearch={(v) => set('q', v || undefined)}
        searchPlaceholder="Deal no., customer, property, agent…"
        chips={chips}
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
            {' of '}
            <span className="tabular">{deals.length}</span>
            {' · fees '}
            <span className="tabular text-foreground font-medium">{formatCurrency(totals.fees)}</span>
            {' · uncollected '}
            <span className="tabular text-danger-text font-medium">{formatCurrency(totals.due)}</span>
          </span>
        }
        actions={
          <>
            <Tabs value={view} onValueChange={(v) => setView(v as 'table' | 'board')}>
              <TabsList>
                <TabsTrigger value="table"><LayoutList className="size-3.5" /> Table</TabsTrigger>
                <TabsTrigger value="board"><Columns3 className="size-3.5" /> Board</TabsTrigger>
              </TabsList>
            </Tabs>
            <Button size="sm" onClick={() => { setEditing(null); setFormOpen(true) }}><Plus /> New deal</Button>
          </>
        }
      />

      {filtered.length === 0 ? (
        <div className="bg-card rounded-xl border">
          <EmptyState
            icon={Handshake}
            title={deals.length === 0 ? 'No deals logged yet' : 'Nothing matches those filters'}
            description={deals.length === 0
              ? 'Log the first closed deal — pick the customer, the property and the fee, and the dues clock starts.'
              : 'Try another status or clear the search.'}
            action={<Button size="sm" onClick={() => { setEditing(null); setFormOpen(true) }}><Plus /> New deal</Button>}
          />
        </div>
      ) : view === 'table' ? (
        <div className="bg-card overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted">
                <TableHead className="pl-4">Deal</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Property</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Agent</TableHead>
                <TableHead>Closed</TableHead>
                <TableHead className="text-right">Agency fee</TableHead>
                <TableHead>Invoice</TableHead>
                <TableHead className="text-right">Outstanding</TableHead>
                <TableHead className="w-10 pr-2"><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((deal) => {
                const outstanding = deal.invoices.reduce((s, i) => s + Number(i.balance_due), 0)
                const invoice = deal.invoices[0]
                return (
                  <TableRow key={deal.id} className={focusId === deal.id ? 'bg-accent/50' : undefined}>
                    <TableCell className="pl-4">
                      <span className="font-medium">{deal.deal_number}</span>
                      <div className="mt-0.5"><DealStatusBadge status={deal.status} /></div>
                    </TableCell>
                    <TableCell className="max-w-[180px] truncate">{deal.customer?.name ?? '—'}</TableCell>
                    <TableCell className="text-muted-foreground max-w-[200px] truncate text-[13px]">
                      {deal.property?.title ?? '—'}
                    </TableCell>
                    <TableCell>
                      <span className="text-[13px] capitalize">{deal.deal_type}</span>
                      <p className="text-muted-foreground text-[11px]">
                        {deal.fee_type === 'percent' ? `${deal.fee_value}%` : 'Flat'}
                      </p>
                    </TableCell>
                    <TableCell className="text-muted-foreground max-w-[140px] truncate text-[13px]">
                      {deal.agent?.full_name ?? 'Unassigned'}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-[13px]">
                      {formatDate(deal.closed_on, 'd MMM yy')}
                    </TableCell>
                    <TableCell className="tabular text-right font-medium">
                      {formatCurrency(deal.fee_amount)}
                    </TableCell>
                    <TableCell>
                      {invoice ? (
                        <Link href={`/invoices?focus=${invoice.id}`} className="inline-flex flex-col gap-0.5">
                          <span className="text-[13px] font-medium underline-offset-4 hover:underline">
                            {invoice.invoice_number}
                          </span>
                          <InvoiceStatusBadge status={invoice.status} />
                        </Link>
                      ) : canManageMoney && deal.status !== 'cancelled' ? (
                        <Button
                          size="xs" variant="outline"
                          disabled={busyId === deal.id}
                          onClick={() => onRaiseInvoice(deal.id)}
                        >
                          {busyId === deal.id ? <Loader2 className="animate-spin" /> : <Receipt />}
                          Raise invoice
                        </Button>
                      ) : (
                        <span className="text-muted-foreground text-[13px]">Not raised</span>
                      )}
                    </TableCell>
                    <TableCell className={cn('tabular text-right font-medium',
                      outstanding > 0 ? 'text-danger-text' : 'text-muted-foreground')}>
                      {outstanding > 0 ? formatCurrency(outstanding) : invoice ? 'Nil' : '—'}
                    </TableCell>
                    <TableCell className="pr-2 text-right">
                      <RowActions label={`Actions for ${deal.deal_number}`} actions={actionsFor(deal)} />
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-4">
          {KANBAN_COLUMNS.map((status) => {
            const column = filtered.filter((d) => d.status === status)
            const columnFees = column.reduce((s, d) => s + Number(d.fee_amount), 0)
            return (
              <div key={status} className="flex min-w-0 flex-col">
                <div className="mb-2 flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <DealStatusBadge status={status} />
                    <span className="text-muted-foreground text-[12px]">{column.length}</span>
                  </div>
                  <span className="tabular text-muted-foreground text-[12px]">
                    {formatCurrency(columnFees)}
                  </span>
                </div>

                <div className="bg-muted scrollbar-thin flex max-h-[calc(100dvh-16rem)] flex-1 flex-col gap-2 overflow-y-auto rounded-lg p-2">
                  {column.length === 0 ? (
                    <p className="text-muted-foreground px-2 py-6 text-center text-[12px]">Nothing here</p>
                  ) : column.map((deal) => {
                    const outstanding = deal.invoices.reduce((s, i) => s + Number(i.balance_due), 0)
                    return (
                      <Card key={deal.id} className="p-3">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-[13px] font-medium">{deal.deal_number}</p>
                          <div className="flex items-center gap-1">
                            <span className="tabular text-[13px] font-semibold">
                              {formatCurrency(deal.fee_amount)}
                            </span>
                            <RowActions
                              label={`Actions for ${deal.deal_number}`}
                              actions={actionsFor(deal)}
                              className="-mr-1 size-6"
                            />
                          </div>
                        </div>
                        <p className="mt-1 truncate text-[13px]">{deal.customer?.name}</p>
                        <p className="text-muted-foreground mt-0.5 truncate text-[12px]">
                          {deal.property?.title ?? 'No property linked'}
                        </p>
                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <span className="text-muted-foreground text-[11px]">
                            {formatDate(deal.closed_on, 'd MMM')} · {deal.agent?.full_name?.split(' ')[0] ?? '—'}
                          </span>
                          {outstanding > 0 ? (
                            <span className="tabular text-[11px] font-medium text-danger-text">
                              {formatCurrency(outstanding)} due
                            </span>
                          ) : deal.invoices.length > 0 ? (
                            <span className="text-[11px] font-medium text-success-text">Settled</span>
                          ) : canManageMoney ? (
                            <Button
                              size="xs" variant="ghost" className="h-6"
                              disabled={busyId === deal.id}
                              onClick={() => onRaiseInvoice(deal.id)}
                            >
                              {busyId === deal.id ? <Loader2 className="animate-spin" /> : <FileText />}
                              Invoice
                            </Button>
                          ) : null}
                        </div>
                      </Card>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <DealFormDialog
        open={formOpen}
        onOpenChange={(o) => { setFormOpen(o); if (!o) setEditing(null) }}
        deal={editing}
        picks={picks}
        role={role}
        currentUserId={currentUserId}
        defaultWindow={defaultWindow}
      />
    </div>
  )
}
