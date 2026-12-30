import type { Invoice, Organization } from '@khodal/db/types'

interface ReminderInput {
  organization: Pick<Organization,
    'name' | 'email' | 'phone' | 'logo_url' | 'bank_name' | 'bank_account_name'
    | 'bank_account_no' | 'bank_ifsc' | 'city'>
  invoice: Pick<Invoice,
    'invoice_number' | 'due_date' | 'issue_date' | 'total_amount' | 'amount_paid'
    | 'balance_due' | 'description'>
  customerName: string
  ruleName: string
  payUrl?: string
}

const inr = (n: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 })
    .format(Number(n ?? 0))

const asDate = (s: string) =>
  new Date(`${s}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

function daysOverdue(due: string) {
  const d = Math.floor((Date.now() - new Date(`${due}T00:00:00`).getTime()) / 86_400_000)
  return d
}

/**
 * Email clients cannot read local files, so the fallback logo has to be an
 * absolute public URL. The bundled lockup already contains the wordmark, so
 * when it is used the separate agency-name line is dropped to avoid printing
 * the name twice.
 */
const APP_URL = (process.env.NEXT_PUBLIC_APP_URL ?? '').replace(/\/$/, '')
const BUNDLED_LOCKUP = APP_URL ? `${APP_URL}/brand/khodal-lockup.png` : null

function emailLogo(logoUrl: string | null) {
  if (logoUrl) return { src: logoUrl, hasWordmark: false }
  return BUNDLED_LOCKUP ? { src: BUNDLED_LOCKUP, hasWordmark: true } : null
}

export function applyTemplate(template: string, vars: Record<string, string>) {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => vars[key] ?? '')
}

export function reminderVars(input: ReminderInput): Record<string, string> {
  return {
    invoice_number: input.invoice.invoice_number,
    customer_name: input.customerName,
    organization_name: input.organization.name,
    due_date: asDate(input.invoice.due_date),
    issue_date: asDate(input.invoice.issue_date),
    total_amount: inr(input.invoice.total_amount),
    amount_paid: inr(input.invoice.amount_paid),
    balance_due: inr(input.invoice.balance_due),
    days_overdue: String(Math.max(daysOverdue(input.invoice.due_date), 0)),
  }
}

/** Branded, table-based HTML — the layout email clients actually honour. */
export function renderReminderEmail(input: ReminderInput): {
  subject: string
  html: string
  text: string
} {
  const v = reminderVars(input)
  const od = daysOverdue(input.invoice.due_date)
  const isOverdue = od > 0
  const partial = Number(input.invoice.amount_paid) > 0

  const logo = emailLogo(input.organization.logo_url)
  const accent = isOverdue ? '#b42318' : '#1f2937'
  const banner = isOverdue
    ? `This invoice is ${od} day${od === 1 ? '' : 's'} past its due date.`
    : od === 0
      ? 'This invoice falls due today.'
      : `This invoice falls due on ${v.due_date}.`

  const subject = isOverdue
    ? `Overdue: invoice ${v.invoice_number} — ${v.balance_due} outstanding`
    : `Reminder: invoice ${v.invoice_number} is due on ${v.due_date}`

  const bank = input.organization.bank_account_no
    ? `
      <tr><td style="padding-top:18px">
        <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e5e7eb;border-radius:8px;background:#fafafa">
          <tr><td style="padding:14px 16px">
            <p style="margin:0 0 8px;font:600 12px/1.4 -apple-system,Segoe UI,Roboto,sans-serif;color:#6b7280;letter-spacing:.04em;text-transform:uppercase">Bank details</p>
            <p style="margin:0;font:400 13px/1.7 -apple-system,Segoe UI,Roboto,sans-serif;color:#374151">
              ${esc(input.organization.bank_name ?? '')}<br>
              ${esc(input.organization.bank_account_name ?? '')}<br>
              A/C ${esc(input.organization.bank_account_no ?? '')}${input.organization.bank_ifsc ? ` &nbsp;·&nbsp; IFSC ${esc(input.organization.bank_ifsc)}` : ''}
            </p>
          </td></tr>
        </table>
      </td></tr>`
    : ''

  const html = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f4f5f7">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f7;padding:28px 12px">
<tr><td align="center">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden">

    <tr><td style="padding:22px 28px 0">
      ${logo
        ? `<img src="${esc(logo.src)}" alt="${esc(input.organization.name)}" height="34" style="display:block;height:34px;margin-bottom:${logo.hasWordmark ? '2' : '10'}px">`
        : ''}
      ${logo?.hasWordmark
        ? ''
        : `<p style="margin:0;font:600 15px/1.3 -apple-system,Segoe UI,Roboto,sans-serif;color:#111827">${esc(input.organization.name)}</p>`}
    </td></tr>

    <tr><td style="padding:18px 28px 0">
      <p style="margin:0 0 4px;font:600 18px/1.35 -apple-system,Segoe UI,Roboto,sans-serif;color:${accent}">
        ${isOverdue ? 'Payment overdue' : 'Payment reminder'}
      </p>
      <p style="margin:0;font:400 14px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;color:#4b5563">
        Dear ${esc(v.customer_name)}, ${esc(banner)}
      </p>
    </td></tr>

    <tr><td style="padding:18px 28px 0">
      <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e5e7eb;border-radius:8px">
        ${row('Invoice', v.invoice_number)}
        ${row('Issued', v.issue_date)}
        ${row('Due', v.due_date)}
        ${row('Invoice total', v.total_amount)}
        ${partial ? row('Received so far', v.amount_paid) : ''}
        <tr>
          <td style="padding:11px 16px;border-top:1px solid #e5e7eb;font:600 13px/1.4 -apple-system,Segoe UI,Roboto,sans-serif;color:#111827">Balance due</td>
          <td align="right" style="padding:11px 16px;border-top:1px solid #e5e7eb;font:700 15px/1.4 -apple-system,Segoe UI,Roboto,sans-serif;color:${accent}">${v.balance_due}</td>
        </tr>
      </table>
    </td></tr>

    ${input.payUrl
      ? `<tr><td style="padding:18px 28px 0" align="center">
           <a href="${esc(input.payUrl)}" style="display:inline-block;background:#111827;color:#ffffff;text-decoration:none;font:600 14px/1 -apple-system,Segoe UI,Roboto,sans-serif;padding:12px 22px;border-radius:8px">View invoice</a>
         </td></tr>`
      : ''}

    <tr><td style="padding:0 28px">${bank ? `<table width="100%">${bank}</table>` : ''}</td></tr>

    <tr><td style="padding:20px 28px 26px">
      <p style="margin:0;font:400 13px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;color:#6b7280">
        If you have already paid, please ignore this note or share the payment reference so we can mark it off.
      </p>
      <p style="margin:14px 0 0;font:400 12px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;color:#9ca3af">
        ${esc(input.organization.name)}${input.organization.city ? `, ${esc(input.organization.city)}` : ''}
        ${input.organization.phone ? ` · ${esc(input.organization.phone)}` : ''}
        ${input.organization.email ? ` · ${esc(input.organization.email)}` : ''}
      </p>
    </td></tr>

  </table>
  <p style="margin:14px 0 0;font:400 11px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;color:#9ca3af">
    Sent automatically by ${esc(input.organization.name)} · ${esc(input.ruleName)}
  </p>
</td></tr>
</table>
</body></html>`

  const text = [
    `${isOverdue ? 'PAYMENT OVERDUE' : 'PAYMENT REMINDER'} — ${input.organization.name}`,
    '',
    `Dear ${v.customer_name},`,
    banner,
    '',
    `Invoice:       ${v.invoice_number}`,
    `Issued:        ${v.issue_date}`,
    `Due:           ${v.due_date}`,
    `Invoice total: ${v.total_amount}`,
    ...(partial ? [`Received:      ${v.amount_paid}`] : []),
    `Balance due:   ${v.balance_due}`,
    '',
    'If you have already paid, please ignore this note or share the payment reference.',
    '',
    input.organization.name,
  ].join('\n')

  return { subject, html, text }
}

