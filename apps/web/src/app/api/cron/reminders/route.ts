import { NextResponse, type NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/db/admin'
import { applyTemplate, renderReminderEmail, reminderVars } from '@/lib/email/templates'
import { sendEmail } from '@/lib/email/resend'
import { OPEN_INVOICE_STATUSES } from '@/lib/constants'
import type {
  Customer, Invoice, Organization, ReminderSchedule,
} from '@khodal/db/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

interface RunSummary {
  ok: boolean
  ran_at: string
  statuses_refreshed: number
  organizations: number
  rules_evaluated: number
  candidates: number
  sent: number
  skipped: number
  failed: number
  details: Array<{
    organization: string
    rule: string
    invoice: string
    recipient: string | null
    result: 'sent' | 'skipped' | 'failed'
    reason?: string
  }>
}

/**
 * Daily reminder sweep.
 *
 * Idempotent by construction: before sending anything it claims a row in
 * reminder_logs keyed (invoice_id, rule_key, scheduled_for). That unique
 * index means a retried or double-scheduled run cannot email the same
 * customer twice for the same rule on the same day.
 */
async function run(request: NextRequest): Promise<NextResponse> {
  const secret = process.env.CRON_SECRET
  if (!secret) {
    return NextResponse.json({ ok: false, error: 'CRON_SECRET is not configured' }, { status: 500 })
  }

  const auth = request.headers.get('authorization')
  const token = auth?.startsWith('Bearer ') ? auth.slice(7) : request.nextUrl.searchParams.get('token')
  if (token !== secret) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }

  const dryRun = request.nextUrl.searchParams.get('dry') === '1'
  const db = createAdminClient()
  const today = new Date().toISOString().slice(0, 10)

  const summary: RunSummary = {
    ok: true,
    ran_at: new Date().toISOString(),
    statuses_refreshed: 0,
    organizations: 0,
    rules_evaluated: 0,
    candidates: 0,
    sent: 0,
    skipped: 0,
    failed: 0,
    details: [],
  }

  // 1. Age pending invoices into due_soon / overdue before deciding anything.
  const { data: refreshed, error: refreshError } = await db
    .rpc('refresh_invoice_statuses', { p_org_id: null })
  if (refreshError) {
    return NextResponse.json({ ok: false, error: refreshError.message }, { status: 500 })
  }
  summary.statuses_refreshed = Number(refreshed ?? 0)

  // 2. Active rules, tenant by tenant.
  const { data: rules, error: rulesError } = await db
    .from('reminder_schedules')
    .select('*')
    .eq('is_active', true)
  if (rulesError) {
    return NextResponse.json({ ok: false, error: rulesError.message }, { status: 500 })
  }

  const byOrg = new Map<string, ReminderSchedule[]>()
  for (const rule of (rules ?? []) as ReminderSchedule[]) {
    byOrg.set(rule.organization_id, [...(byOrg.get(rule.organization_id) ?? []), rule])
  }
  summary.organizations = byOrg.size

  const orgIds = [...byOrg.keys()]
  if (orgIds.length === 0) return NextResponse.json(summary)

  const { data: orgs } = await db.from('organizations').select('*').in('id', orgIds)
  const orgById = new Map((orgs ?? []).map((o) => [o.id, o as Organization]))

  for (const [orgId, orgRules] of byOrg) {
    const organization = orgById.get(orgId)
    if (!organization) continue

    for (const rule of orgRules) {
      summary.rules_evaluated++

      // offset_days is relative to the due date: -3 fires three days
      // before, +7 a week after. So the invoices we want today are the
      // ones whose due_date is exactly (today - offset_days).
      //
      // All in UTC. Building local midnight and reading it back with
      // toISOString() shifts the date back a day in any timezone east of
      // UTC (IST is +5:30), which silently aimed every rule one day early
      // and meant nothing ever matched.
      const target = new Date(`${today}T00:00:00Z`)
      target.setUTCDate(target.getUTCDate() - rule.offset_days)
      const targetDue = target.toISOString().slice(0, 10)

      const { data: invoices, error: invError } = await db
        .from('invoices')
        .select('*, customer:customers(id, name, email)')
        .eq('organization_id', orgId)
        .eq('due_date', targetDue)
        .eq('reminders_paused', false)
        .in('status', OPEN_INVOICE_STATUSES)
        .gt('balance_due', 0)

      if (invError) {
        summary.ok = false
        summary.details.push({
          organization: organization.name, rule: rule.rule_key, invoice: '-',
          recipient: null, result: 'failed', reason: invError.message,
        })
        continue
      }

      for (const row of invoices ?? []) {
        summary.candidates++
        const invoice = row as unknown as Invoice & { customer: Pick<Customer, 'id' | 'name' | 'email'> | null }
        const recipient = invoice.customer?.email ?? null

        if (dryRun) {
          summary.details.push({
            organization: organization.name, rule: rule.rule_key,
            invoice: invoice.invoice_number, recipient, result: 'skipped', reason: 'dry run',
          })
          summary.skipped++
          continue
        }

        // --- claim the slot. A duplicate key here means another run
        // --- already owns this (invoice, rule, day).
        const { data: claim, error: claimError } = await db
          .from('reminder_logs')
          .insert({
            organization_id: orgId,
            invoice_id: invoice.id,
            schedule_id: rule.id,
            rule_key: rule.rule_key,
            scheduled_for: today,
            recipient,
            status: 'skipped',
            error: 'claimed',
            is_manual: false,
          })
          .select('id')
          .single()

        if (claimError) {
          summary.skipped++
          summary.details.push({
            organization: organization.name, rule: rule.rule_key,
            invoice: invoice.invoice_number, recipient, result: 'skipped',
            reason: claimError.code === '23505' ? 'already sent today' : claimError.message,
          })
          continue
        }

        if (!recipient) {
          await db.from('reminder_logs')
            .update({ status: 'skipped', error: 'Customer has no email address' })
            .eq('id', claim.id)
          summary.skipped++
          summary.details.push({
            organization: organization.name, rule: rule.rule_key,
            invoice: invoice.invoice_number, recipient: null, result: 'skipped',
            reason: 'no email on file',
          })
          continue
        }

        const rendered = renderReminderEmail({
          organization,
          invoice,
          customerName: invoice.customer?.name ?? 'Customer',
          ruleName: rule.name,
          payUrl: process.env.NEXT_PUBLIC_APP_URL
            ? `${process.env.NEXT_PUBLIC_APP_URL}/invoices/${invoice.id}`
            : undefined,
        })

        // A rule may override the wording; {{vars}} are filled either way.
        const vars = reminderVars({
          organization, invoice,
          customerName: invoice.customer?.name ?? 'Customer',
          ruleName: rule.name,
        })
        const subject = rule.subject_template
          ? applyTemplate(rule.subject_template, vars)
          : rendered.subject
        const html = rule.body_template
          ? `<div style="font:400 14px/1.7 -apple-system,Segoe UI,Roboto,sans-serif;color:#374151;max-width:560px;margin:0 auto;padding:24px">${
              applyTemplate(rule.body_template, vars).replace(/\n/g, '<br>')
            }</div>`
          : rendered.html

        const result = await sendEmail({
          to: recipient,
          subject,
          html,
          text: rule.body_template ? applyTemplate(rule.body_template, vars) : rendered.text,
        })

        await db.from('reminder_logs').update({
          status: result.ok ? 'sent' : 'failed',
          subject,
          provider_message_id: result.ok ? result.id : null,
          error: result.ok ? null : result.error,
          sent_at: new Date().toISOString(),
        }).eq('id', claim.id)

        if (result.ok) {
          summary.sent++
          summary.details.push({
            organization: organization.name, rule: rule.rule_key,
            invoice: invoice.invoice_number, recipient, result: 'sent',
          })
        } else {
          summary.failed++
          summary.ok = false
          summary.details.push({
            organization: organization.name, rule: rule.rule_key,
            invoice: invoice.invoice_number, recipient, result: 'failed', reason: result.error,
          })
        }
      }
    }
  }

  return NextResponse.json(summary, { status: summary.ok ? 200 : 207 })
}

export async function GET(request: NextRequest) { return run(request) }
export async function POST(request: NextRequest) { return run(request) }
