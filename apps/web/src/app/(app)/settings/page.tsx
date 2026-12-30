import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { PageHeader } from '@/components/page-header'
import { requireSession } from '@/lib/auth'
import { SettingsForm } from './settings-form'

export const metadata: Metadata = { title: 'Agency settings' }
export const dynamic = 'force-dynamic'

export default async function SettingsPage() {
  const session = await requireSession()
  if (session.profile.role !== 'admin') redirect('/settings/profile')

  return (
    <>
      <PageHeader
        title="Agency settings"
        description="Branding, invoice numbering and the bank details printed on every PDF."
      />
      <SettingsForm organization={session.organization} />
    </>
  )
}
