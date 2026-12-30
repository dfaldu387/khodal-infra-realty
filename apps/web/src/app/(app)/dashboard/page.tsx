import type { Metadata } from 'next'
import Link from 'next/link'
import {
  AlertTriangle, ArrowRight, CalendarClock, CheckCircle2,
  IndianRupee, Mail, TrendingUp, Wallet,
} from 'lucide-react'
import { KpiCard } from '@/components/kpi-card'
import { StatRing } from '@/components/stat-ring'
import { EmptyState } from '@/components/empty-state'
import { InvoiceStatusBadge } from '@/components/status-badge'
import { Card, CardContent, CardHeader, CardTitle } from '@khodal/ui/card'
import { Button } from '@khodal/ui/button'
import { Badge } from '@khodal/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@khodal/ui/table'
import {
  getDashboardMetrics, getDuesQueue, getRecentPayments, getReminderLogs,
} from '@/lib/queries'
import { requireSession } from '@/lib/auth'
import {
  formatCompactINR, formatCurrency, formatDate, formatDateTime, dueLabel, initials,
} from '@/lib/format'
import { cn } from '@khodal/ui/utils'

export const metadata: Metadata = { title: 'Dashboard' }
export const dynamic = 'force-dynamic'

export default async function DashboardPage() {
  const session = await requireSession()
  const [metrics, queue, logs, payments] = await Promise.all([
    getDashboardMetrics(),
    getDuesQueue(8),
    getReminderLogs(6),
    getRecentPayments(6),
  ])

  const firstName = session.profile.full_name.split(' ')[0] || 'there'
  const collectedPct = metrics.total_billed > 0
    ? (metrics.total_collected / metrics.total_billed) * 100
    : 0

  return (
    <>
      {/* ================================================ welcome band */}
      <div className="brand-wash relative overflow-hidden px-6 py-6 text-white">
        <div className="relative flex flex-wrap items-start justify-between gap-5">
          <div className="min-w-0">
            <p className="text-gold-300 text-[11px] font-semibold tracking-[0.1em] uppercase">
              {session.organization.name}
            </p>
            <h1 className="mt-1.5 text-[26px] leading-tight font-semibold tracking-[-0.02em]">
              Good day, {firstName}
            </h1>
            <p className="mt-1 text-[13.5px] text-white/70">
              {metrics.open_count} open invoice{metrics.open_count === 1 ? '' : 's'} on the books
              {metrics.overdue_count > 0 && (
                <>
                  {' · '}
                  <span className="font-medium text-rose-300">
                    {metrics.overdue_count} overdue
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Button
              asChild size="sm" variant="outline"
              className="border-white/25 bg-white/10 text-white hover:bg-white/20 hover:text-white"
            >
              <Link href="/api/export/invoices">Export ledger</Link>
            </Button>
            <Button asChild size="sm" className="bg-gold-400 text-brand-950 hover:bg-gold-300 font-semibold">
              <Link href="/deals?new=1">New deal</Link>
            </Button>
          </div>
        </div>

        {/* collection progress — the one number that matters most */}
        <div className="relative mt-6 max-w-2xl">
          <div className="flex items-baseline justify-between text-[12px]">
            <span className="text-white/70">
              Collected{' '}
              <span className="money font-semibold text-white">
                {formatCompactINR(metrics.total_collected)}
              </span>{' '}
              of {formatCompactINR(metrics.total_billed)} billed
            </span>
            <span className="money text-gold-300 font-semibold">{collectedPct.toFixed(1)}%</span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="from-gold-400 to-gold-200 h-full rounded-full bg-gradient-to-r"
              style={{ width: `${Math.max(1.5, Math.min(100, collectedPct))}%` }}
            />
          </div>
        </div>
      </div>

      <div className="space-y-5 p-6">
        {/* ------------------------------------------------- KPI row */}
        <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-5">
          <KpiCard
            label="Total fees billed" icon={IndianRupee} tone="brand"
            value={formatCompactINR(metrics.total_billed)}
            sub={formatCurrency(metrics.total_billed, true)}
          />
          <KpiCard
            label="Collected" icon={Wallet} tone="positive"
            value={formatCompactINR(metrics.total_collected)}
            meter={collectedPct}
            sub={`${metrics.paid_count} invoice${metrics.paid_count === 1 ? '' : 's'} settled`}
          />
          <KpiCard
            label="Outstanding dues" icon={CalendarClock}
            tone={metrics.outstanding > 0 ? 'warning' : 'positive'}
            value={formatCompactINR(metrics.outstanding)}
            sub={metrics.outstanding > 0 ? `${metrics.open_count} awaiting payment` : 'Nothing pending'}
          />
          <KpiCard
            label="Overdue" icon={AlertTriangle}
            tone={metrics.overdue_count > 0 ? 'danger' : 'positive'}
            value={String(metrics.overdue_count)}
            sub={metrics.overdue_count > 0 ? `${formatCurrency(metrics.overdue_amount)} past due` : 'Clean slate'}
          />
          <KpiCard
            label="Recovery rate" icon={TrendingUp}
            tone={metrics.recovery_rate >= 80 ? 'positive' : metrics.recovery_rate >= 50 ? 'warning' : 'danger'}
            value={`${metrics.recovery_rate.toFixed(1)}%`}
            meter={metrics.recovery_rate}
            sub="Collected ÷ billed"
          />
        </div>

        <div className="grid gap-5 xl:grid-cols-3">
          {/* --------------------------------------- dues work queue */}
          <Card className="overflow-hidden xl:col-span-2">
            <CardHeader className="flex-row items-center justify-between border-b">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <span className="bg-danger-soft size-2 rounded-full" aria-hidden />
                  Needs chasing
                </CardTitle>
                <p className="text-muted-foreground mt-0.5 text-[12.5px]">
                  Overdue first, then due soonest.
                </p>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link href="/invoices">All invoices <ArrowRight /></Link>
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {queue.length === 0 ? (
                <EmptyState
                  icon={CheckCircle2}
                  title="No dues outstanding"
                  description="Every invoice raised has been settled. Nothing to chase today."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-5">Invoice</TableHead>
                      <TableHead>Customer</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Due</TableHead>
                      <TableHead className="pr-5 text-right">Balance</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {queue.map((inv) => {
                      const overdue = inv.status === 'overdue'
                      const name = inv.customer?.company_name || inv.customer?.name || '—'
                      return (
                        <TableRow key={inv.id}>
                          <TableCell className="pl-5">
                            <Link
                              href={`/invoices?focus=${inv.id}`}
                              className="text-brand-700 dark:text-brand-300 font-semibold underline-offset-4 hover:underline"
                            >
                              {inv.invoice_number}
                            </Link>
                          </TableCell>
                          <TableCell className="max-w-[220px]">
                            <div className="flex items-center gap-2.5">
                              <span className="bg-brand-400/22 text-brand-700 dark:text-brand-300 flex size-7 shrink-0 items-center justify-center rounded-full text-[10.5px] font-semibold">
                                {initials(name)}
                              </span>
                              <span className="truncate">{name}</span>
                            </div>
                          </TableCell>
                          <TableCell><InvoiceStatusBadge status={inv.status} /></TableCell>
                          <TableCell>
                            <span
                              className={cn(
                                'rounded-full px-2 py-0.5 text-[12px] font-medium',
                                overdue ? 'bg-danger-soft text-danger-text' : 'text-muted-foreground',
                              )}
                            >
                              {dueLabel(inv.due_date)}
                            </span>
                            <span className="text-muted-foreground ml-1 text-[11.5px]">
                              {formatDate(inv.due_date, 'd MMM')}
                            </span>
                          </TableCell>
                          <TableCell className="money pr-5 text-right font-semibold">
                            {formatCurrency(inv.balance_due)}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {/* ------------------------------------------ side column */}
          <div className="space-y-5">
            <Card>
              <CardHeader className="pb-0"><CardTitle>Recovery</CardTitle></CardHeader>
              <CardContent className="pt-4 pb-5">
                <StatRing
                  value={metrics.recovery_rate}
                  label="recovered"
                  tone={metrics.recovery_rate >= 80 ? 'positive' : metrics.recovery_rate >= 50 ? 'warning' : 'danger'}
                  sublabel={`${formatCurrency(metrics.outstanding)} still to come in`}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between pb-0">
                <CardTitle>Recent reminders</CardTitle>
                <Button asChild variant="ghost" size="xs">
                  <Link href="/reminders">Log</Link>
                </Button>
              </CardHeader>
              <CardContent className="pt-3">
                {logs.length === 0 ? (
                  <p className="text-muted-foreground py-4 text-[13px]">
                    No reminders sent yet. The daily job runs at 09:00 IST.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {logs.map((log) => (
                      <li key={log.id} className="flex items-start gap-2.5">
                        <span
                          className={cn(
                            'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full',
                            log.status === 'sent' ? 'bg-success-soft text-success-text'
                              : log.status === 'failed' ? 'bg-danger-soft text-danger-text'
                                : 'bg-muted text-muted-foreground',
                          )}
                        >
                          <Mail className="size-3" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-medium">
                            {log.invoice?.invoice_number ?? 'Invoice'}
                            <span className="text-muted-foreground ml-1.5 font-normal">
                              {log.rule_key.replace(/_/g, ' ')}
                            </span>
                          </p>
                          <p className="text-muted-foreground truncate text-[11.5px]">
                            {log.recipient ?? 'no recipient'} · {formatDateTime(log.sent_at)}
                          </p>
                        </div>
                        <Badge
                          variant="plain"
                          className={cn('border text-[10.5px]',
                            log.status === 'sent' ? 'border-success-line bg-success-soft text-success-text'
                              : log.status === 'failed' ? 'border-danger-line bg-danger-soft text-danger-text'
                                : 'border-neutral-line bg-neutral-soft text-muted-foreground')}
                        >
                          {log.status}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-0"><CardTitle>Money in</CardTitle></CardHeader>
              <CardContent className="pt-3">
                {payments.length === 0 ? (
                  <p className="text-muted-foreground py-4 text-[13px]">No payments recorded yet.</p>
                ) : (
                  <ul className="divide-border/60 -my-1 divide-y">
                    {payments.map((p) => (
                      <li key={p.id} className="flex items-center justify-between gap-2 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-medium">{p.invoice?.invoice_number ?? '—'}</p>
                          <p className="text-muted-foreground text-[11.5px] uppercase">
                            {p.method} · {formatDate(p.paid_on, 'd MMM')}
                          </p>
                        </div>
                        <span className="money rounded-full bg-success-soft px-2 py-0.5 text-[12.5px] font-semibold text-success-text">
                          +{formatCurrency(p.amount)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </>
  )
}
