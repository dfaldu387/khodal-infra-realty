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
import { saveProperty } from '@/app/actions/directory'
import {
  INDIAN_STATES, PROPERTY_STATUSES, PROPERTY_TYPES,
} from '@/lib/constants'
import type { Builder, Property } from '@khodal/db/types'

const NONE = '__none__'
type Row = Property & { builder: Pick<Builder, 'id' | 'name'> | null }

export function PropertyFormDialog({
  open, onOpenChange, builders, property,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  builders: { id: string; name: string }[]
  property: Row | null
}) {
  const router = useRouter()
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const blank = React.useMemo(() => ({
    title: '', code: '', builder_id: NONE,
    property_type: 'industrial', listing_type: 'rent', status: 'available',
    locality: '', city: '', state: 'Gujarat', pincode: '', address: '',
    area_sqft: '', bedrooms: '', price: '', monthly_rent: '',
    default_fee_type: NONE, default_fee_value: '', description: '',
  }), [])

  const [form, setForm] = React.useState(blank)

  React.useEffect(() => {
    if (!open) return
    setError(null)
    setForm(property
      ? {
          title: property.title,
          code: property.code ?? '',
          builder_id: property.builder_id ?? NONE,
          property_type: property.property_type,
          listing_type: property.listing_type,
          status: property.status,
          locality: property.locality ?? '',
          city: property.city ?? '',
          state: property.state ?? 'Gujarat',
          pincode: property.pincode ?? '',
          address: property.address ?? '',
          area_sqft: property.area_sqft ? String(property.area_sqft) : '',
          bedrooms: property.bedrooms ? String(property.bedrooms) : '',
          price: property.price ? String(property.price) : '',
          monthly_rent: property.monthly_rent ? String(property.monthly_rent) : '',
          default_fee_type: property.default_fee_type ?? NONE,
          default_fee_value: property.default_fee_value ? String(property.default_fee_value) : '',
          description: property.description ?? '',
        }
      : blank)
  }, [open, property, blank])

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)

    const result = await saveProperty({
      ...form,
      builder_id: form.builder_id === NONE ? '' : form.builder_id,
      default_fee_type: form.default_fee_type === NONE ? null : form.default_fee_type,
      default_fee_value: form.default_fee_value === '' ? null : Number(form.default_fee_value),
      area_sqft: form.area_sqft === '' ? null : Number(form.area_sqft),
      bedrooms: form.bedrooms === '' ? null : Number(form.bedrooms),
      price: form.price === '' ? null : Number(form.price),
      monthly_rent: form.monthly_rent === '' ? null : Number(form.monthly_rent),
    }, property?.id)

    setPending(false)
    if (!result.ok) { setError(result.error); return }

    toast.success(result.message ?? 'Saved.')
    onOpenChange(false)
    router.refresh()
  }

  const isRent = form.listing_type === 'rent'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{property ? 'Edit property' : 'New property'}</DialogTitle>
          <DialogDescription>
            The fee rule set here pre-fills any deal raised against this property.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="title">Title *</Label>
              <Input
                id="title" required value={form.title}
                onChange={(e) => set('title', e.target.value)}
                placeholder="Industrial shed — GIDC Morbi Highway"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="code">Reference code</Label>
              <Input id="code" value={form.code} onChange={(e) => set('code', e.target.value)} placeholder="KIR-P-014" />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="builder">Builder / owner</Label>
              <Select value={form.builder_id} onValueChange={(v) => set('builder_id', v)}>
                <SelectTrigger id="builder"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>None</SelectItem>
                  {builders.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ptype">Property type</Label>
              <Select value={form.property_type} onValueChange={(v) => set('property_type', v)}>
                <SelectTrigger id="ptype"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PROPERTY_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ltype">Listing</Label>
              <Select value={form.listing_type} onValueChange={(v) => set('listing_type', v)}>
                <SelectTrigger id="ltype"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="sale">For sale</SelectItem>
                  <SelectItem value="rent">For rent / lease</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="locality">Locality</Label>
              <Input id="locality" value={form.locality} onChange={(e) => set('locality', e.target.value)} placeholder="Aji GIDC" />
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
              <Input id="pincode" value={form.pincode} onChange={(e) => set('pincode', e.target.value)} placeholder="360003" />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="area">Area (sq ft)</Label>
              <Input id="area" type="number" min="0" className="tabular" value={form.area_sqft} onChange={(e) => set('area_sqft', e.target.value)} />
            </div>

            {isRent ? (
              <div className="space-y-1.5">
                <Label htmlFor="rent">Monthly rent</Label>
                <Input id="rent" type="number" min="0" className="tabular" value={form.monthly_rent} onChange={(e) => set('monthly_rent', e.target.value)} placeholder="50000" />
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="price">Asking price</Label>
                <Input id="price" type="number" min="0" className="tabular" value={form.price} onChange={(e) => set('price', e.target.value)} placeholder="2500000" />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="status">Status</Label>
              <Select value={form.status} onValueChange={(v) => set('status', v)}>
                <SelectTrigger id="status"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PROPERTY_STATUSES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="feeType">Fee rule</Label>
              <Select value={form.default_fee_type} onValueChange={(v) => set('default_fee_type', v)}>
                <SelectTrigger id="feeType"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Use agency default</SelectItem>
                  <SelectItem value="percent">Percentage</SelectItem>
                  <SelectItem value="flat">Flat amount</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {form.default_fee_type !== NONE && (
              <div className="space-y-1.5">
                <Label htmlFor="feeValue">
                  {form.default_fee_type === 'percent' ? 'Fee %' : 'Flat fee'}
                </Label>
                <Input
                  id="feeValue" type="number" min="0" step="0.01" className="tabular"
                  value={form.default_fee_value}
                  onChange={(e) => set('default_fee_value', e.target.value)}
                  placeholder={form.default_fee_type === 'percent' ? '50' : '25000'}
                />
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="description">Description</Label>
            <Textarea id="description" rows={2} value={form.description} onChange={(e) => set('description', e.target.value)} />
          </div>

          {error && (
            <p className="rounded-md border border-danger-line bg-danger-soft px-3 py-2 text-[13px] text-danger-text">{error}</p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>Cancel</Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              {property ? 'Save changes' : 'Add property'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
