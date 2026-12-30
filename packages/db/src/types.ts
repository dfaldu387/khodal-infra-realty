// Hand-maintained mirror of ../migrations. Update both together.

export type UserRole = 'admin' | 'agent' | 'accounts'
export type DealType = 'sale' | 'rent'
export type DealStatus = 'draft' | 'active' | 'invoiced' | 'completed' | 'cancelled'
export type ListingType = 'sale' | 'rent'
export type PropertyType =
  | 'residential' | 'commercial' | 'industrial' | 'shop'
  | 'office' | 'warehouse' | 'land' | 'other'
export type PropertyStatus =
  | 'available' | 'under_negotiation' | 'sold' | 'rented' | 'withdrawn'
export type CustomerType = 'buyer' | 'tenant' | 'seller' | 'landlord' | 'other'
export type FeeType = 'flat' | 'percent'
export type InvoiceStatus =
  | 'draft' | 'pending' | 'due_soon' | 'overdue'
  | 'partially_paid' | 'paid' | 'cancelled'
export type PaymentMethod =
  | 'cash' | 'upi' | 'neft' | 'rtgs' | 'imps' | 'cheque' | 'card' | 'other'
export type ReminderChannel = 'email'
export type ReminderStatus = 'sent' | 'failed' | 'skipped'

export type Organization = {
  id: string
  name: string
  slug: string
  legal_name: string | null
  logo_url: string | null
  tagline: string | null
  address_line1: string | null
  address_line2: string | null
  city: string | null
  state: string | null
  pincode: string | null
  country: string
  phone: string | null
  email: string | null
  website: string | null
  gstin: string | null
  pan: string | null
  bank_name: string | null
  bank_account_name: string | null
  bank_account_no: string | null
  bank_ifsc: string | null
  currency: string
  locale: string
  invoice_prefix: string
  invoice_next_number: number
  deal_next_number: number
  default_payment_window_days: number
  default_tax_rate: number
  invoice_terms: string | null
  signatory_name: string | null
  signatory_title: string | null
  created_at: string
  updated_at: string
}

export type Profile = {
  id: string
  organization_id: string
  full_name: string
  email: string
  phone: string | null
  role: UserRole
  avatar_url: string | null
  commission_rate: number
  is_active: boolean
  invited_by: string | null
  last_seen_at: string | null
  created_at: string
  updated_at: string
}

