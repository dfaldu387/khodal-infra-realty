'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@khodal/ui/dialog'
import { Button } from '@khodal/ui/button'
import { Input } from '@khodal/ui/input'
import { Label } from '@khodal/ui/label'
import { Textarea } from '@khodal/ui/textarea'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@khodal/ui/select'
import { createDeal, updateDeal } from '@/app/actions/deals'
import { previewFee } from '@/lib/fee'
import { formatCurrency, todayISO } from '@/lib/format'
import { DEAL_TYPES, FEE_TYPES } from '@/lib/constants'
import type { DealType, DealWithRelations, FeeType, UserRole } from '@khodal/db/types'

export interface PickLists {
  customers: { id: string; name: string; company_name: string | null; customer_type: string }[]
  properties: {
    id: string; title: string; city: string | null; listing_type: string
    monthly_rent: number | null; price: number | null; builder_id: string | null
    default_fee_type: string | null; default_fee_value: number | null
  }[]
  builders: { id: string; name: string; default_fee_type: string; default_fee_value: number }[]
  agents: { id: string; full_name: string; role: string }[]
}

const NONE = '__none__'

export function DealFormDialog({
  open, onOpenChange, picks, role, currentUserId, defaultWindow, deal = null,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  picks: PickLists
  role: UserRole
  currentUserId: string
  defaultWindow: number
  /** Pass a deal to edit it; omit to create a new one. */
  deal?: DealWithRelations | null
}) {
  const isEdit = !!deal
  const router = useRouter()
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const blank = React.useMemo(() => ({
    customer_id: '',
    property_id: NONE,
    builder_id: NONE,
    assigned_agent_id: currentUserId,
    deal_type: 'rent' as DealType,
    deal_value: '',
    agreed_rent: '',
    lease_months: '',
    fee_type: 'percent' as FeeType,
    fee_value: '50',
    payment_window_days: String(defaultWindow),
    closed_on: todayISO(),
    notes: '',
  }), [currentUserId, defaultWindow])

  const [form, setForm] = React.useState(blank)

  // Re-seed on every open, so a cancelled edit never leaks into the next one.
  React.useEffect(() => {
    if (!open) return
    setError(null)
    setForm(deal
      ? {
          customer_id: deal.customer_id,
          property_id: deal.property_id ?? NONE,
          builder_id: deal.builder_id ?? NONE,
          assigned_agent_id: deal.assigned_agent_id ?? NONE,
          deal_type: deal.deal_type,
          deal_value: deal.deal_value === null ? '' : String(deal.deal_value),
          agreed_rent: deal.agreed_rent === null ? '' : String(deal.agreed_rent),
          lease_months: deal.lease_months === null ? '' : String(deal.lease_months),
          fee_type: deal.fee_type,
          fee_value: String(deal.fee_value),
          payment_window_days: String(deal.payment_window_days),
          closed_on: deal.closed_on,
          notes: deal.notes ?? '',
        }
      : blank)
  }, [open, deal, blank])

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  // Picking a property pre-fills its economics — the brokerage default,
  // the rent or the asking price, and the builder behind it.
  function onPropertyChange(propertyId: string) {
    set('property_id', propertyId)
    if (propertyId === NONE) return

    const property = picks.properties.find((p) => p.id === propertyId)
    if (!property) return

    const isRent = property.listing_type === 'rent'
    const builder = property.builder_id
      ? picks.builders.find((b) => b.id === property.builder_id)
      : undefined

    setForm((f) => ({
      ...f,
      property_id: propertyId,
      builder_id: property.builder_id ?? NONE,
      deal_type: isRent ? 'rent' : 'sale',
      agreed_rent: isRent && property.monthly_rent ? String(property.monthly_rent) : f.agreed_rent,
      deal_value: !isRent && property.price ? String(property.price) : f.deal_value,
      fee_type: (property.default_fee_type ?? builder?.default_fee_type ?? f.fee_type) as FeeType,
      fee_value: String(property.default_fee_value ?? builder?.default_fee_value ?? f.fee_value),
    }))
  }

  const fee = previewFee({
    deal_type: form.deal_type,
    fee_type: form.fee_type,
    fee_value: Number(form.fee_value) || 0,
    deal_value: Number(form.deal_value) || 0,
    agreed_rent: Number(form.agreed_rent) || 0,
  })

  const dueDate = React.useMemo(() => {
    const d = new Date(`${form.closed_on}T00:00:00`)
    d.setDate(d.getDate() + (Number(form.payment_window_days) || 0))
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  }, [form.closed_on, form.payment_window_days])

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)

    const payload = {
      ...form,
      property_id: form.property_id === NONE ? '' : form.property_id,
      builder_id: form.builder_id === NONE ? '' : form.builder_id,
      assigned_agent_id: form.assigned_agent_id === NONE ? '' : form.assigned_agent_id,
      deal_value: form.deal_value === '' ? null : Number(form.deal_value),
      agreed_rent: form.agreed_rent === '' ? null : Number(form.agreed_rent),
      lease_months: form.lease_months === '' ? null : Number(form.lease_months),
      fee_amount: fee,
    }

    const result = deal
      ? await updateDeal(deal.id, payload)
      : await createDeal(payload)

    setPending(false)

    if (!result.ok) {
      setError(result.error)
      return
    }

    toast.success(result.message ?? (isEdit ? 'Deal updated.' : 'Deal created.'))
    onOpenChange(false)
    router.refresh()
  }

  const isRent = form.deal_type === 'rent'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Edit deal ${deal.deal_number}` : 'New deal'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'Changing the fee here does not touch an invoice already raised — reissue it if the amount must change.'
              : 'Record a closed transaction and the fee it earns. The invoice can follow in one click.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="customer">Customer *</Label>
              <Select value={form.customer_id} onValueChange={(v) => set('customer_id', v)} required>
                <SelectTrigger id="customer"><SelectValue placeholder="Who pays the fee?" /></SelectTrigger>
                <SelectContent>
                  {picks.customers.length === 0 && (
                    <div className="text-muted-foreground px-2 py-3 text-[13px]">Add a customer first.</div>
                  )}
                  {picks.customers.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.company_name ? `${c.name} · ${c.company_name}` : c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="property">Property</Label>
              <Select value={form.property_id} onValueChange={onPropertyChange}>
                <SelectTrigger id="property"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>No property linked</SelectItem>
                  {picks.properties.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.title}{p.city ? ` · ${p.city}` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="builder">Builder</Label>
              <Select value={form.builder_id} onValueChange={(v) => set('builder_id', v)}>
                <SelectTrigger id="builder"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>None</SelectItem>
                  {picks.builders.map((b) => (
                    <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="agent">Assigned agent</Label>
              <Select
                value={form.assigned_agent_id}
                onValueChange={(v) => set('assigned_agent_id', v)}
                disabled={role === 'agent'}
              >
                <SelectTrigger id="agent"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {picks.agents.map((a) => (
                    <SelectItem key={a.id} value={a.id}>{a.full_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {role === 'agent' && (
                <p className="text-muted-foreground text-[12px]">Agents file deals under their own name.</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dealType">Deal type *</Label>
              <Select value={form.deal_type} onValueChange={(v) => set('deal_type', v as DealType)}>
                <SelectTrigger id="dealType"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {DEAL_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            {isRent ? (
              <div className="space-y-1.5">
                <Label htmlFor="rent">Agreed monthly rent *</Label>
                <Input
                  id="rent" type="number" min="0" step="1" className="tabular"
                  value={form.agreed_rent} onChange={(e) => set('agreed_rent', e.target.value)}
                  placeholder="50000"
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="value">Deal value *</Label>
                <Input
                  id="value" type="number" min="0" step="1" className="tabular"
                  value={form.deal_value} onChange={(e) => set('deal_value', e.target.value)}
                  placeholder="2500000"
                />
              </div>
            )}

            {isRent && (
              <div className="space-y-1.5">
                <Label htmlFor="lease">Lease months</Label>
                <Input
                  id="lease" type="number" min="0" max="600" className="tabular"
                  value={form.lease_months} onChange={(e) => set('lease_months', e.target.value)}
                  placeholder="11"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="feeType">Fee basis</Label>
              <Select value={form.fee_type} onValueChange={(v) => set('fee_type', v as FeeType)}>
                <SelectTrigger id="feeType"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {FEE_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="feeValue">
                {form.fee_type === 'percent'
                  ? `Fee % of ${isRent ? 'agreed rent' : 'deal value'}`
                  : 'Flat fee amount'}
              </Label>
              <Input
                id="feeValue" type="number" min="0" step="0.01" className="tabular"
                value={form.fee_value} onChange={(e) => set('fee_value', e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="closedOn">Closed on</Label>
              <Input
                id="closedOn" type="date" value={form.closed_on}
                onChange={(e) => set('closed_on', e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="window">Payment window (days)</Label>
              <Input
                id="window" type="number" min="0" max="365" className="tabular"
                value={form.payment_window_days}
                onChange={(e) => set('payment_window_days', e.target.value)}
              />
            </div>
          </div>

          {/* live fee preview — the number the client will be invoiced */}
          <div className="bg-muted flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3">
            <div>
              <p className="text-muted-foreground text-[12px]">Agency fee</p>
              <p className="tabular text-xl font-semibold">{formatCurrency(fee, true)}</p>
            </div>
            <div className="text-right">
              <p className="text-muted-foreground text-[12px]">Payable by</p>
              <p className="text-[13px] font-medium">{dueDate}</p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="notes">Notes</Label>
            <Textarea
              id="notes" rows={2} value={form.notes}
              onChange={(e) => set('notes', e.target.value)}
              placeholder="Anything the accounts team should know."
            />
          </div>

          {error && (
            <p className="rounded-md border border-danger-line bg-danger-soft px-3 py-2 text-[13px] text-danger-text">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !form.customer_id || fee <= 0}>
              {pending && <Loader2 className="animate-spin" />}
              {isEdit ? 'Save changes' : 'Create deal'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
