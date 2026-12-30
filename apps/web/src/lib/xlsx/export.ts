import 'server-only'
import ExcelJS from 'exceljs'
import type {
  CustomerWithTotals, DealWithRelations, InvoiceWithRelations, Organization,
} from '@khodal/db/types'
import { INVOICE_STATUS_META, DEAL_STATUS_META } from '@/lib/constants'

const INR_FMT = '[$₹-en-IN]#,##0.00'
/**
 * Dates are built at UTC midnight on purpose: ExcelJS turns a JS Date into
 * an Excel serial through UTC, so a local midnight in IST (= 18:30 UTC the
 * day before) would print every date one day early.
 */
const DATE_FMT = 'dd-mmm-yyyy'

interface Column {
  header: string
  key: string
  width: number
  style?: Partial<ExcelJS.Style>
}

function newBook(organization: Organization) {
  const wb = new ExcelJS.Workbook()
  wb.creator = organization.name
  wb.company = organization.legal_name ?? organization.name
  wb.created = new Date()
  return wb
}

function styleSheet(ws: ExcelJS.Worksheet, columns: Column[], title: string, subtitle: string) {
  // Title band above the table.
  ws.mergeCells(1, 1, 1, columns.length)
  const titleCell = ws.getCell(1, 1)
  titleCell.value = title
  titleCell.font = { bold: true, size: 14, color: { argb: 'FF111827' } }
  titleCell.alignment = { vertical: 'middle' }
  ws.getRow(1).height = 24

  ws.mergeCells(2, 1, 2, columns.length)
  const subCell = ws.getCell(2, 1)
  subCell.value = subtitle
  subCell.font = { size: 9, color: { argb: 'FF6B7280' } }
  ws.getRow(2).height = 14

  ws.getRow(3).height = 6

  const headerRow = ws.getRow(4)
  columns.forEach((col, i) => {
    const cell = headerRow.getCell(i + 1)
    cell.value = col.header
    cell.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF15161A' } }
    cell.alignment = { vertical: 'middle', horizontal: 'left' }
    cell.border = { bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } } }
  })
  headerRow.height = 20

  ws.columns = columns.map((c) => ({ key: c.key, width: c.width, style: c.style }))
  // ws.columns assignment resets widths only; re-apply the header text.
  columns.forEach((col, i) => { ws.getCell(4, i + 1).value = col.header })

  ws.views = [{ state: 'frozen', ySplit: 4 }]
  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: columns.length } }
}

