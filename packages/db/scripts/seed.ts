/**
 * Khodal Infra & Realty — demo seed
 *
 *   npm run seed            seed on top of whatever is there
 *   npm run seed -- --reset wipe this org's business rows first
 *
 * Needs DATABASE_URL in apps/web/.env.local (written by `npm run db:setup`).
 *
 * ---------------------------------------------------------------------
 * EVERYTHING BELOW IS SAMPLE DATA, not real records. Customer emails all
 * point at example.com on purpose, so a demo reminder run can never post
 * mail to a real inbox. Swap in live data only after you have pointed
 * RESEND_FROM_EMAIL at a domain you control.
 * ---------------------------------------------------------------------
 */
import './env'
import { createUser, deleteUser } from '../src/accounts'
import { getPool } from '../src/pool'
import { DbClient } from '../src/query'

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set. Run `npm run db:setup` first.')
  process.exit(1)
}

const db = new DbClient({ kind: 'owner' })

const RESET = process.argv.includes('--reset')
const PASSWORD = process.env.SEED_PASSWORD ?? 'FeePulse#2026'

// UTC throughout, so seeding late at night can't shift every date by a day.
const today = new Date()
const iso = (offsetDays: number) => {
  const d = new Date(`${today.toISOString().slice(0, 10)}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + offsetDays)
  return d.toISOString().slice(0, 10)
}

async function main() {
  console.log('\n  Khodal Infra & Realty — seeding demo data\n')

  /* ------------------------------------------------- 1. organization */
  const slug = 'khodal-infra-realty-demo'
  let { data: org } = await db.from('organizations').select('*').eq('slug', slug).maybeSingle()

  if (!org) {
    const { data, error } = await db.from('organizations').insert({
      name: 'Khodal Infra & Realty',
      slug,
      legal_name: 'Khodal Infra & Realty',
      tagline: 'Your Trusted Real Estate Partner',
      address_line1: 'Kalawad Road',
      city: 'Rajkot',
      state: 'Gujarat',
      pincode: '360005',
      country: 'India',
      phone: '+91 98765 43210',
      email: 'accounts@khodalinfra.example.com',
      invoice_prefix: 'KIR',
      invoice_next_number: 1,
      default_payment_window_days: 7,
      default_tax_rate: 0,
      bank_name: 'Bank of Baroda',
      bank_account_name: 'KHODAL INFRA & REALTY',
      bank_account_no: '1234567890123',
      bank_ifsc: 'BARB0RAJKOT',
      signatory_name: 'Harsh Vekariya',
      signatory_title: 'Founder',
      invoice_terms: [
        'This invoice is issued towards professional brokerage / consultancy services rendered by Khodal Infra & Realty.',
        'The brokerage fee is payable immediately upon successful completion of the transaction, unless otherwise agreed in writing.',
        'Brokerage / consultancy charges are strictly non-refundable under any circumstances once the deal is concluded.',
        'Delayed payments may attract applicable interest and / or additional charges as per mutual agreement.',
        'This invoice is generated for accounting purposes and shall be treated as a valid payment demand.',
        'Any dispute arising out of this invoice shall be subject to the jurisdiction of Rajkot, Gujarat only.',
        'Payment once made shall be deemed as acceptance of the above terms and conditions.',
      ].join('\n'),
    }).select('*').single()

    if (error) throw error
    org = data
    console.log(`  + organization  ${org.name}`)
  } else {
    console.log(`  = organization  ${org.name} (exists)`)
  }

  const orgId = org.id

  if (RESET) {
    console.log('  ! --reset: clearing business rows for this org')
    for (const table of ['reminder_logs', 'payments', 'invoices', 'deals',
                         'properties', 'customers', 'builders', 'audit_logs'] as const) {
      await db.from(table).delete().eq('organization_id', orgId)
    }
    await db.from('organizations').update({ invoice_next_number: 1, deal_next_number: 1 }).eq('id', orgId)
  }

  const { error: rulesError } = await db.rpc('seed_default_reminder_rules', { p_org_id: orgId })
  console.log(rulesError
    ? '  = reminder rules  (already present)'
    : '  + reminder rules  T-3 / due / +2 / +7')

  /* ------------------------------------------------------- 2. people */
  const TEAM = [
    { email: 'harsh@khodalinfra.example.com', name: 'Harsh Vekariya', role: 'admin' as const, commission: 0 },
    { email: 'nikunj@khodalinfra.example.com', name: 'Nikunj Pandya', role: 'agent' as const, commission: 25 },
    { email: 'ravi@khodalinfra.example.com', name: 'Ravi Devmurari', role: 'agent' as const, commission: 20 },
    { email: 'accounts@khodalinfra.example.com', name: 'Nisha Patel', role: 'accounts' as const, commission: 0 },
  ]

  if (RESET) {
    const wanted = new Set(TEAM.map((t) => t.email))
    const { data: existing } = await db
      .from('profiles').select('id, full_name, email').eq('organization_id', orgId)
    for (const row of existing ?? []) {
      const email = row.email
      if (email.endsWith('@khodalinfra.example.com') && !wanted.has(email)) {
        await deleteUser(row.id)
        console.log(`  - removed stale demo user  ${row.full_name}`)
      }
    }
  }

  const staffIds: Record<string, string> = {}

  for (const member of TEAM) {
    const { data: existing } = await db.from('profiles')
      .select('id').eq('organization_id', orgId).eq('email', member.email).maybeSingle()

    if (existing) {
      staffIds[member.role === 'agent' ? member.name : member.role] = existing.id
      staffIds[member.email] = existing.id
      console.log(`  = user          ${member.name}`)
      continue
    }

    const userId = await createUser({
      email: member.email,
      password: PASSWORD,
      meta: { full_name: member.name, role: member.role, organization_id: orgId },
    })

    // The trigger makes the profile; make sure the role and org stuck.
    await db.from('profiles').update({
      organization_id: orgId,
      role: member.role,
      full_name: member.name,
      commission_rate: member.commission,
    }).eq('id', userId)

    staffIds[member.email] = userId
    console.log(`  + user          ${member.name}  (${member.role})`)
  }

  const harsh = staffIds['harsh@khodalinfra.example.com']
  const nikunj = staffIds['nikunj@khodalinfra.example.com'] ?? harsh
  const ravi = staffIds['ravi@khodalinfra.example.com'] ?? harsh

  /* ----------------------------------------------------- 3. builders */
  const builderRows = [
    { name: 'Samrat Industrial Estate', contact_person: 'Jignesh Patel', phone: '9824012345', city: 'Rajkot', default_fee_type: 'percent' as const, default_fee_value: 50 },
    { name: 'Ruda Developers', contact_person: 'Bhavik Kacha', phone: '9825098765', city: 'Rajkot', default_fee_type: 'percent' as const, default_fee_value: 50 },
    { name: 'Swati Infra', contact_person: 'Haji Sadam', phone: '9898011223', city: 'Rajkot', default_fee_type: 'percent' as const, default_fee_value: 2 },
    { name: 'Chhattar Estates', contact_person: 'Chandubhai Vora', phone: '9879955443', city: 'Morbi', default_fee_type: 'percent' as const, default_fee_value: 50 },
  ]

  const builders: Record<string, string> = {}
  for (const b of builderRows) {
    const { data } = await db.from('builders')
      .upsert({ ...b, organization_id: orgId }, { onConflict: 'organization_id,name' })
      .select('id, name').single()
    if (data) builders[data.name] = data.id
  }
  console.log(`  + builders      ${Object.keys(builders).length}`)

  /* --------------------------------------------------- 4. properties */
  // Shaped after the agency's Notion "All Properties" library: mostly
  // industrial sheds and commercial space around Rajkot and Morbi.
  const propertyRows = [
    { code: 'KIR-P-001', title: 'Alap B — Limda Chowk commercial unit', property_type: 'commercial' as const, listing_type: 'rent' as const, locality: 'Limda Chowk', city: 'Rajkot', area_sqft: 1200, monthly_rent: 45000, status: 'rented' as const, builder: null },
    { code: 'KIR-P-002', title: 'Chhattar — GIDC Morbi Highway shed', property_type: 'industrial' as const, listing_type: 'rent' as const, locality: 'GIDC Morbi Highway', city: 'Morbi', area_sqft: 8000, monthly_rent: 50000, status: 'rented' as const, builder: 'Chhattar Estates' },
    { code: 'KIR-P-003', title: 'Samrat — near Rani Oil industrial plot', property_type: 'industrial' as const, listing_type: 'sale' as const, locality: 'Aji GIDC', city: 'Rajkot', area_sqft: 14000, price: 8500000, status: 'available' as const, builder: 'Samrat Industrial Estate' },
    { code: 'KIR-P-004', title: 'Bus Stand opposite — showroom space', property_type: 'shop' as const, listing_type: 'rent' as const, locality: 'Dhebar Road', city: 'Rajkot', area_sqft: 900, monthly_rent: 60000, status: 'under_negotiation' as const, builder: null },
    { code: 'KIR-P-005', title: 'Hostel block — near Race Course', property_type: 'residential' as const, listing_type: 'rent' as const, locality: 'Race Course Ring Road', city: 'Rajkot', area_sqft: 4500, monthly_rent: 85000, status: 'available' as const, builder: null },
    { code: 'KIR-P-006', title: 'Ruda — near Khatushyam Temple plot', property_type: 'land' as const, listing_type: 'sale' as const, locality: 'Khatushyam Temple Road', city: 'Rajkot', area_sqft: 21000, price: 12500000, status: 'available' as const, builder: 'Ruda Developers' },
    { code: 'KIR-P-007', title: 'Ruda — Transport Nagar godown', property_type: 'warehouse' as const, listing_type: 'rent' as const, locality: 'Transport Nagar', city: 'Rajkot', area_sqft: 6200, monthly_rent: 38000, status: 'rented' as const, builder: 'Ruda Developers' },
    { code: 'KIR-P-008', title: 'Samrat — Maruti Industries unit', property_type: 'industrial' as const, listing_type: 'rent' as const, locality: 'Shapar Veraval', city: 'Rajkot', area_sqft: 5400, monthly_rent: 42000, status: 'rented' as const, builder: 'Samrat Industrial Estate' },
    { code: 'KIR-P-009', title: 'Swati — Krushnagar Industries shed', property_type: 'industrial' as const, listing_type: 'sale' as const, locality: 'Krushnagar', city: 'Rajkot', area_sqft: 9800, price: 6200000, status: 'sold' as const, builder: 'Swati Infra' },
    { code: 'KIR-P-010', title: 'Aji Amul Circle — office floor', property_type: 'office' as const, listing_type: 'rent' as const, locality: 'Aji Amul Circle', city: 'Rajkot', area_sqft: 2100, monthly_rent: 55000, status: 'available' as const, builder: null },
  ]

  const properties: Record<string, string> = {}
  for (const p of propertyRows) {
    const { builder, ...rest } = p
    const { data } = await db.from('properties')
      .upsert({
        ...rest,
        organization_id: orgId,
        state: 'Gujarat',
        builder_id: builder ? builders[builder] : null,
        default_fee_type: rest.listing_type === 'rent' ? 'percent' : 'percent',
        default_fee_value: rest.listing_type === 'rent' ? 50 : 2,
      }, { onConflict: 'organization_id,code' })
      .select('id, code').single()
    if (data?.code) properties[data.code] = data.id
  }
  console.log(`  + properties    ${Object.keys(properties).length}`)

  /* ---------------------------------------------------- 5. customers */
  const customerRows = [
    { name: 'Chandni Machines Ltd.', company_name: 'Chandni Machines Ltd.', customer_type: 'tenant' as const, email: 'accounts@chandnimachines.example.com', phone: '9820722802', city: 'Mumbai', state: 'Maharashtra', address: '108/109, TV Industrial Estate, 52 S.K. Ahire Marg, Worli', pincode: '400030' },
    { name: 'Resi Sardhara', company_name: null, customer_type: 'tenant' as const, email: 'resi.sardhara@example.com', phone: '9825511234', city: 'Rajkot', state: 'Gujarat', address: 'Dwarika Heights, near HG Doshi Hospital' },
    { name: 'Mr. Amitbhai Dal', company_name: null, customer_type: 'buyer' as const, email: 'amit.dal@example.com', phone: '9879941174', city: 'Rajkot', state: 'Gujarat', address: 'Pedak Road', pincode: '360003' },
    { name: 'Manav Ramani', company_name: null, customer_type: 'tenant' as const, email: 'manav.ramani@example.com', phone: '9913030136', city: 'Rajkot', state: 'Gujarat' },
    { name: 'Devin Vadher', company_name: 'Vadher Ceramics', customer_type: 'tenant' as const, email: 'devin.vadher@example.com', phone: '9824477661', city: 'Morbi', state: 'Gujarat' },
    { name: 'Mr. Maheshbhai Bharwad', company_name: null, customer_type: 'landlord' as const, email: 'mahesh.bharwad@example.com', phone: '9426712233', city: 'Rajkot', state: 'Gujarat' },
    { name: 'Tejash Vekariya', company_name: 'Tejash Engineering', customer_type: 'buyer' as const, email: 'tejash@example.com', phone: '9558899001', city: 'Rajkot', state: 'Gujarat' },
    { name: 'Raju Solanki', company_name: null, customer_type: 'tenant' as const, email: null, phone: '9099112233', city: 'Rajkot', state: 'Gujarat' },
  ]

  const customers: Record<string, string> = {}
  for (const c of customerRows) {
    const { data: existing } = await db.from('customers')
      .select('id').eq('organization_id', orgId).eq('name', c.name).maybeSingle()

    if (existing) { customers[c.name] = existing.id; continue }

    const { data } = await db.from('customers')
      .insert({ ...c, organization_id: orgId }).select('id, name').single()
    if (data) customers[data.name] = data.id
  }
  console.log(`  + customers     ${Object.keys(customers).length}`)

  /* ------------------------------------------ 6. deals + invoices    */
  // Each row is written to land on a specific badge, so the dashboard
  // shows every state the agency will actually meet.
  const scenarios = [
    { customer: 'Chandni Machines Ltd.', property: 'KIR-P-002', agent: nikunj, type: 'rent' as const, rent: 50000, feePct: 50, closed: -12, window: 7, invoice: true, paid: 25000, label: 'settled in full' },
    { customer: 'Resi Sardhara', property: 'KIR-P-001', agent: ravi, type: 'rent' as const, rent: 45000, feePct: 50, closed: -9, window: 7, invoice: true, paid: 10000, label: 'partially paid' },
    { customer: 'Mr. Amitbhai Dal', property: 'KIR-P-009', agent: harsh, type: 'sale' as const, value: 6200000, feePct: 1, closed: -24, window: 15, invoice: true, paid: 2000, label: 'overdue, part paid' },
    { customer: 'Manav Ramani', property: 'KIR-P-008', agent: nikunj, type: 'rent' as const, rent: 42000, feePct: 50, closed: -3, window: 7, invoice: true, paid: 0, label: 'due soon' },
    { customer: 'Devin Vadher', property: 'KIR-P-007', agent: ravi, type: 'rent' as const, rent: 38000, feePct: 50, closed: -1, window: 10, invoice: true, paid: 0, label: 'pending' },
    { customer: 'Tejash Vekariya', property: 'KIR-P-003', agent: harsh, type: 'sale' as const, value: 8500000, feePct: 2, closed: -30, window: 7, invoice: true, paid: 0, label: 'badly overdue' },
    { customer: 'Mr. Maheshbhai Bharwad', property: 'KIR-P-005', agent: nikunj, type: 'rent' as const, rent: 85000, feePct: 50, closed: 0, window: 7, invoice: false, paid: 0, label: 'no invoice yet' },
    { customer: 'Raju Solanki', property: 'KIR-P-004', agent: ravi, type: 'rent' as const, rent: 60000, feePct: 50, closed: -2, window: 7, invoice: true, paid: 0, label: 'open, no email on file' },
  ]

  let dealCount = 0, invoiceCount = 0, paymentCount = 0

  for (const s of scenarios) {
    const base = s.type === 'rent' ? s.rent! : s.value!
    const fee = Math.round((base * s.feePct) / 100 * 100) / 100

    const { data: deal, error: dealError } = await db.from('deals').insert({
      organization_id: orgId,
      customer_id: customers[s.customer],
      property_id: properties[s.property] ?? null,
      assigned_agent_id: s.agent,
      created_by: harsh,
      deal_type: s.type,
      deal_value: s.type === 'sale' ? s.value : null,
      agreed_rent: s.type === 'rent' ? s.rent : null,
      lease_months: s.type === 'rent' ? 11 : null,
      fee_type: 'percent',
      fee_value: s.feePct,
      fee_amount: fee,
      payment_window_days: s.window,
      closed_on: iso(s.closed),
      status: s.invoice ? 'invoiced' : 'active',
      notes: `Demo scenario — ${s.label}`,
    }).select('*').single()

    if (dealError || !deal) { console.warn(`  ! deal failed for ${s.customer}: ${dealError?.message}`); continue }
    dealCount++

    if (!s.invoice) continue

    // Numbering comes from the same RPC the app uses, so the sequence
    // and the organizations.invoice_next_number counter stay in step.
    const { data: number } = await db.rpc('next_invoice_number', { p_org_id: orgId })
    const issue = iso(s.closed)
    const due = iso(s.closed + s.window)

    const { data: invoice, error: invError } = await db.from('invoices').insert({
      organization_id: orgId,
      deal_id: deal.id,
      customer_id: deal.customer_id,
      invoice_number: number as string,
      issue_date: issue,
      due_date: due,
      description: s.type === 'rent'
        ? 'Professional brokerage services — leasing'
        : 'Professional brokerage services — sale',
      subtotal: fee,
      tax_rate: 0,
      tax_amount: 0,
      total_amount: fee,
      amount_paid: 0,
      balance_due: fee,
      status: 'pending',
      created_by: harsh,
    }).select('*').single()

    if (invError || !invoice) { console.warn(`  ! invoice failed: ${invError?.message}`); continue }
    invoiceCount++

    if (s.paid > 0) {
      await db.from('payments').insert({
        organization_id: orgId,
        invoice_id: invoice.id,
        amount: s.paid,
        paid_on: iso(Math.min(s.closed + 3, 0)),
        method: s.paid >= fee ? 'neft' : 'upi',
        reference: s.paid >= fee ? 'NEFT/BOB/88213' : 'UPI/9876543210@okaxis',
        recorded_by: harsh,
      })
      paymentCount++
    }

    // One call, and balance_due / status / settled_at all fall out of it.
    await db.rpc('recalc_invoice', { p_invoice_id: invoice.id })
  }

  // Age everything into due_soon / overdue exactly as the cron would.
  const { data: aged } = await db.rpc('refresh_invoice_statuses', { p_org_id: orgId })

  console.log(`  + deals         ${dealCount}`)
  console.log(`  + invoices      ${invoiceCount}`)
  console.log(`  + payments      ${paymentCount}`)
  console.log(`  + statuses aged ${aged ?? 0}`)

  const { data: metrics } = await db.rpc('org_dashboard_metrics', { p_org_id: orgId })
  const m = Array.isArray(metrics) ? metrics[0] : metrics

  console.log(`
  ────────────────────────────────────────────────
   Billed       ₹${Number(m?.total_billed ?? 0).toLocaleString('en-IN')}
   Collected    ₹${Number(m?.total_collected ?? 0).toLocaleString('en-IN')}
   Outstanding  ₹${Number(m?.outstanding ?? 0).toLocaleString('en-IN')}
   Overdue      ${m?.overdue_count ?? 0} invoice(s)
   Recovery     ${Number(m?.recovery_rate ?? 0).toFixed(1)}%
  ────────────────────────────────────────────────

   Sign in at http://localhost:3000/login

     admin     harsh@khodalinfra.example.com
     accounts  accounts@khodalinfra.example.com
     agent     nikunj@khodalinfra.example.com
     password  ${PASSWORD}

   All addresses are example.com — no demo email can reach a real inbox.
`)
}

main()
  .catch((err) => {
    console.error('\n  seed failed:', err instanceof Error ? err.message : err)
    process.exitCode = 1
  })
  .finally(() => getPool().end())
