import 'server-only'
import fs from 'node:fs'
import path from 'node:path'
import PDFDocument from 'pdfkit'
import QRCode from 'qrcode'
import type { InvoiceWithRelations, Organization } from '@khodal/db/types'

/* ---------------------------------------------------------------------
 * Fonts
 *
 * PDFKit's built-in Helvetica is WinAnsi and has no U+20B9 (₹). Drop a
 * Unicode TTF at public/fonts/NotoSans-Regular.ttf (+ -Bold) and the
 * rupee glyph is used; otherwise amounts render as "Rs." which is
 * exactly what the agency's Canva invoices already do.
 * ------------------------------------------------------------------- */
const FONT_DIR = path.join(process.cwd(), 'public', 'fonts')

function unicodeFonts(): { regular: string; bold: string } | null {
  try {
    const regular = path.join(FONT_DIR, 'NotoSans-Regular.ttf')
    const bold = path.join(FONT_DIR, 'NotoSans-Bold.ttf')
    if (fs.existsSync(regular) && fs.existsSync(bold)) return { regular, bold }
  } catch {
    /* fall through to the built-ins */
  }
  return null
}

const INK = '#111827'
const MUTED = '#6b7280'
const LINE = '#e5e7eb'
const PAPER = '#faf9f6'

export interface InvoicePdfOptions {
  invoice: InvoiceWithRelations
  organization: Organization
  /** Falsy for a working copy without the settled stamp. */
  watermarkWhenPaid?: boolean
}

