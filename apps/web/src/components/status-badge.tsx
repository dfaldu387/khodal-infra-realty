import { Badge } from '@khodal/ui/badge'
import { cn } from '@khodal/ui/utils'
import {
  DEAL_STATUS_META, INVOICE_STATUS_META, PROPERTY_STATUS_META, ROLE_META,
} from '@/lib/constants'
import type {
  DealStatus, InvoiceStatus, PropertyStatus, UserRole,
} from '@khodal/db/types'

export function InvoiceStatusBadge({ status, className }: { status: InvoiceStatus; className?: string }) {
  const meta = INVOICE_STATUS_META[status]
  return (
    <Badge variant="plain" className={cn('border', meta.className, className)}>
      <span className={cn('size-1.5 rounded-full', meta.dot)} aria-hidden />
      {meta.label}
    </Badge>
  )
}

export function DealStatusBadge({ status, className }: { status: DealStatus; className?: string }) {
  const meta = DEAL_STATUS_META[status]
  return <Badge variant="plain" className={cn('border', meta.className, className)}>{meta.label}</Badge>
}

export function PropertyStatusBadge({ status, className }: { status: PropertyStatus; className?: string }) {
  const meta = PROPERTY_STATUS_META[status]
  return <Badge variant="plain" className={cn('border', meta.className, className)}>{meta.label}</Badge>
}

export function RoleBadge({ role, className }: { role: UserRole; className?: string }) {
  const meta = ROLE_META[role]
  return <Badge variant="plain" className={cn('border', meta.className, className)}>{meta.label}</Badge>
}

/** The explicit "No dues" / balance indicator the brief asks for. */
export function DuesIndicator({ outstanding, className }: { outstanding: number; className?: string }) {
  if (outstanding <= 0) {
    return (
      <Badge variant="plain" className={cn('border border-success-line bg-success-soft text-success-text', className)}>
        <span className="size-1.5 rounded-full bg-success-text" aria-hidden />
        No dues
      </Badge>
    )
  }
  return (
    <Badge variant="plain" className={cn('border border-danger-line bg-danger-soft text-danger-text tabular', className)}>
      <span className="size-1.5 rounded-full bg-danger-text" aria-hidden />
      {new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(outstanding)} due
    </Badge>
  )
}