export type Builder = {
  id: string
  organization_id: string
  name: string
  contact_person: string | null
  phone: string | null
  email: string | null
  address: string | null
  city: string | null
  state: string | null
  website: string | null
  rera_number: string | null
  default_fee_type: FeeType
  default_fee_value: number
  notes: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export type Property = {
  id: string
  organization_id: string
  builder_id: string | null
  code: string | null
  title: string
  property_type: PropertyType
  listing_type: ListingType
  status: PropertyStatus
  address: string | null
  locality: string | null
  city: string | null
  state: string | null
  pincode: string | null
  area_sqft: number | null
  bedrooms: number | null
  price: number | null
  monthly_rent: number | null
  maintenance: number | null
  default_fee_type: FeeType | null
  default_fee_value: number | null
  description: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export type Customer = {
  id: string
  organization_id: string
  name: string
  email: string | null
  phone: string | null
  alt_phone: string | null
  customer_type: CustomerType
  company_name: string | null
  gstin: string | null
  address: string | null
  city: string | null
  state: string | null
  pincode: string | null
  notes: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export type Deal = {
  id: string
  organization_id: string
  deal_number: string
  builder_id: string | null
  property_id: string | null
  customer_id: string
  assigned_agent_id: string | null
  deal_type: DealType
  status: DealStatus
  deal_value: number | null
  agreed_rent: number | null
  lease_months: number | null
  fee_type: FeeType
  fee_value: number
  fee_amount: number
  payment_window_days: number
  closed_on: string
  notes: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export type Invoice = {
  id: string
  organization_id: string
  deal_id: string | null
  customer_id: string
  invoice_number: string
  status: InvoiceStatus
  issue_date: string
  due_date: string
  description: string | null
  subtotal: number
  tax_rate: number
  tax_amount: number
  total_amount: number
  amount_paid: number
  balance_due: number
  reminders_paused: boolean
  notes: string | null
  terms: string | null
  settled_at: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export type Payment = {
  id: string
  organization_id: string
  invoice_id: string
  amount: number
  paid_on: string
  method: PaymentMethod
  reference: string | null
  receipt_url: string | null
  notes: string | null
  recorded_by: string | null
  created_at: string
}

export type ReminderSchedule = {
  id: string
  organization_id: string
  rule_key: string
  name: string
  offset_days: number
  channel: ReminderChannel
  subject_template: string
  body_template: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export type ReminderLog = {
  id: string
  organization_id: string
  invoice_id: string
  schedule_id: string | null
  rule_key: string
  scheduled_for: string
  channel: ReminderChannel
  recipient: string | null
  subject: string | null
  status: ReminderStatus
  provider_message_id: string | null
  error: string | null
  is_manual: boolean
  sent_at: string
  created_at: string
}

export type AuditLog = {
  id: string
  organization_id: string
  actor_id: string | null
  actor_label: string | null
  action: string
  entity_type: string
  entity_id: string | null
  summary: string | null
  before: unknown
  after: unknown
  created_at: string
}

export type DashboardMetrics = {
  total_billed: number
  total_collected: number
  outstanding: number
  overdue_amount: number
  overdue_count: number
  due_soon_count: number
  paid_count: number
  open_count: number
  recovery_rate: number
}

// ---- joined shapes the UI reads -------------------------------------
export type DealWithRelations = Deal & {
  customer: Pick<Customer, 'id' | 'name' | 'email' | 'phone' | 'company_name'> | null
  property: Pick<Property, 'id' | 'title' | 'city' | 'listing_type' | 'property_type'> | null
  builder: Pick<Builder, 'id' | 'name'> | null
  agent: Pick<Profile, 'id' | 'full_name'> | null
  invoices: Pick<Invoice, 'id' | 'invoice_number' | 'status' | 'balance_due' | 'total_amount'>[]
}

export type InvoiceWithRelations = Invoice & {
  customer: Pick<Customer, 'id' | 'name' | 'email' | 'phone' | 'company_name' | 'gstin'
    | 'address' | 'city' | 'state' | 'pincode'> | null
  deal: (Pick<Deal, 'id' | 'deal_number' | 'deal_type' | 'agreed_rent' | 'deal_value'
    | 'fee_type' | 'fee_value' | 'assigned_agent_id'> & {
      property: Pick<Property, 'id' | 'title' | 'property_type' | 'city'> | null
    }) | null
  payments: Payment[]
}

export type CustomerWithTotals = Customer & {
  total_billed: number
  total_paid: number
  outstanding: number
  deal_count: number
  open_invoices: number
}

type Row<T> = { Row: T; Insert: Partial<T>; Update: Partial<T>; Relationships: [] }

export type Database = {
  public: {
    Tables: {
      organizations: Row<Organization>
      profiles: Row<Profile>
      builders: Row<Builder>
      properties: Row<Property>
      customers: Row<Customer>
      deals: Row<Deal>
      invoices: Row<Invoice>
      payments: Row<Payment>
      reminder_schedules: Row<ReminderSchedule>
      reminder_logs: Row<ReminderLog>
      audit_logs: Row<AuditLog>
    }
    Views: { [_ in never]: never }
    Functions: {
      org_dashboard_metrics: { Args: { p_org_id?: string }; Returns: DashboardMetrics[] }
      record_payment: {
        Args: {
          p_invoice_id: string
          p_amount: number
          p_paid_on?: string
          p_method?: PaymentMethod
          p_reference?: string | null
          p_receipt_url?: string | null
          p_notes?: string | null
          p_allow_overpay?: boolean
        }
        Returns: Invoice
      }
      void_payment: { Args: { p_payment_id: string }; Returns: Invoice }
      create_invoice_for_deal: {
        Args: {
          p_deal_id: string
          p_issue_date?: string
          p_tax_rate?: number | null
          p_description?: string | null
          p_notes?: string | null
        }
        Returns: Invoice
      }
      refresh_invoice_statuses: { Args: { p_org_id?: string | null }; Returns: number }
      recalc_invoice: { Args: { p_invoice_id: string }; Returns: Invoice }
      seed_default_reminder_rules: { Args: { p_org_id: string }; Returns: undefined }
      next_invoice_number: { Args: { p_org_id: string }; Returns: string }
    }
    Enums: {
      user_role: UserRole
      deal_type: DealType
      deal_status: DealStatus
      listing_type: ListingType
      property_type: PropertyType
      property_status: PropertyStatus
      customer_type: CustomerType
      fee_type: FeeType
      invoice_status: InvoiceStatus
      payment_method: PaymentMethod
      reminder_channel: ReminderChannel
      reminder_status: ReminderStatus
    }
    CompositeTypes: { [_ in never]: never }
  }
}
