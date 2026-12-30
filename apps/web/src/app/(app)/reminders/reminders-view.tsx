'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { BellRing, Clock, Loader2, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@khodal/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@khodal/ui/card'
import { Badge } from '@khodal/ui/badge'
import { Switch } from '@khodal/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@khodal/ui/tabs'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@khodal/ui/table'
import { EmptyState } from '@/components/empty-state'
import { RuleFormDialog } from './rule-form-dialog'
import { deleteReminderRule, toggleReminderRule } from '@/app/actions/settings'
import { formatDateTime } from '@/lib/format'
import { cn } from '@khodal/ui/utils'
import type { Invoice, ReminderLog, ReminderSchedule } from '@khodal/db/types'

type LogRow = ReminderLog & {
  invoice: Pick<Invoice, 'id' | 'invoice_number' | 'status' | 'balance_due'> | null
}

function offsetLabel(days: number) {
  if (days === 0) return 'On the due date'
  if (days < 0) return `${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'} before due`
  return `${days} day${days === 1 ? '' : 's'} after due`
}

export function RemindersView({
  rules, logs, isAdmin,
}: { rules: ReminderSchedule[]; logs: LogRow[]; isAdmin: boolean }) {
  const router = useRouter()
  const [formOpen, setFormOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<ReminderSchedule | null>(null)
  const [busy, setBusy] = React.useState<string | null>(null)

  async function onToggle(rule: ReminderSchedule, next: boolean) {
    setBusy(rule.id)
    const result = await toggleReminderRule(rule.id, next)
    setBusy(null)
    if (result.ok) { toast.success(result.message ?? 'Saved.'); router.refresh() }
    else toast.error(result.error)
  }

  async function onDelete(rule: ReminderSchedule) {
    setBusy(rule.id)
    const result = await deleteReminderRule(rule.id)
    setBusy(null)
    if (result.ok) { toast.success(result.message ?? 'Removed.'); router.refresh() }
    else toast.error(result.error)
  }

  const sent = logs.filter((l) => l.status === 'sent').length
  const failed = logs.filter((l) => l.status === 'failed').length

  return (
    <div className="p-6">
      <Tabs defaultValue="rules" className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <TabsList>
            <TabsTrigger value="rules">Rules ({rules.length})</TabsTrigger>
            <TabsTrigger value="log">Delivery log ({logs.length})</TabsTrigger>
          </TabsList>
          <Button size="sm" className="ml-auto" onClick={() => { setEditing(null); setFormOpen(true) }}>
            <Plus /> New rule
          </Button>
        </div>

        {/* --------------------------------------------------- rules */}
        <TabsContent value="rules" className="space-y-4">
          <Card className="border-neutral-line bg-neutral-soft/60">
            <CardContent className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3 text-[13px]">
              <span className="flex items-center gap-2">
                <Clock className="text-muted-foreground size-3.5" />
                The sweep runs daily at <strong>09:00 IST</strong> (<code className="text-[12px]">/api/cron/reminders</code>).
              </span>
              <span className="text-muted-foreground">
                One email per invoice, per rule, per day — a retried run cannot double-send.
              </span>
            </CardContent>
          </Card>

          {rules.length === 0 ? (
            <Card>
              <EmptyState
                icon={BellRing}
                title="No reminder rules"
                description="Add rules like T-3, due date, +2 days and +7 days so chasing happens without anyone remembering to."
                action={<Button size="sm" onClick={() => setFormOpen(true)}><Plus /> New rule</Button>}
              />
            </Card>
          ) : (
            <div className="bg-card overflow-hidden rounded-xl border">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted">
                    <TableHead className="pl-4">Rule</TableHead>
                    <TableHead>Fires</TableHead>
                    <TableHead>Subject</TableHead>
                    <TableHead>Key</TableHead>
                    <TableHead className="pr-4 text-right">Active</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...rules].sort((a, b) => a.offset_days - b.offset_days).map((rule) => (
                    <TableRow key={rule.id}>
                      <TableCell className="pl-4">
                        <button
                          className="text-brand-700 dark:text-brand-300 font-medium underline-offset-4 hover:underline"
                          onClick={() => { setEditing(rule); setFormOpen(true) }}
                        >
                          {rule.name}
                        </button>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="plain"
                          className={cn('border',
                            rule.offset_days < 0 ? 'border-info-line bg-info-soft text-info-text'
                              : rule.offset_days === 0 ? 'border-warning-line bg-warning-soft text-warning-text'
                                : 'border-danger-line bg-danger-soft text-danger-text')}
                        >
                          {offsetLabel(rule.offset_days)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground max-w-[320px] truncate text-[13px]">
                        {rule.subject_template}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-[12px]">
                        <code>{rule.rule_key}</code>
                      </TableCell>
                      <TableCell className="pr-4">
                        <div className="flex items-center justify-end gap-2">
                          <Switch
                            checked={rule.is_active}
                            disabled={busy === rule.id}
                            onCheckedChange={(v) => onToggle(rule, v)}
                          />
                          {isAdmin && (
                            <Button
                              size="icon-sm" variant="ghost"
                              disabled={busy === rule.id}
                              onClick={() => onDelete(rule)}
                              aria-label="Delete rule"
                            >
                              {busy === rule.id
                                ? <Loader2 className="animate-spin" />
                                : <Trash2 className="text-muted-foreground size-3.5" />}
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          <Card>
            <CardHeader className="pb-0"><CardTitle>Template variables</CardTitle></CardHeader>
            <CardContent className="pt-3">
              <p className="text-muted-foreground mb-3 text-[13px]">
                Drop these into a subject or body and they are filled per invoice.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {['invoice_number', 'customer_name', 'organization_name', 'due_date', 'issue_date',
                  'total_amount', 'amount_paid', 'balance_due', 'days_overdue'].map((v) => (
                  <code key={v} className="bg-muted rounded border px-1.5 py-0.5 text-[12px]">
                    {`{{${v}}}`}
                  </code>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ----------------------------------------------- delivery log */}
        <TabsContent value="log">
          <div className="mb-3 flex flex-wrap gap-4 text-[13px]">
            <span className="text-muted-foreground">
              Sent <span className="font-medium text-success-text">{sent}</span>
            </span>
            <span className="text-muted-foreground">
              Failed <span className="font-medium text-danger-text">{failed}</span>
            </span>
            <span className="text-muted-foreground">
              Skipped <span className="text-foreground font-medium">{logs.length - sent - failed}</span>
            </span>
          </div>

          <div className="bg-card overflow-hidden rounded-xl border">
            {logs.length === 0 ? (
              <EmptyState
                icon={BellRing}
                title="Nothing sent yet"
                description="Reminders appear here once the daily sweep runs, or when someone chases an invoice manually."
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted">
                    <TableHead className="pl-4">When</TableHead>
                    <TableHead>Invoice</TableHead>
                    <TableHead>Rule</TableHead>
                    <TableHead>Recipient</TableHead>
                    <TableHead>Subject</TableHead>
                    <TableHead className="pr-4">Result</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="text-muted-foreground pl-4 text-[13px]">
                        {formatDateTime(log.sent_at)}
                      </TableCell>
                      <TableCell>
                        {log.invoice ? (
                          <Link
                            href={`/invoices?focus=${log.invoice.id}`}
                            className="font-medium underline-offset-4 hover:underline"
                          >
                            {log.invoice.invoice_number}
                          </Link>
                        ) : '—'}
                      </TableCell>
                      <TableCell className="text-[13px]">
                        <code className="text-[12px]">{log.rule_key}</code>
                        {log.is_manual && (
                          <Badge variant="plain" className="ml-1.5 border bg-neutral-soft text-[10px] text-neutral-text">
                            manual
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground max-w-[200px] truncate text-[13px]">
                        {log.recipient ?? '—'}
                      </TableCell>
                      <TableCell className="text-muted-foreground max-w-[260px] truncate text-[13px]">
                        {log.subject ?? '—'}
                      </TableCell>
                      <TableCell className="pr-4">
                        <Badge
                          variant="plain"
                          className={cn('border',
                            log.status === 'sent' ? 'border-success-line bg-success-soft text-success-text'
                              : log.status === 'failed' ? 'border-danger-line bg-danger-soft text-danger-text'
                                : 'border-neutral-line bg-neutral-soft text-muted-foreground')}
                          title={log.error ?? undefined}
                        >
                          {log.status}
                        </Badge>
                        {log.error && log.error !== 'claimed' && (
                          <p className="text-muted-foreground mt-0.5 max-w-[200px] truncate text-[11px]">
                            {log.error}
                          </p>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <RuleFormDialog
        open={formOpen}
        onOpenChange={(o) => { setFormOpen(o); if (!o) setEditing(null) }}
        rule={editing}
      />
    </div>
  )
}
