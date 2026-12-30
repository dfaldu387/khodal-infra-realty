import type { Metadata } from 'next'
import { PageHeader } from '@/components/page-header'
import { ExportMenu } from '@/components/export-menu'
import { requireSession, isBackOffice } from '@/lib/auth'
import { getDeals, getPickLists } from '@/lib/queries'
import { DealsView } from './deals-view'

export const metadata: Metadata = { title: 'Deals & dues' }
export const dynamic = 'force-dynamic'

export default async function DealsPage({
  searchParams,
}: { searchParams: Promise<{ new?: string; focus?: string }> }) {
  const [session, sp] = await Promise.all([requireSession(), searchParams])
  const [deals, picks] = await Promise.all([getDeals({ limit: 500 }), getPickLists()])

  return (
    <>
      <PageHeader
        title="Deals & dues ledger"
        description="Every closed deal, the fee it earned and whether that fee has landed."
        actions={isBackOffice(session.profile.role) ? <ExportMenu entity="deals" /> : undefined}
      />
      <DealsView
        deals={deals}
        picks={picks}
        canManageMoney={isBackOffice(session.profile.role)}
        role={session.profile.role}
        currentUserId={session.userId}
        defaultWindow={session.organization.default_payment_window_days}
        openNew={sp.new === '1'}
        focusId={sp.focus}
      />
    </>
  )
}
