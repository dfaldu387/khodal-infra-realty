import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/db/server'
import { requireSession } from '@/lib/auth'

export const dynamic = 'force-dynamic'

interface Hit {
  id: string
  type: 'customer' | 'property' | 'deal' | 'invoice'
  title: string
  subtitle: string | null
  amount: number | null
  href: string
}

/** Powers ⌘K. RLS keeps every branch inside the caller's tenant. */
export async function GET(request: NextRequest) {
  await requireSession()

  const q = request.nextUrl.searchParams.get('q')?.trim() ?? ''
  if (q.length < 2) return NextResponse.json({ results: [] })

  const like = `%${q}%`
  const db = await createClient()

  const [invoices, deals, customers, properties] = await Promise.all([
    db.from('invoices')
      .select('id, invoice_number, balance_due, status, customer:customers(name)')
      .ilike('invoice_number', like).limit(5),
    db.from('deals')
      .select('id, deal_number, fee_amount, deal_type, customer:customers(name)')
      .ilike('deal_number', like).limit(5),
    db.from('customers')
      .select('id, name, company_name, phone, city')
      .anyIlike(['name', 'company_name', 'phone'], like).limit(6),
    db.from('properties')
      .select('id, title, city, listing_type, price, monthly_rent')
      .anyIlike(['title', 'locality', 'code'], like).limit(6),
  ])

  const results: Hit[] = []

  for (const row of invoices.data ?? []) {
    const customer = row.customer as unknown as { name: string } | null
    results.push({
      id: row.id, type: 'invoice', title: row.invoice_number,
      subtitle: customer?.name ?? null, amount: Number(row.balance_due),
      href: `/invoices?focus=${row.id}`,
    })
  }
  for (const row of deals.data ?? []) {
    const customer = row.customer as unknown as { name: string } | null
    results.push({
      id: row.id, type: 'deal', title: row.deal_number,
      subtitle: [customer?.name, row.deal_type === 'rent' ? 'Rent' : 'Sale'].filter(Boolean).join(' · '),
      amount: Number(row.fee_amount), href: `/deals?focus=${row.id}`,
    })
  }
  for (const row of customers.data ?? []) {
    results.push({
      id: row.id, type: 'customer', title: row.name,
      subtitle: [row.company_name, row.city, row.phone].filter(Boolean).join(' · ') || null,
      amount: null, href: `/customers/${row.id}`,
    })
  }
  for (const row of properties.data ?? []) {
    results.push({
      id: row.id, type: 'property', title: row.title,
      subtitle: [row.city, row.listing_type === 'rent' ? 'For rent' : 'For sale'].filter(Boolean).join(' · ') || null,
      amount: row.listing_type === 'rent' ? Number(row.monthly_rent ?? 0) : Number(row.price ?? 0),
      href: `/properties?focus=${row.id}`,
    })
  }

  return NextResponse.json({ results })
}
