import { NextResponse, type NextRequest } from 'next/server'
import { requireSession } from '@/lib/auth'
import { readReceipt } from '@/lib/receipts'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Looks only in the caller's own organization folder. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ name: string }> },
) {
  const session = await requireSession()
  const { name } = await params

  const receipt = await readReceipt(session.profile.organization_id, name)
  if (!receipt) return NextResponse.json({ error: 'Receipt not found' }, { status: 404 })

  return new NextResponse(new Uint8Array(receipt.body), {
    headers: {
      'Content-Type': receipt.type,
      'Content-Disposition': 'inline',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  })
}
