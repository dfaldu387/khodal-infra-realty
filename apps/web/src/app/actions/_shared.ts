import 'server-only'
import { z } from 'zod'

export type ActionResult<T = undefined> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> }

export function fail(error: string, fieldErrors?: Record<string, string[]>): ActionResult<never> {
  return { ok: false, error, fieldErrors }
}

export function done<T>(data?: T, message?: string): ActionResult<T> {
  return { ok: true, data, message }
}

/** Turns a Zod failure into something the form can render. */
export function parseOrFail<S extends z.ZodTypeAny>(schema: S, input: unknown):
  | { ok: true; value: z.infer<S> }
  | { ok: false; result: ActionResult<never> } {
  const parsed = schema.safeParse(input)
  if (parsed.success) return { ok: true, value: parsed.data }

  const flat = parsed.error.flatten()
  const first = Object.values(flat.fieldErrors).flat()[0] ?? flat.formErrors[0] ?? 'Check the highlighted fields.'
  return { ok: false, result: fail(first, flat.fieldErrors as Record<string, string[]>) }
}

/** Postgres errors are not user-facing; translate the ones we raise. */
export function describeDbError(error: { message?: string; code?: string } | null): string {
  if (!error) return 'Something went wrong.'
  const msg = error.message ?? ''

  if (error.code === '23505') {
    if (msg.includes('invoices_number_unique')) return 'That invoice number already exists.'
    if (msg.includes('reminder_logs_idempotency')) return 'This reminder has already gone out today.'
    return 'A record with those details already exists.'
  }
  if (error.code === '42501') return 'Your role does not allow that.'
  if (msg.includes('exceeds the outstanding balance')) {
    return msg.replace(/^.*exceeds/, 'That payment exceeds')
  }
  if (msg.includes('must be greater than zero')) return 'Enter an amount greater than zero.'

  return msg || 'Something went wrong.'
}

export const uuid = z.string().uuid('Pick a valid record.')
export const optionalText = z.string().trim().max(500).optional().nullable()
  .transform((v) => (v === '' ? null : (v ?? null)))
export const money = z.coerce.number().min(0, 'Must be zero or more').max(1e12)
export const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid date')
