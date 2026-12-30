'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@khodal/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@khodal/ui/card'
import { Input } from '@khodal/ui/input'
import { Label } from '@khodal/ui/label'
import { Textarea } from '@khodal/ui/textarea'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@khodal/ui/select'
import { updateOrganization } from '@/app/actions/settings'
import { INDIAN_STATES } from '@/lib/constants'
import type { Organization } from '@khodal/db/types'

export function SettingsForm({ organization }: { organization: Organization }) {
  const router = useRouter()
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const [form, setForm] = React.useState({
    name: organization.name,
    legal_name: organization.legal_name ?? '',
    tagline: organization.tagline ?? '',
    logo_url: organization.logo_url ?? '',
    email: organization.email ?? '',
    phone: organization.phone ?? '',
    website: organization.website ?? '',
    address_line1: organization.address_line1 ?? '',
    address_line2: organization.address_line2 ?? '',
    city: organization.city ?? '',
    state: organization.state ?? 'Gujarat',
    pincode: organization.pincode ?? '',
    gstin: organization.gstin ?? '',
    pan: organization.pan ?? '',
    bank_name: organization.bank_name ?? '',
    bank_account_name: organization.bank_account_name ?? '',
    bank_account_no: organization.bank_account_no ?? '',
    bank_ifsc: organization.bank_ifsc ?? '',
    invoice_prefix: organization.invoice_prefix,
    default_payment_window_days: String(organization.default_payment_window_days),
    default_tax_rate: String(organization.default_tax_rate),
    invoice_terms: organization.invoice_terms ?? '',
    signatory_name: organization.signatory_name ?? '',
    signatory_title: organization.signatory_title ?? '',
  })

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)

    const result = await updateOrganization({
      ...form,
      default_payment_window_days: Number(form.default_payment_window_days),
      default_tax_rate: Number(form.default_tax_rate),
    })

    setPending(false)
    if (!result.ok) { setError(result.error); toast.error(result.error); return }

    toast.success(result.message ?? 'Saved.')
    router.refresh()
  }

  return (
    <form onSubmit={onSubmit} className="max-w-4xl space-y-5 p-6">
      <Card>
        <CardHeader className="pb-0"><CardTitle>Agency identity</CardTitle></CardHeader>
        <CardContent className="grid gap-4 pt-4 sm:grid-cols-2">
          <Field id="name" label="Display name *" value={form.name} onChange={(v) => set('name', v)} required />
          <Field id="legal_name" label="Legal name" value={form.legal_name} onChange={(v) => set('legal_name', v)} placeholder="Khodal Infra & Realty" />
          <Field id="tagline" label="Tagline" value={form.tagline} onChange={(v) => set('tagline', v)} placeholder="Your Trusted Real Estate Partner" />
          <Field id="logo_url" label="Logo URL" value={form.logo_url} onChange={(v) => set('logo_url', v)} hint="PNG or JPEG. Printed on invoice PDFs and emails." />
          <Field id="email" label="Email" type="email" value={form.email} onChange={(v) => set('email', v)} />
          <Field id="phone" label="Phone" value={form.phone} onChange={(v) => set('phone', v)} />
          <Field id="website" label="Website" value={form.website} onChange={(v) => set('website', v)} />
          <Field id="gstin" label="GSTIN" value={form.gstin} onChange={(v) => set('gstin', v)} />
          <Field id="pan" label="PAN" value={form.pan} onChange={(v) => set('pan', v)} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-0"><CardTitle>Registered address</CardTitle></CardHeader>
        <CardContent className="grid gap-4 pt-4 sm:grid-cols-2">
          <Field id="address_line1" label="Address line 1" value={form.address_line1} onChange={(v) => set('address_line1', v)} />
          <Field id="address_line2" label="Address line 2" value={form.address_line2} onChange={(v) => set('address_line2', v)} />
          <Field id="city" label="City" value={form.city} onChange={(v) => set('city', v)} />
          <div className="space-y-1.5">
            <Label htmlFor="state">State</Label>
            <Select value={form.state} onValueChange={(v) => set('state', v)}>
              <SelectTrigger id="state"><SelectValue /></SelectTrigger>
              <SelectContent>
                {INDIAN_STATES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Field id="pincode" label="Pincode" value={form.pincode} onChange={(v) => set('pincode', v)} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-0"><CardTitle>Invoicing defaults</CardTitle></CardHeader>
        <CardContent className="space-y-4 pt-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field
              id="invoice_prefix" label="Invoice prefix *" value={form.invoice_prefix}
              onChange={(v) => set('invoice_prefix', v)} required
              hint={`Next invoice: ${form.invoice_prefix}/${organization.invoice_next_number}`}
            />
            <Field
              id="window" label="Payment window (days) *" type="number"
              value={form.default_payment_window_days}
              onChange={(v) => set('default_payment_window_days', v)} required
              hint="Days from issue to due date."
            />
            <Field
              id="tax" label="Default GST %" type="number"
              value={form.default_tax_rate} onChange={(v) => set('default_tax_rate', v)}
              hint="Set 0 if you do not charge GST on brokerage."
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="signatory_name" label="Signatory name" value={form.signatory_name} onChange={(v) => set('signatory_name', v)} placeholder="Harsh Vekariya" />
            <Field id="signatory_title" label="Signatory title" value={form.signatory_title} onChange={(v) => set('signatory_title', v)} placeholder="Founder" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="invoice_terms">Terms &amp; conditions</Label>
            <Textarea
              id="invoice_terms" rows={7} value={form.invoice_terms}
              onChange={(e) => set('invoice_terms', e.target.value)}
              placeholder="One clause per line. Printed as bullets on every invoice PDF."
            />
            <p className="text-muted-foreground text-[12px]">
              One clause per line. Leave blank to use the standard brokerage terms.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-0"><CardTitle>Bank details</CardTitle></CardHeader>
        <CardContent className="grid gap-4 pt-4 sm:grid-cols-2">
          <Field id="bank_account_name" label="Account name" value={form.bank_account_name} onChange={(v) => set('bank_account_name', v)} />
          <Field id="bank_account_no" label="Account number" value={form.bank_account_no} onChange={(v) => set('bank_account_no', v)} />
          <Field id="bank_ifsc" label="IFSC" value={form.bank_ifsc} onChange={(v) => set('bank_ifsc', v)} />
          <Field id="bank_name" label="Bank" value={form.bank_name} onChange={(v) => set('bank_name', v)} placeholder="Bank of Baroda" />
          <p className="text-muted-foreground text-[12px] sm:col-span-2">
            These are printed on invoice PDFs and included in reminder emails.
          </p>
        </CardContent>
      </Card>

      {error && (
        <p className="rounded-md border border-danger-line bg-danger-soft px-3 py-2 text-[13px] text-danger-text">{error}</p>
      )}

      <div className="sticky bottom-0 flex justify-end gap-2 border-t bg-background/90 py-3 backdrop-blur">
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <Save />}
          Save settings
        </Button>
      </div>
    </form>
  )
}

function Field({
  id, label, value, onChange, type = 'text', placeholder, hint, required,
}: {
  id: string; label: string; value: string; onChange: (v: string) => void
  type?: string; placeholder?: string; hint?: string; required?: boolean
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id} type={type} value={value} placeholder={placeholder} required={required}
        onChange={(e) => onChange(e.target.value)}
        className={type === 'number' ? 'tabular' : undefined}
      />
      {hint && <p className="text-muted-foreground text-[12px]">{hint}</p>}
    </div>
  )
}
