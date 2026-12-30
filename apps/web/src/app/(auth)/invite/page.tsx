import type { Metadata } from 'next'
import Link from 'next/link'
import { inviteEmail } from '@khodal/db/accounts'
import { InviteForm } from './invite-form'

export const metadata: Metadata = { title: 'Join your team', referrer: 'no-referrer' }

export default async function InvitePage({
  searchParams,
}: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams
  const email = typeof token === 'string' ? await inviteEmail(token) : null

  return (
    <div>
      <div className="mb-7">
        <h1 className="text-xl font-semibold tracking-tight">Join your team</h1>
        <p className="text-muted-foreground mt-1 text-[13px]">
          {email
            ? `Choose a password for ${email}.`
            : 'This invite has expired or was already used. Ask your admin for a new one.'}
        </p>
      </div>

      {email && typeof token === 'string' && <InviteForm token={token} />}

      <p className="text-muted-foreground mt-6 text-center text-[13px]">
        Already have a password?{' '}
        <Link href="/login" className="text-foreground font-medium underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  )
}