export async function renderInvoicePdf(opts: InvoicePdfOptions): Promise<Buffer> {
  const { invoice, organization } = opts
  const fonts = unicodeFonts()
  const REG = fonts ? 'Body' : 'Helvetica'
  const BOLD = fonts ? 'BodyBold' : 'Helvetica-Bold'
  const rupee = fonts ? '\u20B9' : 'Rs. '

  const amount = (n: number | null | undefined) =>
    `${rupee}${new Intl.NumberFormat('en-IN', {
      minimumFractionDigits: 2, maximumFractionDigits: 2,
    }).format(Number(n ?? 0))}`

  const doc = new PDFDocument({
    size: 'A4',
    margin: 0,
    info: {
      Title: `Invoice ${invoice.invoice_number}`,
      Author: organization.name,
      Subject: `Brokerage invoice ${invoice.invoice_number}`,
    },
  })

  if (fonts) {
    doc.registerFont('Body', fonts.regular)
    doc.registerFont('BodyBold', fonts.bold)
  }

  const chunks: Buffer[] = []
  doc.on('data', (c: Buffer) => chunks.push(c))
  const finished = new Promise<Buffer>((resolve) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)))
  })

  const W = doc.page.width      // 595.28
  const H = doc.page.height     // 841.89
  const M = 48
  const CW = W - M * 2

  // -------------------------------------------------- paper + header band
  doc.rect(0, 0, W, H).fill(PAPER)
  doc.rect(0, 0, W, 132).fill('#15161a')

  const logo = await loadLogo(organization.logo_url)
  let headerTextX = M
  if (logo) {
    try {
      doc.image(logo, M, 30, { fit: [66, 66] })
      headerTextX = M + 82
    } catch { /* unreadable image — skip it */ }
  }

  doc.fillColor('#f5f3ec').font(BOLD).fontSize(19)
     .text(organization.name.toUpperCase(), headerTextX, 42, { width: CW - (headerTextX - M), lineGap: 1 })

  if (organization.tagline) {
    doc.font(REG).fontSize(9).fillColor('#b9b4a5')
       .text(`[ ${organization.tagline} ]`, headerTextX, doc.y + 2, { width: CW - (headerTextX - M) })
  }

  doc.font(BOLD).fontSize(10).fillColor('#e8e4d8')
     .text('INVOICE', W - M - 120, 46, { width: 120, align: 'right' })
  doc.font(REG).fontSize(9).fillColor('#b9b4a5')
     .text(invoice.invoice_number, W - M - 120, 62, { width: 120, align: 'right' })

  // --------------------------------------------------------- bill to / meta
  let y = 168

  doc.font(REG).fontSize(8).fillColor(MUTED).text('BILL TO', M, y)
  doc.font(BOLD).fontSize(13).fillColor(INK)
     .text(invoice.customer?.company_name || invoice.customer?.name || '—', M, y + 13, { width: CW * 0.55 })

  let billY = doc.y + 2
  doc.font(REG).fontSize(9.5).fillColor('#4b5563')
  const billLines = [
    invoice.customer?.company_name ? invoice.customer?.name : null,
    invoice.customer?.address,
    [invoice.customer?.city, invoice.customer?.state, invoice.customer?.pincode].filter(Boolean).join(', ') || null,
    invoice.customer?.phone ? `Ph: ${invoice.customer.phone}` : null,
    invoice.customer?.gstin ? `GSTIN: ${invoice.customer.gstin}` : null,
  ].filter(Boolean) as string[]

  for (const line of billLines) {
    doc.text(line, M, billY, { width: CW * 0.55 })
    billY = doc.y + 1
  }

  // Right-hand meta column
  const metaX = W - M - 190
  const meta: [string, string][] = [
    ['Invoice no.', invoice.invoice_number],
    ['Issue date', formatDate(invoice.issue_date)],
    ['Due date', formatDate(invoice.due_date)],
  ]
  if (invoice.deal?.deal_number) meta.push(['Deal ref.', invoice.deal.deal_number])

  let metaY = y + 13
  for (const [k, v] of meta) {
    doc.font(REG).fontSize(9).fillColor(MUTED).text(k, metaX, metaY, { width: 90 })
    doc.font(BOLD).fontSize(9.5).fillColor(INK).text(v, metaX + 92, metaY, { width: 98, align: 'right' })
    metaY += 15
  }
  if (organization.signatory_name) {
    doc.font(REG).fontSize(8).fillColor(MUTED).text('[ ' + (organization.signatory_title ?? 'Founder') + ' ]', metaX, metaY + 4, { width: 190, align: 'right' })
    doc.font(BOLD).fontSize(10).fillColor(INK).text(organization.signatory_name, metaX, metaY + 16, { width: 190, align: 'right' })
  }

  y = Math.max(billY, metaY) + 30

  // ------------------------------------------------------------ line table
  const cols = { desc: M + 12, qty: M + CW * 0.52, rate: M + CW * 0.66, total: M + CW - 12 }

  doc.rect(M, y, CW, 26).fill('#15161a')
  doc.font(BOLD).fontSize(8.5).fillColor('#f5f3ec')
  doc.text('DESCRIPTION', cols.desc, y + 9)
  doc.text('UNIT QTY', cols.qty, y + 9, { width: 70 })
  doc.text(invoice.deal?.deal_type === 'rent' ? 'AGREED RENT' : 'DEAL VALUE', cols.rate, y + 9, { width: 90 })
  doc.text('TOTAL', M + CW * 0.82, y + 9, { width: CW * 0.18 - 12, align: 'right' })

  y += 26

  const base = invoice.deal?.deal_type === 'rent' ? invoice.deal?.agreed_rent : invoice.deal?.deal_value
  const descLines = [
    invoice.description || 'Professional brokerage / consultancy services',
    invoice.deal?.property?.title ? `${invoice.deal.property.title}${invoice.deal.property.city ? `, ${invoice.deal.property.city}` : ''}` : null,
    invoice.deal?.fee_type === 'percent'
      ? `Brokerage @ ${trimNum(invoice.deal.fee_value)}% of ${invoice.deal.deal_type === 'rent' ? 'agreed rent' : 'deal value'}`
      : null,
  ].filter(Boolean) as string[]

  const rowTop = y + 10
  doc.font(BOLD).fontSize(10).fillColor(INK).text(descLines[0], cols.desc, rowTop, { width: CW * 0.46 })
  let dy = doc.y
  doc.font(REG).fontSize(8.5).fillColor(MUTED)
  for (const extra of descLines.slice(1)) {
    doc.text(extra, cols.desc, dy + 2, { width: CW * 0.46 })
    dy = doc.y
  }

  doc.font(REG).fontSize(10).fillColor(INK)
  doc.text('1', cols.qty, rowTop, { width: 70 })
  doc.text(base ? amount(base) : '—', cols.rate, rowTop, { width: 90 })
  doc.font(BOLD).text(amount(invoice.subtotal), M + CW * 0.82, rowTop, { width: CW * 0.18 - 12, align: 'right' })

  y = Math.max(dy, rowTop + 16) + 14
  doc.moveTo(M, y).lineTo(M + CW, y).strokeColor(LINE).lineWidth(1).stroke()
  y += 12

  // ------------------------------------------------------------- summary
  const sumX = M + CW * 0.44
  const sumW = CW * 0.56 - 12

  const summary: [string, string, boolean][] = [['Subtotal', amount(invoice.subtotal), false]]
  if (Number(invoice.tax_rate) > 0) {
    summary.push([`GST @ ${trimNum(invoice.tax_rate)}%`, amount(invoice.tax_amount), false])
  }
  summary.push(['TOTAL PAYABLE BROKERAGE', amount(invoice.total_amount), true])
  if (Number(invoice.amount_paid) > 0) {
    summary.push(['Received', `- ${amount(invoice.amount_paid)}`, false])
    summary.push(['Balance due', amount(invoice.balance_due), true])
  }

  for (const [label, value, strong] of summary) {
    if (strong) {
      doc.rect(sumX - 10, y - 4, sumW + 22, 22).fill('#efece2')
    }
    // lineBreak: false keeps "TOTAL PAYABLE BROKERAGE" on one line
    // instead of wrapping down into the row beneath it.
    doc.font(strong ? BOLD : REG).fontSize(strong ? 9 : 9.5)
       .fillColor(strong ? INK : MUTED)
       .text(label, sumX, y + 2, { width: sumW * 0.64, lineBreak: false })
    doc.font(BOLD).fontSize(strong ? 11 : 9.5).fillColor(INK)
       .text(value, sumX + sumW * 0.64, y + 1, { width: sumW * 0.36, align: 'right', lineBreak: false })
    y += strong ? 26 : 17
  }

  // ---------------------------------------------- bottom block
  // Terms and bank details sit side by side in one panel anchored just
  // above the footer. Previously terms flowed down a narrow left column
  // with the bank block beneath them, which left the whole right half of
  // the page empty on a short invoice and read as unfinished.
  const termsText = invoice.terms || organization.invoice_terms || DEFAULT_TERMS
  const terms = termsText.split('\n').map((t) => t.trim()).filter(Boolean)

  const padX = 16
  const padY = 14
  const colGap = 20
  const leftW = CW * 0.56 - padX
  const rightW = CW * 0.44 - padX - colGap
  const headingH = 14

  // Measure first, so the panel is exactly as tall as its contents.
  doc.font(REG).fontSize(7)
  let termsH = 0
  for (const t of terms) {
    termsH += doc.heightOfString(`\u2022  ${t}`, { width: leftW, lineGap: 1 }) + 2
  }

  const bankLines = [
    organization.bank_account_name ? `A/C Name: ${organization.bank_account_name}` : null,
    organization.bank_account_no ? `A/C No: ${organization.bank_account_no}` : null,
    organization.bank_ifsc ? `IFSC: ${organization.bank_ifsc}` : null,
    organization.bank_name,
    organization.phone ? `Contact: ${organization.phone}` : null,
  ].filter(Boolean).join('\n')

  const hasBank = !!organization.bank_account_no
  doc.font(REG).fontSize(8)
  const bankH = hasBank ? doc.heightOfString(bankLines, { width: rightW, lineGap: 2 }) : 0
  const sigH = organization.signatory_name ? 48 : 0

  // The QR and the signature share one row at the foot of the right column.
  const qr = invoice.balance_due > 0
    ? await paymentQr({
        payee: organization.name,
        amount: Number(invoice.balance_due),
        note: invoice.invoice_number,
      })
    : null
  const QR_SIZE = 62
  const qrBlockH = qr ? QR_SIZE + 11 : 0
  const bottomRowH = Math.max(qrBlockH, sigH)

  const leftH = headingH + termsH
  const rightH = (hasBank ? headingH + bankH : 0) + (hasBank && bottomRowH ? 14 : 0) + bottomRowH
  const panelH = Math.max(leftH, rightH) + padY * 2

  const footerY = H - 44
  // max() keeps it clear of the summary on a long invoice; on a short one
  // it settles against the footer instead of floating mid-page.
  const panelTop = Math.max(y + 20, footerY - 18 - panelH)

  doc.save()
  doc.roundedRect(M, panelTop, CW, panelH, 6)
     .fillColor('#faf8f3').fill()
  doc.roundedRect(M, panelTop, CW, panelH, 6)
     .lineWidth(0.6).strokeColor('#e8e2d5').stroke()
  doc.restore()

  // vertical rule between the two columns
  const dividerX = M + CW * 0.56 + colGap / 2 - 2
  doc.moveTo(dividerX, panelTop + padY)
     .lineTo(dividerX, panelTop + panelH - padY)
     .lineWidth(0.6).strokeColor('#e8e2d5').stroke()

  // ---- left column: terms
  const lx = M + padX
  let ly = panelTop + padY
  doc.font(BOLD).fontSize(8).fillColor(INK)
     .text('TERMS & CONDITIONS', lx, ly, { width: leftW })
  ly += headingH
  doc.font(REG).fontSize(7).fillColor('#4b5563')
  for (const t of terms) {
    doc.text(`\u2022  ${t}`, lx, ly, { width: leftW, lineGap: 1 })
    ly = doc.y + 2
  }

  // ---- right column: bank details, then the signature beneath them
  const rx = M + CW * 0.56 + colGap
  let ry = panelTop + padY

  if (hasBank) {
    doc.font(BOLD).fontSize(8).fillColor(INK).text('BANK DETAILS', rx, ry, { width: rightW })
    ry += headingH
    doc.font(REG).fontSize(8).fillColor('#4b5563')
       .text(bankLines, rx, ry, { width: rightW, lineGap: 2 })
    ry = doc.y + 14
  }

  if (qr) {
    try {
      doc.image(qr, rx, ry, { fit: [QR_SIZE, QR_SIZE] })
      doc.font(REG).fontSize(5.6).fillColor(MUTED)
         .text('Specimen QR', rx, ry + QR_SIZE + 3, { width: QR_SIZE, align: 'center' })
    } catch { /* unreadable image — skip it */ }
  }

  if (organization.signatory_name) {
    const qrGap = qr ? QR_SIZE + 12 : 0
    const sigW = Math.min(rightW - qrGap, 160)
    const sigX = rx + rightW - sigW
    const sigLineY = Math.min(ry + 14, panelTop + panelH - padY - 26)
    doc.moveTo(sigX, sigLineY).lineTo(sigX + sigW, sigLineY)
       .lineWidth(0.6).strokeColor('#cfc8b8').stroke()
    doc.font(BOLD).fontSize(9).fillColor(INK)
       .text(organization.signatory_name, sigX, sigLineY + 5, { width: sigW, align: 'center' })
    doc.font(REG).fontSize(7.5).fillColor(MUTED)
       .text(`[ ${organization.signatory_title ?? 'Authorised signatory'} ]`,
             sigX, doc.y + 1, { width: sigW, align: 'center' })
  }

  // footer
  doc.font(REG).fontSize(7.5).fillColor('#9ca3af').text(
    [
      organization.legal_name ?? organization.name,
      [organization.address_line1, organization.city, organization.state, organization.pincode]
        .filter(Boolean).join(', '),
      organization.gstin ? `GSTIN ${organization.gstin}` : null,
    ].filter(Boolean).join('  ·  '),
    M, H - 38, { width: CW, align: 'center' },
  )

  // ------------------------------------------------------------ watermark
  if (opts.watermarkWhenPaid !== false && invoice.status === 'paid') {
    doc.save()
    doc.rotate(-26, { origin: [W / 2, H / 2] })
    doc.font(BOLD).fontSize(96).fillColor('#16a34a').opacity(0.12)
       .text('PAID', 0, H / 2 - 70, { width: W, align: 'center' })
    doc.opacity(0.5).font(REG).fontSize(13).fillColor('#16a34a')
       .text(`Settled ${invoice.settled_at ? formatDate(invoice.settled_at.slice(0, 10)) : ''}`,
             0, H / 2 + 36, { width: W, align: 'center' })
    doc.restore().opacity(1)
  } else if (invoice.status === 'cancelled') {
    doc.save()
    doc.rotate(-26, { origin: [W / 2, H / 2] })
    doc.font(BOLD).fontSize(86).fillColor('#9ca3af').opacity(0.14)
       .text('CANCELLED', 0, H / 2 - 60, { width: W, align: 'center' })
    doc.restore().opacity(1)
  }

  doc.end()
  return finished
}

