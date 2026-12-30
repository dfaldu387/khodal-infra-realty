'use server'

import { z } from 'zod'
import { acceptInvite, checkLogin, createUser, EmailTakenError, setPassword } from '@khodal/db/accounts'
import { requireSession } from '@/lib/auth'
import { endSession, startSession } from '@/lib/session'
import { done, fail, parseOrFail, type ActionResult } from './_shared'

const password = z.string().min(8, 'Use at least 8 characters for the password.').max(200)

export async function signIn(input: unknown): Promise<ActionResult> {
  const parsed = parseOrFail(z.object({
    email: z.string().trim().email('Enter a valid email').max(254),
    password: z.string().min(1, 'Enter your password').max(200),
  }), input)
  if (!parsed.ok) return parsed.result

  const login = await checkLogin(parsed.value.email, parsed.value.password)
  if (!login.ok) {
    return fail(login.reason === 'locked'
      ? 'Too many failed attempts. Try again in a few minutes.'
      : 'That email and password do not match.')
  }

  await startSession(login.userId)
  return done()
}

/** Creates a new agency; the person signing up becomes its admin. */
export async function signUp(input: unknown): Promise<ActionResult> {
  const parsed = parseOrFail(z.object({
    orgName: z.string().trim().min(2, 'Enter your agency name').max(160),
    fullName: z.string().trim().min(2, 'Enter your name').max(120),
    email: z.string().trim().email('Enter a valid email').max(254),
    password,
  }), input)
  if (!parsed.ok) return parsed.result
  const v = parsed.value

  try {
    const userId = await createUser({
      email: v.email,
      password: v.password,
      meta: { full_name: v.fullName, organization_name: v.orgName },
    })
    await startSession(userId)
  } catch (err) {
    if (err instanceof EmailTakenError) return fail(err.message)
    throw err
  }
  return done()
}

/** Signs out every other device; this one gets a fresh session. */
export async function changePassword(input: unknown): Promise<ActionResult> {
  const session = await requireSession()
  const parsed = parseOrFail(z.object({
    currentPassword: z.string().min(1, 'Enter your current password').max(200),
    newPassword: password,
  }).refine((v) => v.newPassword !== v.currentPassword, {
    path: ['newPassword'], message: 'Choose a password different from the current one.',
  }), input)
  if (!parsed.ok) return parsed.result

  // Goes through checkLogin so wrong guesses count towards the lockout.
  const login = await checkLogin(session.email, parsed.value.currentPassword)
  if (!login.ok) {
    return fail(login.reason === 'locked'
      ? 'Too many failed attempts. Try again in a few minutes.'
      : 'Your current password is not correct.')
  }

  await setPassword(session.userId, parsed.value.newPassword)
  await startSession(session.userId)
  return done(undefined, 'Password changed. Other devices have been signed out.')
}

export async function signOut(): Promise<void> {
  await endSession()
}

export async function completeInvite(input: unknown): Promise<ActionResult> {
  const parsed = parseOrFail(z.object({ token: z.string().min(1).max(200), password }), input)
  if (!parsed.ok) return parsed.result

  const userId = await acceptInvite(parsed.value.token, parsed.value.password)
  if (!userId) return fail('This invite has expired or was already used. Ask your admin for a new one.')

  await startSession(userId)
  return done()
}
