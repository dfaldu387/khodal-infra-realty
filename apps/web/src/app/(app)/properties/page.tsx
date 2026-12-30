import type { Metadata } from 'next'
import { PageHeader } from '@/components/page-header'
import { requireSession } from '@/lib/auth'
import { getBuilders, getProperties } from '@/lib/queries'
import { PropertiesView } from './properties-view'

export const metadata: Metadata = { title: 'Properties' }
export const dynamic = 'force-dynamic'

export default async function PropertiesPage({
  searchParams,
}: { searchParams: Promise<{ new?: string; focus?: string }> }) {
  await requireSession()
  const [properties, builders, sp] = await Promise.all([
    getProperties(), getBuilders(), searchParams,
  ])

  return (
    <>
      <PageHeader
        title="Properties"
        description="Listings you broker, with the fee rule that applies to each."
      />
      <PropertiesView
        properties={properties}
        builders={builders.map((b) => ({ id: b.id, name: b.name }))}
        openNew={sp.new === '1'}
        focusId={sp.focus}
      />
    </>
  )
}