const DEFAULT_TERMS = [
  'This invoice is issued towards professional brokerage / consultancy services rendered.',
  'The brokerage fee is payable immediately upon successful completion of the transaction, unless otherwise agreed in writing.',
  'Brokerage / consultancy charges are strictly non-refundable under any circumstances once the deal is concluded.',
  'Delayed payments may attract applicable interest and / or additional charges as per mutual agreement.',
  'This invoice is generated for accounting purposes and shall be treated as a valid payment demand.',
  'Any dispute arising out of this invoice shall be subject to the jurisdiction of the courts named in the engagement.',
  'Payment once made shall be deemed as acceptance of the above terms and conditions.',
].join('\n')

function formatDate(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'long', year: 'numeric',
  }).toUpperCase()
}

function trimNum(n: number | null | undefined) {
  const v = Number(n ?? 0)
  return Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, '')
}

/** The sage mark, which reads against the dark header band. */
const BUNDLED_MARK = path.join(process.cwd(), 'public', 'brand', 'khodal-mark-dark.png')

/* ---------------------------------------------------------------------
 * Payment QR
 *
 * PLACEHOLDER. The VPA below is deliberately not a real payment address,
 * so a scanned code cannot send money anywhere. Swap PAYMENT_VPA for the
 * agency's own UPI id (and drop the "specimen" caption in the panel)
 * before this ever goes in front of a paying customer.
 * ------------------------------------------------------------------- */
