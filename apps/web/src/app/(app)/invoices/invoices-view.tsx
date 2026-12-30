'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  BellOff, BellRing, Download, FileText, Loader2, Search, Send, Trash2, X,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@khodal/ui/button'
import { Input } from '@khodal/ui/input'
import { Badge } from '@khodal/ui/badge'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@khodal/ui/table'
import {
  Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle,
} from '@khodal/ui/sheet'
import { Separator } from '@khodal/ui/separator'
import { EmptyState } from '@/components/empty-state'
import { InvoiceStatusBadge } from '@/components/status-badge'
import { MarkAsPaidDialog } from './mark-as-paid-dialog'
import { cancelInvoice, sendReminderNow, setRemindersPaused, voidPayment } from '@/app/actions/invoices'
import { FilterBar } from '@/components/filters/filter-bar'
import { useFilters, useMultiValue, toggleInList } from '@/components/filters/use-filters'
import {
  withinDateRange, withinNumberRange, type ActivePill, type FilterDef,
} from '@/components/filters/types'
import { formatCurrency, formatDate, formatDateTime, dueLabel } from '@/lib/format'
import { INVOICE_STATUS_META, INVOICE_STATUSES } from '@/lib/constants'
import { cn } from '@khodal/ui/utils'
import type { InvoiceStatus, InvoiceWithRelations } from '@khodal/db/types'

const OPEN: InvoiceStatus[] = ['pending', 'due_soon', 'overdue', 'partially_paid']

const FILTER_KEYS = ['q', 'status', 'due', 'issued', 'amount', 'balance', 'customer', 'paused']

