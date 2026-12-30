import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { PageHeader } from '@/components/page-header'
import { requireSession, isBackOffice } from '@/lib/auth'
import { IMPORT_ENTITIES } from '@/lib/import/schemas'
import { ImportWizard } from './import-wizard'

export const metadata: Metadata = { title: 'Import center' }

export default async function ImportPage() {
  const session = await requireSession()
  if (!isBackOffice(session.profile.role)) redirect('/dashboard')

  return (
    <>
      <PageHeader
        title="Import center"
        description="Bring the existing sheets across — Notion exports, Zoho Books CSVs, or anything from Excel."
      />
      <ImportWizard entities={IMPORT_ENTITIES} />
    </>
  )
}