const PAYMENT_VPA = 'specimen@upi'

async function paymentQr(opts: {
  payee: string
  amount: number
  note: string
}): Promise<Buffer | null> {
  const uri =
    `upi://pay?pa=${encodeURIComponent(PAYMENT_VPA)}` +
    `&pn=${encodeURIComponent(opts.payee)}` +
    `&am=${opts.amount.toFixed(2)}&cu=INR` +
    `&tn=${encodeURIComponent(opts.note)}`
  try {
    return await QRCode.toBuffer(uri, {
      type: 'png',
      errorCorrectionLevel: 'M',
      margin: 0,
      width: 220,
      color: { dark: '#111827ff', light: '#faf8f3ff' },
    })
  } catch {
    return null
  }
}

async function loadLogo(url: string | null): Promise<Buffer | null> {
  // No uploaded logo: fall back to the bundled agency mark rather than
  // printing a bare wordmark.
  if (!url) {
    try {
      return fs.existsSync(BUNDLED_MARK) ? fs.readFileSync(BUNDLED_MARK) : null
    } catch {
      return null
    }
  }
  try {
    if (url.startsWith('/')) {
      const local = path.join(process.cwd(), 'public', url.replace(/^\//, ''))
      return fs.existsSync(local) ? fs.readFileSync(local) : null
    }
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) })
    if (!res.ok) return null
    const type = res.headers.get('content-type') ?? ''
    // PDFKit understands PNG and JPEG only.
    if (!/png|jpe?g/i.test(type)) return null
    return Buffer.from(await res.arrayBuffer())
  } catch {
    return null
  }
}
