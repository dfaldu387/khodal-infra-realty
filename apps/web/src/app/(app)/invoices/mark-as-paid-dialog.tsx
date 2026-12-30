'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, Loader2, Paperclip } from 'lucide-react'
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
import { recordPayment, uploadReceipt } from '@/app/actions/invoices'
import { formatCurrency, todayISO } from '@/lib/format'
import { PAYMENT_METHODS } from '@/lib/constants'
import type { InvoiceWithRelations, PaymentMethod } from '@khodal/db/types'

export function MarkAsPaidDialog({
  invoice, open, onOpenChange,
}: {
  invoice: InvoiceWithRelations
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const router = useRouter()
  const balance = Number(invoice.balance_due)

  const [amount, setAmount] = React.useState(String(balance))
  const [paidOn, setPaidOn] = React.useState(todayISO())
  const [method, setMethod] = React.useState<PaymentMethod>('upi')
  const [reference, setReference] = React.useState('')
  const [notes, setNotes] = React.useState('')
  const [file, setFile] = React.useState<File | null>(null)
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const entered = Number(amount) || 0
  const remaining = Math.max(balance - entered, 0)
  const isFull = entered >= balance && entered > 0

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)

    let receiptUrl: string | null = null

    if (file) {
      const fd = new FormData()
      fd.set('file', file)
      fd.set('invoice_id', invoice.id)
      const upload = await uploadReceipt(fd)
      if (!upload.ok) {
        setError(upload.error)
        setPending(false)
        return
      }
      receiptUrl = upload.data?.url ?? null
    }

    const result = await recordPayment({
      invoice_id: invoice.id,
      amount: entered,
      paid_on: paidOn,
      method,
      reference: reference || null,
      receipt_url: receiptUrl,
      notes: notes || null,
    })

    setPending(false)

    if (!result.ok) {
      setError(result.error)
      return
    }

    toast.success(result.message ?? 'Payment recorded.')
    onOpenChange(false)
    router.refresh()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Record payment</DialogTitle>
          <DialogDescription>
            {invoice.invoice_number} · {invoice.customer?.company_name || invoice.customer?.name}
            {' · '}<span className="tabular font-medium text-foreground">{formatCurrency(balance, true)}</span> outstanding
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="amount">Amount received</Label>
              <button
                type="button"
                onClick={() => setAmount(String(balance))}
                className="text-muted-foreground hover:text-foreground text-[12px] underline-offset-4 hover:underline"
              >
                Full balance
              </button>
            </div>
            <Input
              id="amount" type="number" min="0.01" step="0.01" max={balance} required
              value={amount} onChange={(e) => setAmount(e.target.value)}
              className="tabular text-base font-medium"
            />
            <p className="text-muted-foreground text-[12px]">
              {isFull
                ? <span className="inline-flex items-center gap-1 font-medium text-success-text">
                    <CheckCircle2 className="size-3" /> Settles the invoice — dues drop to zero.
                  </span>
                : entered > 0
                  ? <>Partial payment. <span className="tabular font-medium">{formatCurrency(remaining)}</span> would stay outstanding.</>
                  : 'Enter the amount actually received.'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="paidOn">Paid on</Label>
              <Input id="paidOn" type="date" value={paidOn} max={todayISO()} required onChange={(e) => setPaidOn(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="method">Method</Label>
              <Select value={method} onValueChange={(v) => setMethod(v as PaymentMethod)}>
                <SelectTrigger id="method"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHODS.map((m) => (
                    <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reference">Reference</Label>
            <Input
              id="reference" value={reference} placeholder="UTR / cheque no. / UPI ref"
              onChange={(e) => setReference(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="receipt">Receipt (optional)</Label>
            <div className="flex items-center gap-2">
              <Input
                id="receipt" type="file" accept="image/png,image/jpeg,image/webp,application/pdf"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="file:mr-3 file:rounded file:bg-muted file:px-2 file:py-1 file:text-[12px]"
              />
              {file && <Paperclip className="text-muted-foreground size-4 shrink-0" />}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="notes">Notes</Label>
            <Textarea id="notes" value={notes} rows={2} onChange={(e) => setNotes(e.target.value)} />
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
            <Button type="submit" disabled={pending || entered <= 0}>
              {pending && <Loader2 className="animate-spin" />}
              Record {entered > 0 ? formatCurrency(entered) : 'payment'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
