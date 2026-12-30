import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { PageHeader } from '@/components/page-header'
import { requireSession } from '@/lib/auth'
import { getStaff } from '@/lib/queries'
import { StaffView } from './staff-view'

export const metadata: Metadata = { title: 'Staff' }
export const dynamic = 'force-dynamic'

export default async function StaffPage() {
  const session = await requireSession()
  if (session.profile.role !== 'admin') redirect('/dashboard')

  const staff = await getStaff()

  return (
    <>
      <PageHeader
        title="Staff"
        description="Who is on the team, what they can reach, and the fees they have closed."
      />
      <StaffView staff={staff} currentUserId={session.userId} />
    </>
  )
}
