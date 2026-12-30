import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, Mail, MapPin, Phone } from 'lucide-react'
import { PageHeader } from '@/components/page-header'
import { Button } from '@khodal/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@khodal/ui/card'
import { Badge } from '@khodal/ui/badge'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@khodal/ui/table'
import { DealStatusBadge, DuesIndicator, InvoiceStatusBadge } from '@/components/status-badge'
import { EmptyState } from '@/components/empty-state'
import { requireSession } from '@/lib/auth'
import { getCustomer } from '@/lib/queries'
import { formatCurrency, formatDate, dueLabel } from '@/lib/format'
import { cn } from '@khodal/ui/utils'

export const dynamic = 'force-dynamic'

export async function generateMetadata({
  params,
}: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const record = await getCustomer(id)
  return { title: record?.customer.name ?? 'Customer' }
}

export default async function CustomerDetailPage({
  params,
}: { params: Promise<{ id: string }> }) {
  await requireSession()
  const { id } = await params
  const record = await getCustomer(id)
  if (!record) notFound()

  const { customer, invoices, deals } = record
  const live = invoices.filter((i) => i.status !== 'cancelled')
  const billed = live.reduce((s, i) => s + Number(i.total_amount), 0)
  const paid = live.reduce((s, i) => s + Number(i.amount_paid), 0)
  const outstanding = live.reduce((s, i) => s + Number(i.balance_due), 0)

  return (
    <>
      <PageHeader
        title={customer.name}
        description={[customer.company_name, customer.customer_type].filter(Boolean).join(' · ')}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/customers"><ArrowLeft /> All customers</Link>
          </Button>
        }
      />

      <div className="space-y-5 p-6">
        {/* ------------------------------------------- headline figures */}
        <div className="grid gap-3 sm:grid-cols-4">
          <Card className="p-4">
            <p className="text-muted-foreground text-[12px] font-medium">Total billed</p>
            <p className="tabular mt-1.5 text-xl font-semibold">{formatCurrency(billed)}</p>
          </Card>
          <Card className="p-4">
            <p className="text-muted-foreground text-[12px] font-medium">Total paid</p>
            <p className="tabular mt-1.5 text-xl font-semibold text-success-text">{formatCurrency(paid)}</p>
          </Card>
          <Card className="p-4">
            <p className="text-muted-foreground text-[12px] font-medium">Balance</p>
            <p className={cn('tabular mt-1.5 text-xl font-semibold',
              outstanding > 0 ? 'text-danger-text' : 'text-success-text')}>
              {outstanding > 0 ? formatCurrency(outstanding) : 'Nil'}
            </p>
          </Card>
          <Card className="flex items-center justify-center p-4">
            <DuesIndicator outstanding={outstanding} className="px-3 py-1.5 text-[13px]" />
          </Card>
        </div>

        <div className="grid gap-5 xl:grid-cols-4">
          {/* ------------------------------------------------ contact */}
          <Card className="xl:col-span-1">
            <CardHeader className="pb-0"><CardTitle>Contact</CardTitle></CardHeader>
            <CardContent className="space-y-3 pt-3 text-[13px]">
              {customer.phone && (
                <p className="flex items-center gap-2">
                  <Phone className="text-muted-foreground size-3.5 shrink-0" />
                  <a href={`tel:${customer.phone}`} className="tabular underline-offset-4 hover:underline">
                    {customer.phone}
                  </a>
                </p>
              )}
              {customer.alt_phone && (
                <p className="flex items-center gap-2">
                  <Phone className="text-muted-foreground size-3.5 shrink-0" />
                  <span className="tabular text-muted-foreground">{customer.alt_phone}</span>
                </p>
              )}
              {customer.email ? (
                <p className="flex items-center gap-2">
                  <Mail className="text-muted-foreground size-3.5 shrink-0" />
                  <a href={`mailto:${customer.email}`} className="truncate underline-offset-4 hover:underline">
                    {customer.email}
                  </a>
                </p>
              ) : (
                <p className="rounded-md border border-warning-line bg-warning-soft px-2.5 py-2 text-[12px] text-warning-text">
                  No email on file — automatic reminders cannot reach this customer.
                </p>
              )}
              {(customer.address || customer.city) && (
                <p className="flex gap-2">
                  <MapPin className="text-muted-foreground mt-0.5 size-3.5 shrink-0" />
                  <span className="text-muted-foreground">
                    {[customer.address, customer.city, customer.state, customer.pincode]
                      .filter(Boolean).join(', ')}
                  </span>
                </p>
              )}
              {customer.gstin && (
                <p className="text-muted-foreground">
                  GSTIN <span className="text-foreground font-medium">{customer.gstin}</span>
                </p>
              )}
              {customer.notes && (
                <p className="text-muted-foreground border-t pt-3">{customer.notes}</p>
              )}
            </CardContent>
          </Card>

          {/* ------------------------------------------------ invoices */}
          <Card className="xl:col-span-3">
            <CardHeader className="pb-0"><CardTitle>Invoices</CardTitle></CardHeader>
            <CardContent className="px-0 pt-3 pb-0">
              {invoices.length === 0 ? (
                <EmptyState title="No invoices raised yet" description="Close a deal to start billing." />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-5">Invoice</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Issued</TableHead>
                      <TableHead>Due</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead className="pr-5 text-right">Balance</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {invoices.map((inv) => (
                      <TableRow key={inv.id}>
                        <TableCell className="pl-5">
                          <Link href={`/invoices?focus=${inv.id}`} className="font-medium underline-offset-4 hover:underline">
                            {inv.invoice_number}
                          </Link>
                        </TableCell>
                        <TableCell><InvoiceStatusBadge status={inv.status} /></TableCell>
                        <TableCell className="text-muted-foreground text-[13px]">
                          {formatDate(inv.issue_date, 'd MMM yy')}
                        </TableCell>
                        <TableCell className={cn('text-[13px]',
                          inv.status === 'overdue' ? 'font-medium text-danger-text' : 'text-muted-foreground')}>
                          {inv.balance_due > 0 ? dueLabel(inv.due_date) : formatDate(inv.due_date, 'd MMM yy')}
                        </TableCell>
                        <TableCell className="tabular text-right">{formatCurrency(inv.total_amount)}</TableCell>
                        <TableCell className={cn('tabular pr-5 text-right font-medium',
                          inv.balance_due > 0 ? 'text-danger-text' : 'text-muted-foreground')}>
                          {inv.balance_due > 0 ? formatCurrency(inv.balance_due) : 'Nil'}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>

        {/* ---------------------------------------------- deal history */}
        <Card>
          <CardHeader className="pb-0"><CardTitle>Deal history</CardTitle></CardHeader>
          <CardContent className="px-0 pt-3 pb-0">
            {deals.length === 0 ? (
              <EmptyState title="No deals yet" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-5">Deal</TableHead>
                    <TableHead>Property</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Agent</TableHead>
                    <TableHead>Closed</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="pr-5 text-right">Agency fee</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {deals.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell className="pl-5 font-medium">{d.deal_number}</TableCell>
                      <TableCell className="text-muted-foreground max-w-[240px] truncate text-[13px]">
                        {d.property?.title ?? '—'}
                      </TableCell>
                      <TableCell>
                        <Badge variant="plain" className="border bg-neutral-soft text-neutral-text capitalize">
                          {d.deal_type}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-[13px]">
                        {d.agent?.full_name ?? '—'}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-[13px]">
                        {formatDate(d.closed_on, 'd MMM yy')}
                      </TableCell>
                      <TableCell><DealStatusBadge status={d.status} /></TableCell>
                      <TableCell className="tabular pr-5 text-right font-medium">
                        {formatCurrency(d.fee_amount)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  )
}
