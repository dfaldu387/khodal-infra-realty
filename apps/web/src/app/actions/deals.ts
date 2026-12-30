'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/db/server'
import { requireSession } from '@/lib/auth'
import {
  dateString, describeDbError, done, fail, money, optionalText, parseOrFail, uuid,
  type ActionResult,
} from './_shared'
import type { Invoice } from '@khodal/db/types'
import { previewFee } from '@/lib/fee'

const dealSchema = z.object({
  customer_id: uuid,
  property_id: z.string().uuid().optional().nullable().or(z.literal('')).transform((v) => v || null),
  builder_id: z.string().uuid().optional().nullable().or(z.literal('')).transform((v) => v || null),
  assigned_agent_id: z.string().uuid().optional().nullable().or(z.literal('')).transform((v) => v || null),
  deal_type: z.enum(['sale', 'rent']),
  deal_value: z.coerce.number().min(0).max(1e12).optional().nullable(),
  agreed_rent: z.coerce.number().min(0).max(1e12).optional().nullable(),
  lease_months: z.coerce.number().int().min(0).max(600).optional().nullable(),
  fee_type: z.enum(['flat', 'percent']),
  fee_value: z.coerce.number().min(0).max(1e12),
  fee_amount: money.optional(),
  payment_window_days: z.coerce.number().int().min(0, 'Cannot be negative').max(365),
  closed_on: dateString,
  notes: optionalText,
})

export async function createDeal(input: unknown): Promise<ActionResult<{ id: string }>> {
  const session = await requireSession()
  const parsed = parseOrFail(dealSchema, input)
  if (!parsed.ok) return parsed.result

  const v = parsed.value
  const db = await createClient()

  // Agents may only file deals against their own name.
  const assignedTo = session.profile.role === 'agent'
    ? session.userId
    : (v.assigned_agent_id ?? session.userId)

  const feeAmount = v.fee_amount && v.fee_amount > 0
    ? v.fee_amount
    : previewFee({ ...v, fee_value: v.fee_value })

  if (feeAmount <= 0) {
    return fail('The agency fee works out to zero. Enter a deal value or a flat fee.')
  }

  const { data, error } = await db
    .from('deals')
    .insert({
      organization_id: session.profile.organization_id,
      customer_id: v.customer_id,
      property_id: v.property_id,
      builder_id: v.builder_id,
      assigned_agent_id: assignedTo,
      deal_type: v.deal_type,
      deal_value: v.deal_type === 'sale' ? (v.deal_value ?? null) : null,
      agreed_rent: v.deal_type === 'rent' ? (v.agreed_rent ?? null) : null,
      lease_months: v.deal_type === 'rent' ? (v.lease_months ?? null) : null,
      fee_type: v.fee_type,
      fee_value: v.fee_value,
      fee_amount: feeAmount,
      payment_window_days: v.payment_window_days,
      closed_on: v.closed_on,
      notes: v.notes,
      status: 'active',
      created_by: session.userId,
    })
    .select('id')
    .single()

  if (error) return fail(describeDbError(error))

  revalidatePath('/deals')
  revalidatePath('/dashboard')
  return done({ id: data.id }, 'Deal created.')
}

export async function updateDeal(id: string, input: unknown): Promise<ActionResult> {
  await requireSession()
  const parsed = parseOrFail(dealSchema.partial(), input)
  if (!parsed.ok) return parsed.result

  const db = await createClient()
  const { error } = await db.from('deals').update(parsed.value).eq('id', id)
  if (error) return fail(describeDbError(error))

  revalidatePath('/deals')
  revalidatePath(`/deals/${id}`)
  return done(undefined, 'Deal updated.')
}

export async function setDealStatus(
  id: string,
  status: 'draft' | 'active' | 'invoiced' | 'completed' | 'cancelled',
): Promise<ActionResult> {
  await requireSession()
  const db = await createClient()
  const { error } = await db.from('deals').update({ status }).eq('id', id)
  if (error) return fail(describeDbError(error))

  revalidatePath('/deals')
  return done(undefined, `Deal marked ${status}.`)
}

const raiseInvoiceSchema = z.object({
  deal_id: uuid,
  issue_date: dateString.optional(),
  tax_rate: z.coerce.number().min(0).max(100).optional().nullable(),
  description: optionalText,
  notes: optionalText,
})

/** Thin wrapper over create_invoice_for_deal(): numbering and totals stay in the DB. */
export async function raiseInvoice(input: unknown): Promise<ActionResult<Invoice>> {
  await requireSession()
  const parsed = parseOrFail(raiseInvoiceSchema, input)
  if (!parsed.ok) return parsed.result

  const db = await createClient()
  const { data, error } = await db.rpc('create_invoice_for_deal', {
    p_deal_id: parsed.value.deal_id,
    p_issue_date: parsed.value.issue_date,
    p_tax_rate: parsed.value.tax_rate ?? undefined,
    p_description: parsed.value.description ?? undefined,
    p_notes: parsed.value.notes ?? undefined,
  })

  if (error) return fail(describeDbError(error))

  revalidatePath('/deals')
  revalidatePath('/invoices')
  revalidatePath('/dashboard')
  return done(data as Invoice, `Invoice ${(data as Invoice).invoice_number} raised.`)
}

export async function deleteDeal(id: string): Promise<ActionResult> {
  await requireSession()
  const db = await createClient()
  const { error } = await db.from('deals').delete().eq('id', id)
  if (error) return fail(describeDbError(error))

  revalidatePath('/deals')
  return done(undefined, 'Deal deleted.')
}
