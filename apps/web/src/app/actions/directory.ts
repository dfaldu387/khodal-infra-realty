'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/db/server'
import { requireSession } from '@/lib/auth'
import { describeDbError, done, fail, optionalText, parseOrFail, type ActionResult } from './_shared'

// ----------------------------------------------------------- builders
const builderSchema = z.object({
  name: z.string().trim().min(2, 'Name is too short').max(160),
  contact_person: optionalText,
  phone: optionalText,
  email: z.string().trim().email('Enter a valid email').or(z.literal('')).optional()
    .transform((v) => v || null),
  city: optionalText,
  state: optionalText,
  address: optionalText,
  website: optionalText,
  rera_number: optionalText,
  default_fee_type: z.enum(['flat', 'percent']).default('percent'),
  default_fee_value: z.coerce.number().min(0).max(1e12).default(2),
  notes: optionalText,
})

export async function saveBuilder(input: unknown, id?: string): Promise<ActionResult<{ id: string }>> {
  const session = await requireSession()
  const parsed = parseOrFail(builderSchema, input)
  if (!parsed.ok) return parsed.result

  const db = await createClient()
  const payload = { ...parsed.value, organization_id: session.profile.organization_id }

  const { data, error } = id
    ? await db.from('builders').update(payload).eq('id', id).select('id').single()
    : await db.from('builders').insert(payload).select('id').single()

  if (error) return fail(describeDbError(error))

  revalidatePath('/builders')
  revalidatePath('/properties')
  return done({ id: data.id }, id ? 'Builder updated.' : 'Builder added.')
}

// --------------------------------------------------------- properties
const propertySchema = z.object({
  title: z.string().trim().min(3, 'Give the property a recognisable name').max(200),
  code: optionalText,
  builder_id: z.string().uuid().or(z.literal('')).optional().transform((v) => v || null),
  property_type: z.enum(['residential', 'commercial', 'industrial', 'shop', 'office', 'warehouse', 'land', 'other']),
  listing_type: z.enum(['sale', 'rent']),
  status: z.enum(['available', 'under_negotiation', 'sold', 'rented', 'withdrawn']).default('available'),
  address: optionalText,
  locality: optionalText,
  city: optionalText,
  state: optionalText,
  pincode: optionalText,
  area_sqft: z.coerce.number().min(0).max(1e9).optional().nullable(),
  bedrooms: z.coerce.number().int().min(0).max(50).optional().nullable(),
  price: z.coerce.number().min(0).max(1e12).optional().nullable(),
  monthly_rent: z.coerce.number().min(0).max(1e10).optional().nullable(),
  maintenance: z.coerce.number().min(0).max(1e10).optional().nullable(),
  default_fee_type: z.enum(['flat', 'percent']).optional().nullable(),
  default_fee_value: z.coerce.number().min(0).max(1e12).optional().nullable(),
  description: optionalText,
})

export async function saveProperty(input: unknown, id?: string): Promise<ActionResult<{ id: string }>> {
  const session = await requireSession()
  const parsed = parseOrFail(propertySchema, input)
  if (!parsed.ok) return parsed.result

  const db = await createClient()
  const payload = { ...parsed.value, organization_id: session.profile.organization_id }

  const { data, error } = id
    ? await db.from('properties').update(payload).eq('id', id).select('id').single()
    : await db.from('properties').insert(payload).select('id').single()

  if (error) return fail(describeDbError(error))

  revalidatePath('/properties')
  return done({ id: data.id }, id ? 'Property updated.' : 'Property added.')
}

// ---------------------------------------------------------- customers
const customerSchema = z.object({
  name: z.string().trim().min(2, 'Name is too short').max(160),
  email: z.string().trim().email('Enter a valid email').or(z.literal('')).optional()
    .transform((v) => v || null),
  phone: optionalText,
  alt_phone: optionalText,
  customer_type: z.enum(['buyer', 'tenant', 'seller', 'landlord', 'other']),
  company_name: optionalText,
  gstin: optionalText,
  address: optionalText,
  city: optionalText,
  state: optionalText,
  pincode: optionalText,
  notes: optionalText,
})

export async function saveCustomer(input: unknown, id?: string): Promise<ActionResult<{ id: string }>> {
  const session = await requireSession()
  const parsed = parseOrFail(customerSchema, input)
  if (!parsed.ok) return parsed.result

  const db = await createClient()
  const payload = { ...parsed.value, organization_id: session.profile.organization_id }

  const { data, error } = id
    ? await db.from('customers').update(payload).eq('id', id).select('id').single()
    : await db.from('customers').insert(payload).select('id').single()

  if (error) return fail(describeDbError(error))

  revalidatePath('/customers')
  revalidatePath('/deals')
  return done({ id: data.id }, id ? 'Customer updated.' : 'Customer added.')
}

export async function archiveRecord(
  table: 'builders' | 'properties' | 'customers',
  id: string,
): Promise<ActionResult> {
  await requireSession()
  const db = await createClient()
  const { error } = await db.from(table).update({ is_active: false }).eq('id', id)
  if (error) return fail(describeDbError(error))

  revalidatePath(`/${table}`)
  return done(undefined, 'Archived.')
}
