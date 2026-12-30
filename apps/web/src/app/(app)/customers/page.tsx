import type { Metadata } from 'next'
import { PageHeader } from '@/components/page-header'
import { ExportMenu } from '@/components/export-menu'
import { requireSession, isBackOffice } from '@/lib/auth'
import { getCustomersWithTotals } from '@/lib/queries'
import { CustomersView } from './customers-view'

export const metadata: Metadata = { title: 'Customers' }
export const dynamic = 'force-dynamic'

export default async function CustomersPage({
  searchParams,
}: { searchParams: Promise<{ new?: string }> }) {
  const [session, sp] = await Promise.all([requireSession(), searchParams])
  const customers = await getCustomersWithTotals()

  return (
    <>
      <PageHeader
        title="Customers"
        description="Buyers, tenants and owners — with a straight answer on what each one owes."
        actions={isBackOffice(session.profile.role) ? <ExportMenu entity="customers" /> : undefined}
      />
      <CustomersView customers={customers} openNew={sp.new === '1'} />
    </>
  )
}
