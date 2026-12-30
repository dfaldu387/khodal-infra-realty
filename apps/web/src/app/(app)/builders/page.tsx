import type { Metadata } from 'next'
import { PageHeader } from '@/components/page-header'
import { requireSession } from '@/lib/auth'
import { getBuilders } from '@/lib/queries'
import { BuildersView } from './builders-view'

export const metadata: Metadata = { title: 'Builders' }
export const dynamic = 'force-dynamic'

export default async function BuildersPage() {
  await requireSession()
  const builders = await getBuilders()

  return (
    <>
      <PageHeader
        title="Builders"
        description="Developers and owners you source stock from, with their default fee rule."
      />
      <BuildersView builders={builders} />
    </>
  )
}
