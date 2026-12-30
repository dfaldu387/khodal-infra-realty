import type { Metadata } from 'next'
import { PageHeader } from '@/components/page-header'
import { requireSession } from '@/lib/auth'
import { PasswordForm } from './password-form'
import { ProfileForm } from './profile-form'

export const metadata: Metadata = { title: 'My profile' }
export const dynamic = 'force-dynamic'

export default async function ProfilePage() {
  const session = await requireSession()
  return (
    <>
      <PageHeader title="My profile" description="How you appear on deals and in the audit trail." />
      <ProfileForm profile={session.profile} email={session.email} />
      <PasswordForm email={session.email} />
    </>
  )
}