export function InvoicesView({
  invoices, canManage, focusId,
}: { invoices: InvoiceWithRelations[]; canManage: boolean; focusId?: string }) {
  const router = useRouter()
  const { values, set, reset, activeCount } = useFilters(FILTER_KEYS)
  const query = values.q ?? ''
  const statuses = useMultiValue(values.status)
  const [openId, setOpenId] = React.useState<string | null>(focusId ?? null)
  const [payFor, setPayFor] = React.useState<InvoiceWithRelations | null>(null)
  const [busy, setBusy] = React.useState<string | null>(null)

  // Status counts are computed before the status filter is applied, so the
  // chips keep showing how many there are rather than collapsing to 0.
  const preStatus = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    return invoices.filter((inv) => {
      if (values.customer && inv.customer?.id !== values.customer) return false
      if (values.paused === 'yes' && !inv.reminders_paused) return false
      if (values.paused === 'no' && inv.reminders_paused) return false
      if (!withinDateRange(inv.due_date, values.due)) return false
      if (!withinDateRange(inv.issue_date, values.issued)) return false
      if (!withinNumberRange(Number(inv.total_amount), values.amount)) return false
      if (!withinNumberRange(Number(inv.balance_due), values.balance)) return false
      if (!q) return true
      return [
        inv.invoice_number, inv.customer?.name, inv.customer?.company_name,
        inv.deal?.property?.title, inv.deal?.deal_number,
      ].some((v) => v?.toLowerCase().includes(q))
    })
  }, [invoices, query, values.customer, values.paused, values.due, values.issued, values.amount, values.balance])

  const filtered = React.useMemo(() => {
    if (statuses.length === 0) return preStatus
    const wantsOpen = statuses.includes('open')
    return preStatus.filter((inv) =>
      (wantsOpen && OPEN.includes(inv.status)) || statuses.includes(inv.status))
  }, [preStatus, statuses])

  const chips = React.useMemo(() => [
    {
      value: 'open',
      label: 'Open dues',
      dot: 'bg-warning-text',
      count: preStatus.filter((i) => OPEN.includes(i.status)).length,
    },
    ...INVOICE_STATUSES.map((s) => ({
      value: s.value,
      label: s.label,
      dot: INVOICE_STATUS_META[s.value].dot,
      count: preStatus.filter((i) => i.status === s.value).length,
    })),
  ], [preStatus])

  const customerOptions = React.useMemo(() => {
    const seen = new Map<string, string>()
    for (const inv of invoices) {
      if (inv.customer?.id) {
        seen.set(inv.customer.id, inv.customer.company_name || inv.customer.name)
      }
    }
    return [...seen].map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label))
  }, [invoices])

  const defs: FilterDef[] = React.useMemo(() => [
    { id: 'customer', type: 'select', label: 'Customer', options: customerOptions, placeholder: 'Any customer' },
    { id: 'due', type: 'date-range', label: 'Due date' },
    { id: 'issued', type: 'date-range', label: 'Issue date' },
    { id: 'amount', type: 'number-range', label: 'Invoice total', prefix: '₹', step: 1000 },
    { id: 'balance', type: 'number-range', label: 'Balance due', prefix: '₹', step: 1000 },
    {
      id: 'paused',
      type: 'select',
      label: 'Reminders',
      placeholder: 'Any',
      options: [{ value: 'no', label: 'Active' }, { value: 'yes', label: 'Paused' }],
    },
  ], [customerOptions])

  const pills: ActivePill[] = React.useMemo(() => {
    const out: ActivePill[] = []
    const add = (id: string, label: string, value: string) =>
      out.push({ id, label, value, onRemove: () => set(id, undefined) })

    if (values.customer) {
      add('customer', 'Customer',
        customerOptions.find((c) => c.value === values.customer)?.label ?? 'Selected')
    }
    if (values.due) add('due', 'Due', values.due.replace('..', ' → ') || 'Any')
    if (values.issued) add('issued', 'Issued', values.issued.replace('..', ' → '))
    if (values.amount) add('amount', 'Total', `₹ ${values.amount.replace('..', ' – ')}`)
    if (values.balance) add('balance', 'Balance', `₹ ${values.balance.replace('..', ' – ')}`)
    if (values.paused) add('paused', 'Reminders', values.paused === 'yes' ? 'Paused' : 'Active')
    return out
  }, [values, customerOptions, set])

  const totals = React.useMemo(() => ({
    billed: filtered.reduce((s, i) => s + Number(i.total_amount), 0),
    due: filtered.reduce((s, i) => s + Number(i.balance_due), 0),
  }), [filtered])

  const active = invoices.find((i) => i.id === openId) ?? null

  async function withBusy(key: string, fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) {
    setBusy(key)
    const result = await fn()
    setBusy(null)
    if (result.ok) {
      toast.success(result.message ?? 'Done.')
      router.refresh()
    } else {
      toast.error(result.error ?? 'That did not work.')
    }
  }

  return (
    <div className="p-6">
      <FilterBar
        search={query}
        onSearch={(v) => set('q', v || undefined)}
        searchPlaceholder="Invoice no., customer, property, deal…"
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
            <span className="tabular">{invoices.length}</span>
            {' · billed '}
            <span className="tabular text-foreground font-medium">{formatCurrency(totals.billed)}</span>
            {' · due '}
            <span className="tabular text-danger-text font-medium">{formatCurrency(totals.due)}</span>
          </span>
        }
      />

      {/* ------------------------------------------------------- table */}
      <div className="bg-card overflow-hidden rounded-xl border">
        {filtered.length === 0 ? (
          <EmptyState
            icon={FileText}
            title={invoices.length === 0 ? 'No invoices yet' : 'Nothing matches those filters'}
            description={
              invoices.length === 0
                ? 'Close a deal and raise its invoice — the number, due date and reminders set themselves.'
                : 'Try a different status or clear the search.'
            }
            action={invoices.length === 0
              ? <Button asChild size="sm"><Link href="/deals">Go to deals</Link></Button>
              : <Button size="sm" variant="outline" onClick={reset}>Clear filters</Button>}
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted">
                <TableHead className="pl-4">Invoice</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Property</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Due</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Received</TableHead>
                <TableHead className="pr-4 text-right">Balance</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((inv) => (
                <TableRow
                  key={inv.id}
                  onClick={() => setOpenId(inv.id)}
                  className="cursor-pointer"
                >
                  <TableCell className="pl-4 font-medium">
                    <div className="flex items-center gap-1.5">
                      {inv.invoice_number}
                      {inv.reminders_paused && (
                        <BellOff className="text-muted-foreground size-3" aria-label="Reminders paused" />
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="max-w-[200px] truncate">
                    {inv.customer?.company_name || inv.customer?.name || '—'}
                  </TableCell>
                  <TableCell className="text-muted-foreground max-w-[220px] truncate text-[13px]">
                    {inv.deal?.property?.title ?? '—'}
                  </TableCell>
                  <TableCell><InvoiceStatusBadge status={inv.status} /></TableCell>
                  <TableCell>
                    <span className={cn('text-[13px]',
                      inv.status === 'overdue' ? 'font-medium text-danger-text' : 'text-muted-foreground')}>
                      {inv.balance_due > 0 ? dueLabel(inv.due_date) : formatDate(inv.due_date, 'd MMM yy')}
                    </span>
                  </TableCell>
                  <TableCell className="tabular text-right">{formatCurrency(inv.total_amount)}</TableCell>
                  <TableCell className="tabular text-right text-success-text">
                    {inv.amount_paid > 0 ? formatCurrency(inv.amount_paid) : '—'}
                  </TableCell>
                  <TableCell className={cn('tabular pr-4 text-right font-medium',
                    inv.balance_due > 0 ? 'text-danger-text' : 'text-muted-foreground')}>
                    {inv.balance_due > 0 ? formatCurrency(inv.balance_due) : 'Nil'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {/* ------------------------------------------------ detail drawer */}
      <Sheet open={!!active} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent className="sm:max-w-xl">
          {active && (
            <>
              <SheetHeader>
                <div className="flex items-start justify-between gap-3 pr-8">
                  <div>
                    <SheetTitle>{active.invoice_number}</SheetTitle>
                    <p className="text-muted-foreground mt-0.5 text-[13px]">
                      {active.customer?.company_name || active.customer?.name}
                      {active.deal?.deal_number ? ` · deal ${active.deal.deal_number}` : ''}
                    </p>
                  </div>
                  <InvoiceStatusBadge status={active.status} />
                </div>
              </SheetHeader>

              <SheetBody className="space-y-6">
                {/* money summary */}
                <div className="grid grid-cols-3 gap-3">
                  <Figure label="Invoice total" value={formatCurrency(active.total_amount, true)} />
                  <Figure label="Received" value={formatCurrency(active.amount_paid, true)} tone="positive" />
                  <Figure
                    label="Balance due"
                    value={active.balance_due > 0 ? formatCurrency(active.balance_due, true) : 'Nil'}
                    tone={active.balance_due > 0 ? 'danger' : 'positive'}
                  />
                </div>

                {active.balance_due === 0 && (
                  <div className="rounded-lg border border-success-line bg-success-soft px-3 py-2.5">
                    <p className="text-[13px] font-medium text-success-text">
                      Settled in full{active.settled_at ? ` on ${formatDate(active.settled_at.slice(0, 10))}` : ''}.
                      Dues are zero and reminders have stopped.
                    </p>
                  </div>
                )}

                <Separator />

                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-[13px]">
                  <Field label="Issued" value={formatDate(active.issue_date)} />
                  <Field label="Due" value={`${formatDate(active.due_date)} · ${dueLabel(active.due_date)}`} />
                  <Field label="Property" value={active.deal?.property?.title ?? '—'} />
                  <Field
                    label="Fee basis"
                    value={active.deal
                      ? active.deal.fee_type === 'percent'
                        ? `${active.deal.fee_value}% of ${active.deal.deal_type === 'rent' ? 'agreed rent' : 'deal value'}`
                        : 'Flat fee'
                      : '—'}
                  />
                  <Field label="Subtotal" value={formatCurrency(active.subtotal, true)} />
                  <Field
                    label="Tax"
                    value={active.tax_rate > 0 ? `${active.tax_rate}% · ${formatCurrency(active.tax_amount, true)}` : 'None'}
                  />
                </dl>

                {active.description && (
                  <div>
                    <p className="text-muted-foreground mb-1 text-[12px] font-medium">Description</p>
                    <p className="text-[13px]">{active.description}</p>
                  </div>
                )}

                <Separator />

                {/* payments */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-[13px] font-medium">
                      Payments{active.payments.length > 0 ? ` (${active.payments.length})` : ''}
                    </p>
                    {canManage && active.balance_due > 0 && active.status !== 'cancelled' && (
                      <Button size="xs" onClick={() => setPayFor(active)}>Mark as paid</Button>
                    )}
                  </div>

                  {active.payments.length === 0 ? (
                    <p className="text-muted-foreground text-[13px]">Nothing received yet.</p>
                  ) : (
                    <ul className="divide-y rounded-lg border">
                      {[...active.payments]
                        .sort((a, b) => b.paid_on.localeCompare(a.paid_on))
                        .map((p) => (
                          <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2">
                            <div className="min-w-0">
                              <p className="tabular text-[13px] font-medium text-success-text">
                                +{formatCurrency(p.amount, true)}
                              </p>
                              <p className="text-muted-foreground truncate text-[12px]">
                                {formatDate(p.paid_on)} · <span className="uppercase">{p.method}</span>
                                {p.reference ? ` · ${p.reference}` : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-1">
                              {p.receipt_url && (
                                <Button asChild size="xs" variant="ghost">
                                  <a href={p.receipt_url} target="_blank" rel="noreferrer">Receipt</a>
                                </Button>
                              )}
                              {canManage && (
                                <Button
                                  size="icon-sm" variant="ghost"
                                  disabled={busy === `void-${p.id}`}
                                  onClick={() => withBusy(`void-${p.id}`, () => voidPayment(p.id))}
                                  aria-label="Void payment"
                                >
                                  {busy === `void-${p.id}`
                                    ? <Loader2 className="animate-spin" />
                                    : <Trash2 className="text-muted-foreground size-3.5" />}
                                </Button>
                              )}
                            </div>
                          </li>
                        ))}
                    </ul>
                  )}
                </div>

                {canManage && active.balance_due > 0 && (
                  <>
                    <Separator />
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm" variant="outline"
                        disabled={busy === 'remind'}
                        onClick={() => withBusy('remind', () => sendReminderNow(active.id))}
                      >
                        {busy === 'remind' ? <Loader2 className="animate-spin" /> : <Send />}
                        Send reminder now
                      </Button>
                      <Button
                        size="sm" variant="outline"
                        disabled={busy === 'pause'}
                        onClick={() => withBusy('pause', () => setRemindersPaused(active.id, !active.reminders_paused))}
                      >
                        {active.reminders_paused ? <BellRing /> : <BellOff />}
                        {active.reminders_paused ? 'Resume reminders' : 'Pause reminders'}
                      </Button>
                      {active.amount_paid === 0 && active.status !== 'cancelled' && (
                        <Button
                          size="sm" variant="ghost" className="text-destructive"
                          disabled={busy === 'cancel'}
                          onClick={() => withBusy('cancel', () => cancelInvoice(active.id))}
                        >
                          <X /> Cancel invoice
                        </Button>
                      )}
                    </div>
                    {active.reminders_paused && (
                      <p className="text-muted-foreground text-[12px]">
                        Automatic reminders are paused for this invoice. Manual sends still work.
                      </p>
                    )}
                  </>
                )}
              </SheetBody>

              <SheetFooter>
                <Button asChild variant="outline" className="flex-1">
                  <a href={`/api/invoices/${active.id}/pdf?inline=1`} target="_blank" rel="noreferrer">
                    <FileText /> View PDF
                  </a>
                </Button>
                <Button asChild className="flex-1">
                  <a href={`/api/invoices/${active.id}/pdf`} download>
                    <Download /> Download PDF
                  </a>
                </Button>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>

      {payFor && (
        <MarkAsPaidDialog
          invoice={payFor}
          open={!!payFor}
          onOpenChange={(o) => !o && setPayFor(null)}
        />
      )}
    </div>
  )
}

function Figure({ label, value, tone = 'neutral' }: {
  label: string; value: string; tone?: 'neutral' | 'positive' | 'danger'
}) {
  return (
    <div className="rounded-lg border px-3 py-2.5">
      <p className="text-muted-foreground text-[11px] font-medium">{label}</p>
      <p className={cn('tabular mt-1 text-[15px] font-semibold',
        tone === 'positive' && 'text-success-text',
        tone === 'danger' && 'text-danger-text')}>
        {value}
      </p>
    </div>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground text-[12px]">{label}</dt>
      <dd className="mt-0.5 font-medium">{value}</dd>
    </div>
  )
}