function row(label: string, value: string) {
  return `<tr>
    <td style="padding:9px 16px;font:400 13px/1.4 -apple-system,Segoe UI,Roboto,sans-serif;color:#6b7280">${esc(label)}</td>
    <td align="right" style="padding:9px 16px;font:500 13px/1.4 -apple-system,Segoe UI,Roboto,sans-serif;color:#111827">${esc(value)}</td>
  </tr>`
}

function esc(s: string) {
  return String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

const escapeHtml = (s: string) => s
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function renderInviteEmail(input: { organizationName: string; inviteeName: string; link: string }) {
  const org = escapeHtml(input.organizationName)
  const link = escapeHtml(input.link)
  return {
    subject: `Join ${input.organizationName}`,
    html: `<div style="font:400 14px/1.7 -apple-system,Segoe UI,Roboto,sans-serif;color:#374151;max-width:560px;margin:0 auto;padding:24px">
<p>Hello ${escapeHtml(input.inviteeName)},</p>
<p>You have been invited to join <strong>${org}</strong>. Choose a password to get started:</p>
<p><a href="${link}">${link}</a></p>
<p>The link works once and expires in 7 days.</p>
</div>`,
    text: `Hello ${input.inviteeName},\n\nYou have been invited to join ${input.organizationName}. Choose a password to get started:\n\n${input.link}\n\nThe link works once and expires in 7 days.`,
  }
}