function zebra(ws: ExcelJS.Worksheet, firstDataRow: number, colCount: number) {
  for (let r = firstDataRow; r <= ws.rowCount; r++) {
    if ((r - firstDataRow) % 2 === 1) {
      for (let c = 1; c <= colCount; c++) {
        ws.getCell(r, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF9FAFB' } }
      }
    }
  }
}

async function toBuffer(wb: ExcelJS.Workbook): Promise<Buffer> {
  return Buffer.from(await wb.xlsx.writeBuffer())
}

/* ----------------------------------------------------------- invoices */
export async function buildInvoicesWorkbook(
  invoices: InvoiceWithRelations[],
  organization: Organization,
): Promise<Buffer> {
  const wb = newBook(organization)
  const ws = wb.addWorksheet('Invoices', { properties: { defaultRowHeight: 18 } })

  const columns: Column[] = [
    { header: 'Invoice no.', key: 'number', width: 14 },
    { header: 'Status', key: 'status', width: 15 },
    { header: 'Customer', key: 'customer', width: 30 },
    { header: 'Property', key: 'property', width: 32 },
    { header: 'Deal ref.', key: 'deal', width: 12 },
    { header: 'Issue date', key: 'issue', width: 13, style: { numFmt: DATE_FMT } },
    { header: 'Due date', key: 'due', width: 13, style: { numFmt: DATE_FMT } },
    { header: 'Subtotal', key: 'subtotal', width: 14, style: { numFmt: INR_FMT } },
    { header: 'Tax', key: 'tax', width: 12, style: { numFmt: INR_FMT } },
    { header: 'Total', key: 'total', width: 15, style: { numFmt: INR_FMT } },
    { header: 'Received', key: 'paid', width: 15, style: { numFmt: INR_FMT } },
    { header: 'Balance due', key: 'balance', width: 15, style: { numFmt: INR_FMT } },
    { header: 'Days overdue', key: 'overdue', width: 13 },
  ]

  styleSheet(ws, columns, `${organization.name} — Invoice ledger`,
    `Generated ${new Date().toLocaleString('en-IN')} · ${invoices.length} invoice(s)`)

  const today = new Date()
  for (const inv of invoices) {
    const due = new Date(`${inv.due_date}T00:00:00Z`)
    const overdueDays = inv.balance_due > 0
      ? Math.max(Math.floor((today.getTime() - due.getTime()) / 86_400_000), 0)
      : 0

    ws.addRow({
      number: inv.invoice_number,
      status: INVOICE_STATUS_META[inv.status].label,
      customer: inv.customer?.company_name || inv.customer?.name || '',
      property: inv.deal?.property?.title ?? '',
      deal: inv.deal?.deal_number ?? '',
      issue: new Date(`${inv.issue_date}T00:00:00Z`),
      due,
      subtotal: Number(inv.subtotal),
      tax: Number(inv.tax_amount),
      total: Number(inv.total_amount),
      paid: Number(inv.amount_paid),
      balance: Number(inv.balance_due),
      overdue: overdueDays || '',
    })
  }

  zebra(ws, 5, columns.length)

  // Totals strip
  const totalRow = ws.addRow({
    number: 'TOTAL',
    subtotal: invoices.reduce((s, i) => s + Number(i.subtotal), 0),
    tax: invoices.reduce((s, i) => s + Number(i.tax_amount), 0),
    total: invoices.reduce((s, i) => s + Number(i.total_amount), 0),
    paid: invoices.reduce((s, i) => s + Number(i.amount_paid), 0),
    balance: invoices.reduce((s, i) => s + Number(i.balance_due), 0),
  })
  totalRow.font = { bold: true }
  totalRow.eachCell((cell) => {
    cell.border = { top: { style: 'double', color: { argb: 'FF111827' } } }
  })

  return toBuffer(wb)
}

/* ---------------------------------------------------------- customers */
export async function buildCustomersWorkbook(
  customers: CustomerWithTotals[],
  organization: Organization,
): Promise<Buffer> {
  const wb = newBook(organization)
  const ws = wb.addWorksheet('Customers')

  const columns: Column[] = [
    { header: 'Name', key: 'name', width: 28 },
    { header: 'Company', key: 'company', width: 26 },
    { header: 'Type', key: 'type', width: 12 },
    { header: 'Phone', key: 'phone', width: 16 },
    { header: 'Email', key: 'email', width: 28 },
    { header: 'City', key: 'city', width: 16 },
    { header: 'GSTIN', key: 'gstin', width: 18 },
    { header: 'Deals', key: 'deals', width: 9 },
    { header: 'Total billed', key: 'billed', width: 16, style: { numFmt: INR_FMT } },
    { header: 'Total paid', key: 'paid', width: 16, style: { numFmt: INR_FMT } },
    { header: 'Outstanding', key: 'outstanding', width: 16, style: { numFmt: INR_FMT } },
    { header: 'Dues', key: 'dues', width: 12 },
  ]

  styleSheet(ws, columns, `${organization.name} — Customer ledger`,
    `Generated ${new Date().toLocaleString('en-IN')} · ${customers.length} customer(s)`)

  for (const c of customers) {
    const row = ws.addRow({
      name: c.name,
      company: c.company_name ?? '',
      type: c.customer_type,
      phone: c.phone ?? '',
      email: c.email ?? '',
      city: c.city ?? '',
      gstin: c.gstin ?? '',
      deals: c.deal_count,
      billed: c.total_billed,
      paid: c.total_paid,
      outstanding: c.outstanding,
      dues: c.outstanding > 0 ? 'DUE' : 'No dues',
    })
    const duesCell = row.getCell(columns.length)
    duesCell.font = {
      bold: true,
      color: { argb: c.outstanding > 0 ? 'FFB42318' : 'FF047857' },
    }
  }

  zebra(ws, 5, columns.length)
  return toBuffer(wb)
}

/* -------------------------------------------------------------- deals */
export async function buildDealsWorkbook(
  deals: DealWithRelations[],
  organization: Organization,
): Promise<Buffer> {
  const wb = newBook(organization)
  const ws = wb.addWorksheet('Deals')

  const columns: Column[] = [
    { header: 'Deal no.', key: 'number', width: 12 },
    { header: 'Closed on', key: 'closed', width: 13, style: { numFmt: DATE_FMT } },
    { header: 'Status', key: 'status', width: 13 },
    { header: 'Type', key: 'type', width: 10 },
    { header: 'Customer', key: 'customer', width: 28 },
    { header: 'Property', key: 'property', width: 32 },
    { header: 'Builder', key: 'builder', width: 22 },
    { header: 'Agent', key: 'agent', width: 20 },
    { header: 'Deal value', key: 'value', width: 16, style: { numFmt: INR_FMT } },
    { header: 'Agreed rent', key: 'rent', width: 15, style: { numFmt: INR_FMT } },
    { header: 'Fee basis', key: 'basis', width: 14 },
    { header: 'Agency fee', key: 'fee', width: 15, style: { numFmt: INR_FMT } },
    { header: 'Window (days)', key: 'window', width: 14 },
    { header: 'Invoice', key: 'invoice', width: 14 },
    { header: 'Outstanding', key: 'outstanding', width: 16, style: { numFmt: INR_FMT } },
  ]

  styleSheet(ws, columns, `${organization.name} — Deals & dues`,
    `Generated ${new Date().toLocaleString('en-IN')} · ${deals.length} deal(s)`)

  for (const d of deals) {
    const outstanding = d.invoices.reduce((s, i) => s + Number(i.balance_due), 0)
    ws.addRow({
      number: d.deal_number,
      closed: new Date(`${d.closed_on}T00:00:00Z`),
      status: DEAL_STATUS_META[d.status].label,
      type: d.deal_type === 'rent' ? 'Rent' : 'Sale',
      customer: d.customer?.name ?? '',
      property: d.property?.title ?? '',
      builder: d.builder?.name ?? '',
      agent: d.agent?.full_name ?? '',
      value: d.deal_value ? Number(d.deal_value) : '',
      rent: d.agreed_rent ? Number(d.agreed_rent) : '',
      basis: d.fee_type === 'percent' ? `${d.fee_value}%` : 'Flat',
      fee: Number(d.fee_amount),
      window: d.payment_window_days,
      invoice: d.invoices.map((i) => i.invoice_number).join(', '),
      outstanding,
    })
  }

  zebra(ws, 5, columns.length)

  const totals = ws.addRow({
    number: 'TOTAL',
    fee: deals.reduce((s, d) => s + Number(d.fee_amount), 0),
    outstanding: deals.reduce((s, d) => s + d.invoices.reduce((t, i) => t + Number(i.balance_due), 0), 0),
  })
  totals.font = { bold: true }
  totals.eachCell((cell) => {
    cell.border = { top: { style: 'double', color: { argb: 'FF111827' } } }
  })

  return toBuffer(wb)
}
