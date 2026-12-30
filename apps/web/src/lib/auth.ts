import { cache } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/db/server'
import { currentUser } from '@/lib/session'
import type { Organization, Profile, UserRole } from '@khodal/db/types'

export interface Session {
  userId: string
  email: string
  profile: Profile
  organization: Organization
}

/**
 * The single place the app learns who is asking and which tenant they
 * belong to. Deduped per request.
 */
export const getSession = cache(async (): Promise<Session | null> => {
  const user = await currentUser()
  if (!user) return null

  const db = await createClient()

  const { data: profile, error: profileError } = await db
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle()

  // A database failure must surface, not look like being signed out.
  if (profileError) throw new Error(profileError.message)
  if (!profile) return null

  const { data: organization } = await db
    .from('organizations')
    .select('*')
    .eq('id', profile.organization_id)
    .single()

  if (!organization) return null

  return { userId: user.id, email: user.email, profile, organization }
})

export async function requireSession(): Promise<Session> {
  const session = await getSession()
  if (!session) redirect('/login')
  if (!session.profile.is_active) redirect('/login?error=deactivated')
  return session
}

/** For the login and sign-up pages. Deactivated users stay put to see why. */
export async function redirectIfSignedIn() {
  const session = await getSession()
  if (session?.profile.is_active) redirect('/dashboard')
}

export async function requireRole(...roles: UserRole[]): Promise<Session> {
  const session = await requireSession()
  if (!roles.includes(session.profile.role)) redirect('/dashboard?error=forbidden')
  return session
}

export function isBackOffice(role: UserRole) {
  return role === 'admin' || role === 'accounts'
}

export function can(role: UserRole, action:
  | 'manage:settings' | 'manage:staff' | 'manage:invoices' | 'record:payments'
  | 'manage:reminders' | 'export:data' | 'import:data' | 'manage:directory'
  | 'manage:deals' | 'delete:records') {
  switch (action) {
    case 'manage:settings':
    case 'manage:staff':
    case 'delete:records':
      return role === 'admin'
    case 'manage:invoices':
    case 'record:payments':
    case 'manage:reminders':
    case 'export:data':
    case 'import:data':
      return isBackOffice(role)
    case 'manage:directory':
    case 'manage:deals':
      return true
    default:
      return false
  }
}
