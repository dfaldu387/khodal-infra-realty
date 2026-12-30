import 'server-only'
import { createClient } from '@/lib/db/server'
import type {
  Builder, Customer, CustomerWithTotals, DashboardMetrics, DealStatus, DealWithRelations,
  Invoice, InvoiceStatus, InvoiceWithRelations, Payment, Profile, Property,
  ReminderLog, ReminderSchedule,
} from '@khodal/db/types'

const DEAL_SELECT = `
  *,
  customer:customers (id, name, email, phone, company_name),
  property:properties (id, title, city, listing_type, property_type),
  builder:builders (id, name),
  agent:profiles (id, full_name),
  invoices (id, invoice_number, status, balance_due, total_amount)
`

const INVOICE_SELECT = `
  *,
  customer:customers (id, name, email, phone, company_name, gstin, address, city, state, pincode),
  deal:deals (
    id, deal_number, deal_type, agreed_rent, deal_value, fee_type, fee_value, assigned_agent_id,
    property:properties (id, title, property_type, city)
  ),
  payments (*)
`

export async function getDashboardMetrics(): Promise<DashboardMetrics> {
  const db = await createClient()
  const { data } = await db.rpc('org_dashboard_metrics', {})
  const row = Array.isArray(data) ? data[0] : data

  return {
    total_billed: Number(row?.total_billed ?? 0),
    total_collected: Number(row?.total_collected ?? 0),
    outstanding: Number(row?.outstanding ?? 0),
    overdue_amount: Number(row?.overdue_amount ?? 0),
    overdue_count: Number(row?.overdue_count ?? 0),
    due_soon_count: Number(row?.due_soon_count ?? 0),
    paid_count: Number(row?.paid_count ?? 0),
    open_count: Number(row?.open_count ?? 0),
    recovery_rate: Number(row?.recovery_rate ?? 0),
  }
}

export interface InvoiceFilters {
  status?: InvoiceStatus[]
  search?: string
  customerId?: string
  from?: string
  to?: string
  limit?: number
}

export async function getInvoices(filters: InvoiceFilters = {}): Promise<InvoiceWithRelations[]> {
  const db = await createClient()
  let query = db
    .from('invoices')
    .select(INVOICE_SELECT)
    .order('due_date', { ascending: true })
    .limit(filters.limit ?? 500)

  if (filters.status?.length) query = query.in('status', filters.status)
  if (filters.customerId) query = query.eq('customer_id', filters.customerId)
  if (filters.from) query = query.gte('issue_date', filters.from)
  if (filters.to) query = query.lte('issue_date', filters.to)
  if (filters.search) query = query.ilike('invoice_number', `%${filters.search}%`)

  const { data, error } = await query
  if (error) throw new Error(error.message)
  return (data ?? []) as unknown as InvoiceWithRelations[]
}

export async function getInvoice(id: string): Promise<InvoiceWithRelations | null> {
  const db = await createClient()
  const { data } = await db.from('invoices').select(INVOICE_SELECT).eq('id', id).single()
  return (data as unknown as InvoiceWithRelations) ?? null
}

/** The due-soon / overdue work queue the dashboard leads with. */
export async function getDuesQueue(limit = 8): Promise<InvoiceWithRelations[]> {
  const db = await createClient()
  const { data } = await db
    .from('invoices')
    .select(INVOICE_SELECT)
    .in('status', ['overdue', 'due_soon', 'partially_paid', 'pending'])
    .gt('balance_due', 0)
    .order('due_date', { ascending: true })
    .limit(limit)

  return (data ?? []) as unknown as InvoiceWithRelations[]
}

export async function getDeals(filters: {
  status?: DealStatus[]; search?: string; agentId?: string; limit?: number
} = {}): Promise<DealWithRelations[]> {
  const db = await createClient()
  let query = db
    .from('deals')
    .select(DEAL_SELECT)
    .order('closed_on', { ascending: false })
    .limit(filters.limit ?? 500)

  if (filters.status?.length) query = query.in('status', filters.status)
  if (filters.agentId) query = query.eq('assigned_agent_id', filters.agentId)
  if (filters.search) query = query.ilike('deal_number', `%${filters.search}%`)

  const { data, error } = await query
  if (error) throw new Error(error.message)
  return (data ?? []) as unknown as DealWithRelations[]
}

export async function getDeal(id: string): Promise<DealWithRelations | null> {
  const db = await createClient()
  const { data } = await db.from('deals').select(DEAL_SELECT).eq('id', id).single()
  return (data as unknown as DealWithRelations) ?? null
}

export async function getProperties(): Promise<(Property & { builder: Pick<Builder, 'id' | 'name'> | null })[]> {
  const db = await createClient()
  const { data } = await db
    .from('properties')
    .select('*, builder:builders (id, name)')
    .eq('is_active', true)
    .order('created_at', { ascending: false })

  return (data ?? []) as unknown as (Property & { builder: Pick<Builder, 'id' | 'name'> | null })[]
}

export async function getBuilders(): Promise<(Builder & { property_count: number })[]> {
  const db = await createClient()
  const { data } = await db
    .from('builders')
    .select('*, properties(count)')
    .eq('is_active', true)
    .order('name')

  return (data ?? []).map((b) => {
    const row = b as unknown as Builder & { properties?: { count: number }[] }
    return { ...row, property_count: row.properties?.[0]?.count ?? 0 }
  })
}

/**
 * Customers with their money rolled up. Done in one pass over the
 * invoice rows rather than N queries, so the page stays one round trip.
 */
