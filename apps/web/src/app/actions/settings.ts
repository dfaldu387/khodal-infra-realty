'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/db/server'
import { requireRole, requireSession, isBackOffice } from '@/lib/auth'
import { describeDbError, done, fail, optionalText, parseOrFail, type ActionResult } from './_shared'

const orgSchema = z.object({
  name: z.string().trim().min(2, 'Agency name is required').max(160),
  legal_name: optionalText,
  tagline: optionalText,
  email: z.string().trim().email('Enter a valid email').or(z.literal('')).optional().transform((v) => v || null),
  phone: optionalText,
  website: optionalText,
  address_line1: optionalText,
  address_line2: optionalText,
  city: optionalText,
  state: optionalText,
  pincode: optionalText,
  gstin: optionalText,
  pan: optionalText,
  bank_name: optionalText,
  bank_account_name: optionalText,
  bank_account_no: optionalText,
  bank_ifsc: optionalText,
  logo_url: optionalText,
  invoice_prefix: z.string().trim().min(1, 'Set an invoice prefix').max(12)
    .regex(/^[A-Za-z0-9/_-]+$/, 'Letters, numbers, - / _ only'),
  default_payment_window_days: z.coerce.number().int().min(0).max(365),
  default_tax_rate: z.coerce.number().min(0).max(100),
  invoice_terms: z.string().trim().max(4000).optional().nullable().transform((v) => v || null),
  signatory_name: optionalText,
  signatory_title: optionalText,
})

export async function updateOrganization(input: unknown): Promise<ActionResult> {
  const session = await requireRole('admin')
  const parsed = parseOrFail(orgSchema, input)
  if (!parsed.ok) return parsed.result

  const db = await createClient()
  const { error } = await db
    .from('organizations')
    .update(parsed.value)
    .eq('id', session.profile.organization_id)

  if (error) return fail(describeDbError(error))

  revalidatePath('/settings')
  revalidatePath('/dashboard')
  return done(undefined, 'Agency settings saved.')
}

const ruleSchema = z.object({
  rule_key: z.string().trim().min(2).max(40).regex(/^[a-z0-9_]+$/, 'Lowercase letters, digits and _ only'),
  name: z.string().trim().min(2, 'Give the rule a name').max(80),
  offset_days: z.coerce.number().int().min(-120, 'At most 120 days before').max(365, 'At most 365 days after'),
  subject_template: z.string().trim().min(3).max(200),
  body_template: z.string().trim().max(4000).optional().nullable().transform((v) => v || null),
  is_active: z.boolean().default(true),
})

export async function saveReminderRule(input: unknown, id?: string): Promise<ActionResult> {
  const session = await requireSession()
  if (!isBackOffice(session.profile.role)) return fail('Not permitted.')

  const parsed = parseOrFail(ruleSchema, input)
  if (!parsed.ok) return parsed.result

  const db = await createClient()
  const payload = { ...parsed.value, organization_id: session.profile.organization_id }

  const { error } = id
    ? await db.from('reminder_schedules').update(payload).eq('id', id)
    : await db.from('reminder_schedules').insert(payload)

  if (error) return fail(describeDbError(error))

  revalidatePath('/reminders')
  return done(undefined, id ? 'Reminder rule updated.' : 'Reminder rule added.')
}

export async function toggleReminderRule(id: string, isActive: boolean): Promise<ActionResult> {
  const session = await requireSession()
  if (!isBackOffice(session.profile.role)) return fail('Not permitted.')

  const db = await createClient()
  const { error } = await db.from('reminder_schedules').update({ is_active: isActive }).eq('id', id)
  if (error) return fail(describeDbError(error))

  revalidatePath('/reminders')
  return done(undefined, isActive ? 'Rule activated.' : 'Rule paused.')
}

export async function deleteReminderRule(id: string): Promise<ActionResult> {
  await requireRole('admin')
  const db = await createClient()
  const { error } = await db.from('reminder_schedules').delete().eq('id', id)
  if (error) return fail(describeDbError(error))

  revalidatePath('/reminders')
  return done(undefined, 'Rule removed.')
}
