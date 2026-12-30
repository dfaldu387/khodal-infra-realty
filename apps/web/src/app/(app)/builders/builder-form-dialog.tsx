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
import { saveBuilder } from '@/app/actions/directory'
import { FEE_TYPES, INDIAN_STATES } from '@/lib/constants'
import type { Builder } from '@khodal/db/types'

export function BuilderFormDialog({
  open, onOpenChange, builder,
}: { open: boolean; onOpenChange: (open: boolean) => void; builder: Builder | null }) {
  const router = useRouter()
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const blank = React.useMemo(() => ({
    name: '', contact_person: '', phone: '', email: '', city: '', state: 'Gujarat',
    address: '', website: '', rera_number: '',
    default_fee_type: 'percent', default_fee_value: '2', notes: '',
  }), [])

  const [form, setForm] = React.useState(blank)

  React.useEffect(() => {
    if (!open) return
    setError(null)
    setForm(builder
      ? {
          name: builder.name,
          contact_person: builder.contact_person ?? '',
          phone: builder.phone ?? '',
          email: builder.email ?? '',
          city: builder.city ?? '',
          state: builder.state ?? 'Gujarat',
          address: builder.address ?? '',
          website: builder.website ?? '',
          rera_number: builder.rera_number ?? '',
          default_fee_type: builder.default_fee_type,
          default_fee_value: String(builder.default_fee_value),
          notes: builder.notes ?? '',
        }
      : blank)
  }, [open, builder, blank])

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)

    const result = await saveBuilder(form, builder?.id)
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
          <DialogTitle>{builder ? 'Edit builder' : 'New builder'}</DialogTitle>
          <DialogDescription>The default fee rule pre-fills deals on this builder&rsquo;s stock.</DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="name">Name *</Label>
            <Input id="name" required value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Khodal Developers" />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="contact">Contact person</Label>
              <Input id="contact" value={form.contact_person} onChange={(e) => set('contact_person', e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="phone">Phone</Label>
              <Input id="phone" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="9876543210" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rera">RERA number</Label>
              <Input id="rera" value={form.rera_number} onChange={(e) => set('rera_number', e.target.value)} />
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
              <Label htmlFor="feeType">Default fee basis</Label>
              <Select value={form.default_fee_type} onValueChange={(v) => set('default_fee_type', v)}>
                <SelectTrigger id="feeType"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {FEE_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="feeValue">
                {form.default_fee_type === 'percent' ? 'Fee %' : 'Flat fee'}
              </Label>
              <Input
                id="feeValue" type="number" min="0" step="0.01" className="tabular"
                value={form.default_fee_value} onChange={(e) => set('default_fee_value', e.target.value)}
              />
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
              {builder ? 'Save changes' : 'Add builder'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
