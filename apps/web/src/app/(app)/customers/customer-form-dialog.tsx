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
import { saveCustomer } from '@/app/actions/directory'
import { CUSTOMER_TYPES, INDIAN_STATES } from '@/lib/constants'
import type { Customer } from '@khodal/db/types'

export function CustomerFormDialog({
  open, onOpenChange, customer,
}: { open: boolean; onOpenChange: (open: boolean) => void; customer: Customer | null }) {
  const router = useRouter()
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const blank = React.useMemo(() => ({
    name: '', company_name: '', customer_type: 'tenant', phone: '', alt_phone: '',
    email: '', gstin: '', address: '', city: '', state: 'Gujarat', pincode: '', notes: '',
  }), [])

  const [form, setForm] = React.useState(blank)

  React.useEffect(() => {
    if (!open) return
    setError(null)
    setForm(customer
      ? {
          name: customer.name,
          company_name: customer.company_name ?? '',
          customer_type: customer.customer_type,
          phone: customer.phone ?? '',
          alt_phone: customer.alt_phone ?? '',
          email: customer.email ?? '',
          gstin: customer.gstin ?? '',
          address: customer.address ?? '',
          city: customer.city ?? '',
          state: customer.state ?? 'Gujarat',
          pincode: customer.pincode ?? '',
          notes: customer.notes ?? '',
        }
      : blank)
  }, [open, customer, blank])

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)

    const result = await saveCustomer(form, customer?.id)
    setPending(false)
    if (!result.ok) { setError(result.error); return }

    toast.success(result.message ?? 'Saved.')
    onOpenChange(false)
    router.refresh()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{customer ? 'Edit customer' : 'New customer'}</DialogTitle>
          <DialogDescription>
            An email address is what lets the reminder job chase this customer for you.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="name">Name *</Label>
              <Input id="name" required value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Mr. Amitbhai Dal" />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="company">Company</Label>
              <Input id="company" value={form.company_name} onChange={(e) => set('company_name', e.target.value)} placeholder="Chandni Machines Ltd." />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ctype">Type</Label>
              <Select value={form.customer_type} onValueChange={(v) => set('customer_type', v)}>
                <SelectTrigger id="ctype"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CUSTOMER_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="phone">Phone</Label>
              <Input id="phone" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="9879941174" />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="altPhone">Alternate phone</Label>
              <Input id="altPhone" value={form.alt_phone} onChange={(e) => set('alt_phone', e.target.value)} />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="accounts@company.in" />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="gstin">GSTIN</Label>
              <Input id="gstin" value={form.gstin} onChange={(e) => set('gstin', e.target.value)} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="city">City</Label>
              <Input id="city" value={form.city} onChange={(e) => set('city', e.target.value)} placeholder="Rajkot" />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="state">State</Label>
              <Select value={form.state} onValueChange={(v) => set('state', v)}>
                <SelectTrigger id="state"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {INDIAN_STATES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pincode">Pincode</Label>
              <Input id="pincode" value={form.pincode} onChange={(e) => set('pincode', e.target.value)} />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="address">Address</Label>
              <Textarea id="address" rows={2} value={form.address} onChange={(e) => set('address', e.target.value)} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="notes">Notes</Label>
            <Textarea id="notes" rows={2} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
          </div>

          {error && <p className="rounded-md border border-danger-line bg-danger-soft px-3 py-2 text-[13px] text-danger-text">{error}</p>}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>Cancel</Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              {customer ? 'Save changes' : 'Add customer'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
