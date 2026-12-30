'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/db/server'
import { createUser, EmailTakenError, findPendingInvite, issueInvite } from '@khodal/db/accounts'
import { sendEmail } from '@/lib/email/resend'
import { renderInviteEmail } from '@/lib/email/templates'
import { requireRole } from '@/lib/auth'
import { describeDbError, done, fail, optionalText, parseOrFail, type ActionResult } from './_shared'

const inviteSchema = z.object({
  email: z.string().trim().email('Enter a valid email'),
  full_name: z.string().trim().min(2, 'Enter their name').max(120),
  role: z.enum(['admin', 'agent', 'accounts']),
  phone: optionalText,
  commission_rate: z.coerce.number().min(0).max(100).default(0),
})

/**
 * Invites a teammate into THIS organization. organization_id travels in
 * the user metadata, which handle_new_user() reads to attach the profile
 * to the right tenant. Inviting someone who has not accepted yet issues a
 * fresh link. The link comes back only when it could not be emailed, so
 * the admin can pass it on by hand.
 */
export async function inviteStaff(input: unknown): Promise<ActionResult<{ email: string; link?: string }>> {
  const session = await requireRole('admin')
  const parsed = parseOrFail(inviteSchema, input)
  if (!parsed.ok) return parsed.result
  const v = parsed.value
  const organizationId = session.profile.organization_id

  let userId = await findPendingInvite(v.email, organizationId)
  if (!userId) {
    try {
      userId = await createUser({
        email: v.email,
        password: null,
        meta: { full_name: v.full_name, role: v.role, organization_id: organizationId },
      })
    } catch (err) {
      if (err instanceof EmailTakenError) return fail(err.message)
      throw err
    }
  }

  // The trigger creates the profile; set the fields it does not carry.
  const db = await createClient()
  const { error } = await db.from('profiles').update({
    full_name: v.full_name, role: v.role, phone: v.phone,
    commission_rate: v.commission_rate, invited_by: session.userId,
  }).eq('id', userId)
  if (error) return fail(describeDbError(error))

  const token = await issueInvite(userId)
  const link = `${process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'}/invite?token=${token}`
  const sent = await sendEmail({ to: v.email, ...renderInviteEmail({
    organizationName: session.organization.name, inviteeName: v.full_name, link,
  }) })

  revalidatePath('/staff')
  return sent.ok
    ? done({ email: v.email }, `Invite sent to ${v.email}.`)
    : done({ email: v.email, link }, 'Teammate added, but the email could not be sent.')
}

const updateStaffSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  role: z.enum(['admin', 'agent', 'accounts']).optional(),
  phone: optionalText,
  commission_rate: z.coerce.number().min(0).max(100).optional(),
  is_active: z.boolean().optional(),
})

export async function updateStaff(id: string, input: unknown): Promise<ActionResult> {
  const session = await requireRole('admin')
  const parsed = parseOrFail(updateStaffSchema, input)
  if (!parsed.ok) return parsed.result

  // Do not let the last admin demote or deactivate themselves out of the org.
  if (id === session.userId &&
      (parsed.value.role && parsed.value.role !== 'admin' || parsed.value.is_active === false)) {
    const db = await createClient()
    const { count } = await db
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', session.profile.organization_id)
      .eq('role', 'admin')
      .eq('is_active', true)

    if ((count ?? 0) <= 1) {
      return fail('You are the only active admin. Promote someone else first.')
    }
  }

  const db = await createClient()
  const { error } = await db.from('profiles').update(parsed.value).eq('id', id)
  if (error) return fail(describeDbError(error))

  revalidatePath('/staff')
  return done(undefined, 'Team member updated.')
}

export async function updateOwnProfile(input: unknown): Promise<ActionResult> {
  const session = await requireRole('admin', 'agent', 'accounts')
  const schema = z.object({
    full_name: z.string().trim().min(2, 'Enter your name').max(120),
    phone: optionalText,
  })
  const parsed = parseOrFail(schema, input)
  if (!parsed.ok) return parsed.result

  const db = await createClient()
  const { error } = await db.from('profiles').update(parsed.value).eq('id', session.userId)
  if (error) return fail(describeDbError(error))

  revalidatePath('/settings/profile')
  return done(undefined, 'Profile saved.')
}
