import type { Metadata } from 'next'
import { PageHeader } from '@/components/page-header'
import { requireSession, isBackOffice } from '@/lib/auth'
import { getInvoices } from '@/lib/queries'
import { InvoicesView } from './invoices-view'
import { ExportMenu } from '@/components/export-menu'

export const metadata: Metadata = { title: 'Invoices' }
export const dynamic = 'force-dynamic'

export default async function InvoicesPage({
  searchParams,
}: { searchParams: Promise<{ focus?: string; status?: string }> }) {
  const [session, { focus }] = await Promise.all([requireSession(), searchParams])
  const invoices = await getInvoices({ limit: 500 })
  const canManage = isBackOffice(session.profile.role)

  return (
    <>
      <PageHeader
        title="Invoices & reminders"
        description="Raise, chase and settle agency fees. PDF and Excel on demand."
        actions={canManage ? <ExportMenu entity="invoices" /> : undefined}
      />
      <InvoicesView invoices={invoices} canManage={canManage} focusId={focus} />
    </>
  )
}
