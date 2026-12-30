'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/db/server'
import { requireSession, isBackOffice } from '@/lib/auth'
import { renderReminderEmail } from '@/lib/email/templates'
import { sendEmail } from '@/lib/email/mailer'
import { RECEIPT_TYPES, saveReceipt } from '@/lib/receipts'
import {
  dateString, describeDbError, done, fail, optionalText, parseOrFail, uuid,
  type ActionResult,
} from './_shared'
import type { Invoice } from '@khodal/db/types'

const paymentSchema = z.object({
  invoice_id: uuid,
  amount: z.coerce.number().positive('Enter an amount greater than zero').max(1e12),
  paid_on: dateString,
  method: z.enum(['cash', 'upi', 'neft', 'rtgs', 'imps', 'cheque', 'card', 'other']),
  reference: optionalText,
  receipt_url: optionalText,
  notes: optionalText,
})

/**
 * Every rupee enters through here. The RPC takes the row lock and
 * recomputes balance_due in the same transaction, so two people clicking
 * "Mark as Paid" at once cannot double-count.
 */
export async function recordPayment(input: unknown): Promise<ActionResult<Invoice>> {
  const session = await requireSession()
  if (!isBackOffice(session.profile.role)) {
    return fail('Only admin or accounts roles can record payments.')
  }

  const parsed = parseOrFail(paymentSchema, input)
  if (!parsed.ok) return parsed.result
  const v = parsed.value

  const db = await createClient()
  const { data, error } = await db.rpc('record_payment', {
    p_invoice_id: v.invoice_id,
    p_amount: v.amount,
    p_paid_on: v.paid_on,
    p_method: v.method,
    p_reference: v.reference ?? undefined,
    p_receipt_url: v.receipt_url ?? undefined,
    p_notes: v.notes ?? undefined,
  })

  if (error) return fail(describeDbError(error))

  const invoice = data as Invoice
  revalidatePath('/invoices')
  revalidatePath('/deals')
  revalidatePath('/customers')
  revalidatePath('/dashboard')

  return done(
    invoice,
    invoice.balance_due === 0
      ? `${invoice.invoice_number} settled in full. Dues are now zero.`
      : `Payment recorded. ${invoice.invoice_number} still has a balance.`,
  )
}

export async function voidPayment(paymentId: string): Promise<ActionResult<Invoice>> {
  const session = await requireSession()
  if (!isBackOffice(session.profile.role)) return fail('Not permitted.')

  const db = await createClient()
  const { data, error } = await db.rpc('void_payment', { p_payment_id: paymentId })
  if (error) return fail(describeDbError(error))

  revalidatePath('/invoices')
  revalidatePath('/dashboard')
  return done(data as Invoice, 'Payment voided and dues recalculated.')
}

export async function setRemindersPaused(invoiceId: string, paused: boolean): Promise<ActionResult> {
  const session = await requireSession()
  if (!isBackOffice(session.profile.role)) return fail('Not permitted.')

  const db = await createClient()
  const { error } = await db
    .from('invoices')
    .update({ reminders_paused: paused })
    .eq('id', invoiceId)

  if (error) return fail(describeDbError(error))

  revalidatePath('/invoices')
  revalidatePath('/reminders')
  return done(undefined, paused ? 'Reminders paused for this invoice.' : 'Reminders resumed.')
}

export async function cancelInvoice(invoiceId: string): Promise<ActionResult> {
  const session = await requireSession()
  if (!isBackOffice(session.profile.role)) return fail('Not permitted.')

  const db = await createClient()
  const { data: invoice } = await db
    .from('invoices')
    .select('amount_paid, invoice_number')
    .eq('id', invoiceId)
    .single()

  if (invoice && Number(invoice.amount_paid) > 0) {
    return fail('This invoice already has payments against it. Void those first.')
  }

  const { error } = await db.from('invoices').update({ status: 'cancelled' }).eq('id', invoiceId)
  if (error) return fail(describeDbError(error))

  revalidatePath('/invoices')
  revalidatePath('/dashboard')
  return done(undefined, 'Invoice cancelled.')
}

/**
 * Manual "Send Reminder Now". Logged with is_manual = true, which the
 * idempotency index deliberately ignores — staff can always chase again.
 */
export async function sendReminderNow(invoiceId: string): Promise<ActionResult> {
  const session = await requireSession()
  if (!isBackOffice(session.profile.role)) return fail('Not permitted.')

  const db = await createClient()
  const { data: invoice, error } = await db
    .from('invoices')
    .select('*, customer:customers(*)')
    .eq('id', invoiceId)
    .single()

  if (error || !invoice) return fail('Invoice not found.')
  if (invoice.status === 'paid') return fail('This invoice is already settled.')

  const customer = invoice.customer as unknown as { name: string; email: string | null } | null
  if (!customer?.email) {
    return fail('That customer has no email address on file. Add one first.')
  }

  const { subject, html, text } = renderReminderEmail({
    organization: session.organization,
    invoice,
    customerName: customer.name,
    ruleName: 'Manual reminder',
  })

  const result = await sendEmail({ to: customer.email, subject, html, text })

  await db.from('reminder_logs').insert({
    organization_id: session.profile.organization_id,
    invoice_id: invoiceId,
    rule_key: 'manual',
    scheduled_for: new Date().toISOString().slice(0, 10),
    recipient: customer.email,
    subject,
    status: result.ok ? 'sent' : 'failed',
    provider_message_id: result.ok ? result.id : null,
    error: result.ok ? null : result.error,
    is_manual: true,
  })

  revalidatePath('/reminders')
  revalidatePath('/invoices')

  return result.ok
    ? done(undefined, `Reminder sent to ${customer.email}.`)
    : fail(`Could not send: ${result.error}`)
}

/** Receipt upload. Stored under the caller's own organization. */
export async function uploadReceipt(formData: FormData): Promise<ActionResult<{ url: string }>> {
  const session = await requireSession()
  if (!isBackOffice(session.profile.role)) return fail('Not permitted.')

  const file = formData.get('file')
  if (!(file instanceof File) || file.size === 0) return fail('Choose a file first.')
  if (file.size > 10 * 1024 * 1024) return fail('Receipts must be under 10 MB.')
  if (!RECEIPT_TYPES[file.type]) return fail('Upload a PNG, JPEG, WebP or PDF.')

  try {
    const url = await saveReceipt(session.profile.organization_id, file)
    return done({ url }, 'Receipt attached.')
  } catch (err) {
    console.error('[receipts] upload failed', err)
    return fail('Could not save that file. Try again.')
  }
}
