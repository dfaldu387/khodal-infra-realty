import { NextResponse, type NextRequest } from 'next/server'
import { requireSession } from '@/lib/auth'
import { getInvoice } from '@/lib/queries'
import { renderInvoicePdf } from '@/lib/pdf/invoice'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireSession()
  const { id } = await params

  // RLS decides visibility; a miss here is a 404 either way.
  const invoice = await getInvoice(id)
  if (!invoice) {
    return NextResponse.json({ error: 'Invoice not found' }, { status: 404 })
  }

  const pdf = await renderInvoicePdf({ invoice, organization: session.organization })
  const inline = request.nextUrl.searchParams.get('inline') === '1'
  const filename = `${invoice.invoice_number.replace(/[^\w.-]+/g, '-')}.pdf`

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${filename}"`,
      'Content-Length': String(pdf.length),
      'Cache-Control': 'private, no-store',
    },
  })
}
