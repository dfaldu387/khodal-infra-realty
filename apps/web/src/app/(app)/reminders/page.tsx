import type { Metadata } from 'next'
import { PageHeader } from '@/components/page-header'
import { requireSession, isBackOffice } from '@/lib/auth'
import { getReminderLogs, getReminderSchedules } from '@/lib/queries'
import { RemindersView } from './reminders-view'
import { redirect } from 'next/navigation'

export const metadata: Metadata = { title: 'Reminders' }
export const dynamic = 'force-dynamic'

export default async function RemindersPage() {
  const session = await requireSession()
  if (!isBackOffice(session.profile.role)) redirect('/dashboard')

  const [rules, logs] = await Promise.all([getReminderSchedules(), getReminderLogs(150)])

  return (
    <>
      <PageHeader
        title="Reminders"
        description="When the chasing emails go out, and what actually went out."
      />
      <RemindersView rules={rules} logs={logs} isAdmin={session.profile.role === 'admin'} />
    </>
  )
}