export async function getCustomersWithTotals(): Promise<CustomerWithTotals[]> {
  const db = await createClient()

  const [{ data: customers }, { data: invoices }, { data: deals }] = await Promise.all([
    db.from('customers').select('*').eq('is_active', true).order('name'),
    db.from('invoices').select('customer_id, total_amount, amount_paid, balance_due, status'),
    db.from('deals').select('customer_id'),
  ])

  const money = new Map<string, { billed: number; paid: number; out: number; open: number }>()
  for (const inv of (invoices ?? []) as Pick<Invoice,
    'customer_id' | 'total_amount' | 'amount_paid' | 'balance_due' | 'status'>[]) {
    if (inv.status === 'cancelled') continue
    const acc = money.get(inv.customer_id) ?? { billed: 0, paid: 0, out: 0, open: 0 }
    acc.billed += Number(inv.total_amount)
    acc.paid += Number(inv.amount_paid)
    acc.out += Number(inv.balance_due)
    if (Number(inv.balance_due) > 0) acc.open += 1
    money.set(inv.customer_id, acc)
  }

  const dealCount = new Map<string, number>()
  for (const d of (deals ?? []) as { customer_id: string }[]) {
    dealCount.set(d.customer_id, (dealCount.get(d.customer_id) ?? 0) + 1)
  }

  return ((customers ?? []) as Customer[]).map((c) => {
    const m = money.get(c.id)
    return {
      ...c,
      total_billed: m?.billed ?? 0,
      total_paid: m?.paid ?? 0,
      outstanding: m?.out ?? 0,
      open_invoices: m?.open ?? 0,
      deal_count: dealCount.get(c.id) ?? 0,
    }
  })
}

export async function getCustomer(id: string) {
  const db = await createClient()
  const [{ data: customer }, { data: invoices }, { data: deals }] = await Promise.all([
    db.from('customers').select('*').eq('id', id).single(),
    db.from('invoices').select(INVOICE_SELECT).eq('customer_id', id).order('issue_date', { ascending: false }),
    db.from('deals').select(DEAL_SELECT).eq('customer_id', id).order('closed_on', { ascending: false }),
  ])

  if (!customer) return null
  return {
    customer: customer as Customer,
    invoices: (invoices ?? []) as unknown as InvoiceWithRelations[],
    deals: (deals ?? []) as unknown as DealWithRelations[],
  }
}

export async function getStaff(): Promise<(Profile & { deal_count: number; fees_closed: number })[]> {
  const db = await createClient()
  const [{ data: profiles }, { data: deals }] = await Promise.all([
    db.from('profiles').select('*').order('created_at'),
    db.from('deals').select('assigned_agent_id, fee_amount, status'),
  ])

  const agg = new Map<string, { count: number; fees: number }>()
  for (const d of (deals ?? []) as { assigned_agent_id: string | null; fee_amount: number; status: string }[]) {
    if (!d.assigned_agent_id || d.status === 'cancelled') continue
    const acc = agg.get(d.assigned_agent_id) ?? { count: 0, fees: 0 }
    acc.count += 1
    acc.fees += Number(d.fee_amount)
    agg.set(d.assigned_agent_id, acc)
  }

  return ((profiles ?? []) as Profile[]).map((p) => ({
    ...p,
    deal_count: agg.get(p.id)?.count ?? 0,
    fees_closed: agg.get(p.id)?.fees ?? 0,
  }))
}

export async function getReminderSchedules(): Promise<ReminderSchedule[]> {
  const db = await createClient()
  const { data } = await db.from('reminder_schedules').select('*').order('offset_days')
  return (data ?? []) as ReminderSchedule[]
}

export async function getReminderLogs(limit = 100): Promise<(ReminderLog & {
  invoice: Pick<Invoice, 'id' | 'invoice_number' | 'status' | 'balance_due'> | null
})[]> {
  const db = await createClient()
  const { data } = await db
    .from('reminder_logs')
    .select('*, invoice:invoices (id, invoice_number, status, balance_due)')
    .order('sent_at', { ascending: false })
    .limit(limit)

  return (data ?? []) as unknown as (ReminderLog & {
    invoice: Pick<Invoice, 'id' | 'invoice_number' | 'status' | 'balance_due'> | null
  })[]
}

export async function getRecentPayments(limit = 8): Promise<(Payment & {
  invoice: Pick<Invoice, 'invoice_number'> | null
})[]> {
  const db = await createClient()
  const { data } = await db
    .from('payments')
    .select('*, invoice:invoices (invoice_number)')
    .order('created_at', { ascending: false })
    .limit(limit)

  return (data ?? []) as unknown as (Payment & { invoice: Pick<Invoice, 'invoice_number'> | null })[]
}

/** Lean lists for form dropdowns. */
export async function getPickLists() {
  const db = await createClient()
  const [{ data: customers }, { data: properties }, { data: builders }, { data: agents }] =
    await Promise.all([
      db.from('customers').select('id, name, company_name, customer_type').eq('is_active', true).order('name'),
      db.from('properties').select('id, title, city, listing_type, monthly_rent, price, builder_id, default_fee_type, default_fee_value').eq('is_active', true).order('title'),
      db.from('builders').select('id, name, default_fee_type, default_fee_value').eq('is_active', true).order('name'),
      db.from('profiles').select('id, full_name, role').eq('is_active', true).order('full_name'),
    ])

  return {
    customers: customers ?? [],
    properties: properties ?? [],
    builders: builders ?? [],
    agents: agents ?? [],
  }
}
