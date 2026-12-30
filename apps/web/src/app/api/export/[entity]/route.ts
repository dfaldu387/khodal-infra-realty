import { NextResponse, type NextRequest } from 'next/server'
import { requireSession, isBackOffice } from '@/lib/auth'
import { getCustomersWithTotals, getDeals, getInvoices } from '@/lib/queries'
import {
  buildCustomersWorkbook, buildDealsWorkbook, buildInvoicesWorkbook,
} from '@/lib/xlsx/export'
import type { DealStatus, InvoiceStatus } from '@khodal/db/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ entity: string }> },
) {
  const session = await requireSession()
  if (!isBackOffice(session.profile.role)) {
    return NextResponse.json({ error: 'Your role cannot export data.' }, { status: 403 })
  }

  const { entity } = await params
  const sp = request.nextUrl.searchParams
  const stamp = new Date().toISOString().slice(0, 10)
  const slug = session.organization.slug

  let buffer: Buffer
  let filename: string

  switch (entity) {
    case 'invoices': {
      const statusParam = sp.get('status')
      const invoices = await getInvoices({
        status: statusParam ? (statusParam.split(',') as InvoiceStatus[]) : undefined,
        from: sp.get('from') ?? undefined,
        to: sp.get('to') ?? undefined,
        limit: 10_000,
      })
      buffer = await buildInvoicesWorkbook(invoices, session.organization)
      filename = `${slug}-invoices-${stamp}.xlsx`
      break
    }
    case 'customers': {
      const customers = await getCustomersWithTotals()
      buffer = await buildCustomersWorkbook(customers, session.organization)
      filename = `${slug}-customers-${stamp}.xlsx`
      break
    }
    case 'deals': {
      const statusParam = sp.get('status')
      const deals = await getDeals({
        status: statusParam ? (statusParam.split(',') as DealStatus[]) : undefined,
        limit: 10_000,
      })
      buffer = await buildDealsWorkbook(deals, session.organization)
      filename = `${slug}-deals-${stamp}.xlsx`
      break
    }
    default:
      return NextResponse.json(
        { error: `Unknown export "${entity}". Use invoices, customers or deals.` },
        { status: 400 },
      )
  }

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      'Content-Type': XLSX_MIME,
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': String(buffer.length),
      'Cache-Control': 'private, no-store',
    },
  })
}
