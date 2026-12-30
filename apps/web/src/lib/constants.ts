import type {
  CustomerType, DealStatus, DealType, FeeType, InvoiceStatus,
  PaymentMethod, PropertyStatus, PropertyType, UserRole,
} from '@khodal/db/types'

type Option<T extends string> = { value: T; label: string }

export const INVOICE_STATUS_META: Record<
  InvoiceStatus,
  { label: string; className: string; dot: string }
> = {
  draft:          { label: 'Draft',          className: 'border-neutral-line bg-neutral-soft text-neutral-text',   dot: 'bg-neutral-text' },
  pending:        { label: 'Pending',        className: 'border-neutral-line bg-neutral-soft text-neutral-text',      dot: 'bg-neutral-text' },
  due_soon:       { label: 'Due soon',       className: 'border-warning-line bg-warning-soft text-warning-text',   dot: 'bg-warning-text' },
  overdue:        { label: 'Overdue',        className: 'border-danger-line bg-danger-soft text-danger-text',      dot: 'bg-danger-text' },
  partially_paid: { label: 'Partially paid', className: 'border-info-line bg-info-soft text-info-text',         dot: 'bg-info-text' },
  paid:           { label: 'Paid',           className: 'border-success-line bg-success-soft text-success-text', dot: 'bg-success-text' },
  cancelled:      { label: 'Cancelled',      className: 'border-neutral-line bg-neutral-soft text-muted-foreground line-through', dot: 'bg-neutral-text' },
}

export const DEAL_STATUS_META: Record<DealStatus, { label: string; className: string }> = {
  draft:     { label: 'Draft',     className: 'border-neutral-line bg-neutral-soft text-neutral-text' },
  active:    { label: 'Active',    className: 'border-info-line bg-info-soft text-info-text' },
  invoiced:  { label: 'Invoiced',  className: 'border-info-line bg-info-soft text-info-text' },
  completed: { label: 'Completed', className: 'border-success-line bg-success-soft text-success-text' },
  cancelled: { label: 'Cancelled', className: 'border-neutral-line bg-neutral-soft text-muted-foreground' },
}

export const PROPERTY_STATUS_META: Record<PropertyStatus, { label: string; className: string }> = {
  available:         { label: 'Available',   className: 'border-success-line bg-success-soft text-success-text' },
  under_negotiation: { label: 'In talks',    className: 'border-warning-line bg-warning-soft text-warning-text' },
  sold:              { label: 'Sold',        className: 'border-neutral-line bg-neutral-soft text-neutral-text' },
  rented:            { label: 'Rented',      className: 'border-info-line bg-info-soft text-info-text' },
  withdrawn:         { label: 'Withdrawn',   className: 'border-neutral-line bg-neutral-soft text-muted-foreground' },
}

export const ROLE_META: Record<UserRole, { label: string; description: string; className: string }> = {
  admin: {
    label: 'Admin',
    description: 'Full access: settings, staff, deals, invoices, payments, exports.',
    className: 'border-special-line bg-special-soft text-special-text',
  },
  accounts: {
    label: 'Accounts',
    description: 'Invoices, payments, reminders and exports across the agency.',
    className: 'border-info-line bg-info-soft text-info-text',
  },
  agent: {
    label: 'Agent',
    description: 'Own deals and their invoices, plus the shared property directory.',
    className: 'border-neutral-line bg-neutral-soft text-neutral-text',
  },
}

export const INVOICE_STATUSES: Option<InvoiceStatus>[] = (
  ['pending', 'due_soon', 'overdue', 'partially_paid', 'paid', 'draft', 'cancelled'] as const
).map((v) => ({ value: v, label: INVOICE_STATUS_META[v].label }))

export const DEAL_STATUSES: Option<DealStatus>[] = (
  ['active', 'invoiced', 'completed', 'draft', 'cancelled'] as const
).map((v) => ({ value: v, label: DEAL_STATUS_META[v].label }))

export const DEAL_TYPES: Option<DealType>[] = [
  { value: 'sale', label: 'Sale' },
  { value: 'rent', label: 'Rent / Lease' },
]

export const FEE_TYPES: Option<FeeType>[] = [
  { value: 'percent', label: 'Percentage' },
  { value: 'flat', label: 'Flat amount' },
]

export const PROPERTY_TYPES: Option<PropertyType>[] = [
  { value: 'residential', label: 'Residential' },
  { value: 'commercial', label: 'Commercial' },
  { value: 'industrial', label: 'Industrial' },
  { value: 'shop', label: 'Shop' },
  { value: 'office', label: 'Office' },
  { value: 'warehouse', label: 'Warehouse / Shed' },
  { value: 'land', label: 'Land / Plot' },
  { value: 'other', label: 'Other' },
]

export const PROPERTY_STATUSES: Option<PropertyStatus>[] = (
  ['available', 'under_negotiation', 'sold', 'rented', 'withdrawn'] as const
).map((v) => ({ value: v, label: PROPERTY_STATUS_META[v].label }))

export const CUSTOMER_TYPES: Option<CustomerType>[] = [
  { value: 'buyer', label: 'Buyer' },
  { value: 'tenant', label: 'Tenant' },
  { value: 'seller', label: 'Seller' },
  { value: 'landlord', label: 'Landlord' },
  { value: 'other', label: 'Other' },
]

export const PAYMENT_METHODS: Option<PaymentMethod>[] = [
  { value: 'upi', label: 'UPI' },
  { value: 'neft', label: 'NEFT' },
  { value: 'rtgs', label: 'RTGS' },
  { value: 'imps', label: 'IMPS' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'other', label: 'Other' },
]

export const OPEN_INVOICE_STATUSES: InvoiceStatus[] =
  ['pending', 'due_soon', 'overdue', 'partially_paid']

export const INDIAN_STATES = [
  'Andhra Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat',
  'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh',
  'Maharashtra', 'Odisha', 'Punjab', 'Rajasthan', 'Tamil Nadu', 'Telangana',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
]
