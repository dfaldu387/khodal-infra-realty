/**
 * Renders a sample invoice PDF and the three Excel exports to ./tmp-out
 * so the artefacts can be eyeballed without a database.
 *   npx tsx --tsconfig tsconfig.smoke.json scripts/smoke-outputs.ts
 */
import fs from 'node:fs'
import path from 'node:path'
import { renderInvoicePdf } from '../src/lib/pdf/invoice'
import {
  buildCustomersWorkbook, buildDealsWorkbook, buildInvoicesWorkbook,
} from '../src/lib/xlsx/export'
import type {
  CustomerWithTotals, DealWithRelations, InvoiceWithRelations, Organization,
} from '@khodal/db/types'

const org: Organization = {
  id: 'org', name: 'Khodal Infra & Realty', slug: 'khodal',
  legal_name: 'Khodal Infra & Realty', logo_url: null,
  tagline: 'Your Trusted Real Estate Partner',
  address_line1: 'Kalawad Road', address_line2: null, city: 'Rajkot',
  state: 'Gujarat', pincode: '360005', country: 'India',
  phone: '+91 98765 43210', email: 'accounts@khodalinfra.example.com', website: null,
  gstin: '24ABCDE1234F1Z5', pan: 'ABCDE1234F',
  bank_name: 'Bank of Baroda', bank_account_name: 'KHODAL INFRA & REALTY',
  bank_account_no: '1234567890123', bank_ifsc: 'BARB0RAJKOT',
  currency: 'INR', locale: 'en-IN', invoice_prefix: 'KIR', invoice_next_number: 3, deal_next_number: 1,
  default_payment_window_days: 7, default_tax_rate: 0,
  invoice_terms: null, signatory_name: 'Harsh Vekariya', signatory_title: 'Founder',
  created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
}

function invoice(over: Partial<InvoiceWithRelations> = {}): InvoiceWithRelations {
  return {
    id: 'inv-1', organization_id: 'org', deal_id: 'deal-1', customer_id: 'cust-1',
    invoice_number: 'KIR/1', status: 'paid',
    issue_date: '2026-08-01', due_date: '2026-08-08',
    description: 'Professional brokerage services — leasing',
    subtotal: 25000, tax_rate: 0, tax_amount: 0, total_amount: 25000,
    amount_paid: 25000, balance_due: 0, reminders_paused: false,
    notes: null, terms: null, settled_at: '2026-08-05T10:00:00Z',
    created_by: null, created_at: '2026-08-01T00:00:00Z', updated_at: '2026-08-05T00:00:00Z',
    customer: {
      id: 'cust-1', name: 'Rishi Mehta', email: 'accounts@chandnimachines.example.com',
      phone: '9820722802', company_name: 'Chandni Machines Ltd.', gstin: '27AABCU9603R1ZM',
      address: '108/109, TV Industrial Estate, 52 S.K. Ahire Marg, Worli',
      city: 'Mumbai', state: 'Maharashtra', pincode: '400030',
    },
    deal: {
      id: 'deal-1', deal_number: 'D-260001', deal_type: 'rent',
      agreed_rent: 50000, deal_value: null, fee_type: 'percent', fee_value: 50,
      assigned_agent_id: null,
      property: { id: 'p1', title: 'Chhattar — GIDC Morbi Highway shed', property_type: 'industrial', city: 'Morbi' },
    },
    payments: [],
    ...over,
  }
}

async function main() {
  const out = path.join(process.cwd(), 'tmp-out')
  fs.mkdirSync(out, { recursive: true })

  const paidPdf = await renderInvoicePdf({ invoice: invoice(), organization: org })
  fs.writeFileSync(path.join(out, 'invoice-paid.pdf'), paidPdf)

  const openPdf = await renderInvoicePdf({
    invoice: invoice({
      id: 'inv-2', invoice_number: 'KIR/2', status: 'overdue',
      amount_paid: 10000, balance_due: 15000, settled_at: null,
      tax_rate: 18, tax_amount: 4500, total_amount: 29500,
    }),
    organization: org,
  })
  fs.writeFileSync(path.join(out, 'invoice-overdue.pdf'), openPdf)

  const invoices = [invoice(), invoice({ id: 'i2', invoice_number: 'KIR/2', status: 'overdue', amount_paid: 0, balance_due: 25000, due_date: '2026-07-01' })]
  fs.writeFileSync(path.join(out, 'invoices.xlsx'), await buildInvoicesWorkbook(invoices, org))

  const customers: CustomerWithTotals[] = [{
    id: 'c1', organization_id: 'org', name: 'Chandni Machines Ltd.',
    email: 'accounts@chandnimachines.example.com', phone: '9820722802', alt_phone: null,
    customer_type: 'tenant', company_name: 'Chandni Machines Ltd.', gstin: '27AABCU9603R1ZM',
    address: 'Worli', city: 'Mumbai', state: 'Maharashtra', pincode: '400030',
    notes: null, is_active: true, created_at: '', updated_at: '',
    total_billed: 25000, total_paid: 25000, outstanding: 0, deal_count: 1, open_invoices: 0,
  }, {
    id: 'c2', organization_id: 'org', name: 'Tejash Vekariya',
    email: 'tejash@example.com', phone: '9558899001', alt_phone: null,
    customer_type: 'buyer', company_name: null, gstin: null,
    address: null, city: 'Rajkot', state: 'Gujarat', pincode: null,
    notes: null, is_active: true, created_at: '', updated_at: '',
    total_billed: 170000, total_paid: 0, outstanding: 170000, deal_count: 1, open_invoices: 1,
  }]
  fs.writeFileSync(path.join(out, 'customers.xlsx'), await buildCustomersWorkbook(customers, org))

  const deals: DealWithRelations[] = [{
    id: 'deal-1', organization_id: 'org', deal_number: 'D-260001',
    builder_id: null, property_id: 'p1', customer_id: 'c1', assigned_agent_id: 'a1',
    deal_type: 'rent', status: 'completed', deal_value: null, agreed_rent: 50000,
    lease_months: 11, fee_type: 'percent', fee_value: 50, fee_amount: 25000,
    payment_window_days: 7, closed_on: '2026-08-01', notes: null, created_by: null,
    created_at: '', updated_at: '',
    customer: { id: 'c1', name: 'Chandni Machines Ltd.', email: null, phone: null, company_name: 'Chandni Machines Ltd.' },
    property: { id: 'p1', title: 'Chhattar — GIDC Morbi Highway shed', city: 'Morbi', listing_type: 'rent', property_type: 'industrial' },
    builder: { id: 'b1', name: 'Chhattar Estates' },
    agent: { id: 'a1', full_name: 'Nikunj Pandya' },
    invoices: [{ id: 'i1', invoice_number: 'KIR/1', status: 'paid', balance_due: 0, total_amount: 25000 }],
  }]
  fs.writeFileSync(path.join(out, 'deals.xlsx'), await buildDealsWorkbook(deals, org))

  for (const f of fs.readdirSync(out)) {
    const size = fs.statSync(path.join(out, f)).size
    const head = fs.readFileSync(path.join(out, f)).subarray(0, 4)
    const magic = f.endsWith('.pdf') ? head.toString('latin1') : head.toString('latin1').slice(0, 2)
    console.log(`  ${f.padEnd(22)} ${String(size).padStart(7)} bytes   magic=${JSON.stringify(magic)}`)
  }
}

main().catch((e) => { console.error(e); process.exit(1) })
