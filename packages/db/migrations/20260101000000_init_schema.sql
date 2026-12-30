-- =====================================================================
-- FeePulse Estates — core schema
-- Multi-tenant: every business row carries organization_id.
-- =====================================================================

create extension if not exists "pgcrypto";
create extension if not exists "pg_trgm";

-- ---------------------------------------------------------------- enums
create type user_role        as enum ('admin', 'agent', 'accounts');
create type deal_type        as enum ('sale', 'rent');
create type deal_status      as enum ('draft', 'active', 'invoiced', 'completed', 'cancelled');
create type listing_type     as enum ('sale', 'rent');
create type property_type    as enum ('residential', 'commercial', 'industrial', 'shop', 'office', 'warehouse', 'land', 'other');
create type property_status  as enum ('available', 'under_negotiation', 'sold', 'rented', 'withdrawn');
create type customer_type    as enum ('buyer', 'tenant', 'seller', 'landlord', 'other');
create type fee_type         as enum ('flat', 'percent');
create type invoice_status   as enum ('draft', 'pending', 'due_soon', 'overdue', 'partially_paid', 'paid', 'cancelled');
create type payment_method   as enum ('cash', 'upi', 'neft', 'rtgs', 'imps', 'cheque', 'card', 'other');
create type reminder_channel as enum ('email');
create type reminder_status  as enum ('sent', 'failed', 'skipped');

-- -------------------------------------------------------- organizations
create table organizations (
  id                           uuid primary key default gen_random_uuid(),
  name                         text not null,
  slug                         text not null unique,
  legal_name                   text,
  logo_url                     text,
  tagline                      text,
  address_line1                text,
  address_line2                text,
  city                         text,
  state                        text,
  pincode                      text,
  country                      text not null default 'India',
  phone                        text,
  email                        text,
  website                      text,
  gstin                        text,
  pan                          text,
  bank_name                    text,
  bank_account_name            text,
  bank_account_no              text,
  bank_ifsc                    text,
  currency                     text not null default 'INR',
  locale                       text not null default 'en-IN',
  invoice_prefix               text not null default 'INV',
  invoice_next_number          integer not null default 1,
  deal_next_number             integer not null default 1,
  default_payment_window_days  integer not null default 7,
  default_tax_rate             numeric(5,2) not null default 0,
  invoice_terms                text,
  signatory_name               text,
  signatory_title              text,
  created_at                   timestamptz not null default now(),
  updated_at                   timestamptz not null default now(),
  constraint organizations_payment_window_ck check (default_payment_window_days between 0 and 365)
);

-- ------------------------------------------------------------- profiles
create table profiles (
  id               uuid primary key references auth.users (id) on delete cascade,
  organization_id  uuid not null references organizations (id) on delete cascade,
  full_name        text not null default '',
  email            text not null,
  phone            text,
  role             user_role not null default 'agent',
  avatar_url       text,
  commission_rate  numeric(5,2) not null default 0,
  is_active        boolean not null default true,
  invited_by       uuid references profiles (id) on delete set null,
  last_seen_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index profiles_org_idx on profiles (organization_id, is_active);

-- ------------------------------------------------------------- builders
create table builders (
  id                 uuid primary key default gen_random_uuid(),
  organization_id    uuid not null references organizations (id) on delete cascade,
  name               text not null,
  contact_person     text,
  phone              text,
  email              text,
  address            text,
  city               text,
  state              text,
  website            text,
  rera_number        text,
  default_fee_type   fee_type not null default 'percent',
  default_fee_value  numeric(12,2) not null default 2,
  notes              text,
  is_active          boolean not null default true,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (organization_id, name)
);
create index builders_org_idx      on builders (organization_id, is_active);
create index builders_name_trgm_ix on builders using gin (name gin_trgm_ops);

-- ----------------------------------------------------------- properties
create table properties (
  id                 uuid primary key default gen_random_uuid(),
  organization_id    uuid not null references organizations (id) on delete cascade,
  builder_id         uuid references builders (id) on delete set null,
  code               text,
  title              text not null,
  property_type      property_type not null default 'residential',
  listing_type       listing_type  not null default 'sale',
  status             property_status not null default 'available',
  address            text,
  locality           text,
  city               text,
  state              text,
  pincode            text,
  area_sqft          numeric(12,2),
  bedrooms           smallint,
  price              numeric(14,2),
  monthly_rent       numeric(14,2),
  maintenance        numeric(14,2),
  default_fee_type   fee_type,
  default_fee_value  numeric(12,2),
  description        text,
  is_active          boolean not null default true,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (organization_id, code)
);
create index properties_org_status_idx on properties (organization_id, status, listing_type);
create index properties_builder_idx    on properties (builder_id);
create index properties_title_trgm_ix  on properties using gin (title gin_trgm_ops);

-- ------------------------------------------------------------ customers
create table customers (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references organizations (id) on delete cascade,
  name             text not null,
  email            text,
  phone            text,
  alt_phone        text,
  customer_type    customer_type not null default 'buyer',
  company_name     text,
  gstin            text,
  address          text,
  city             text,
  state            text,
  pincode          text,
  notes            text,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index customers_org_idx        on customers (organization_id, is_active);
create index customers_name_trgm_ix   on customers using gin (name gin_trgm_ops);
create index customers_phone_idx      on customers (organization_id, phone);

-- ---------------------------------------------------------------- deals
create table deals (
  id                   uuid primary key default gen_random_uuid(),
  organization_id      uuid not null references organizations (id) on delete cascade,
  deal_number          text not null,
  builder_id           uuid references builders (id)   on delete set null,
  property_id          uuid references properties (id) on delete set null,
  customer_id          uuid not null references customers (id) on delete restrict,
  assigned_agent_id    uuid references profiles (id) on delete set null,
  deal_type            deal_type not null,
  status               deal_status not null default 'active',
  deal_value           numeric(14,2),
  agreed_rent          numeric(14,2),
  lease_months         smallint,
  fee_type             fee_type not null default 'percent',
  fee_value            numeric(12,2) not null default 2,
  fee_amount           numeric(14,2) not null,
  payment_window_days  integer not null default 7,
  closed_on            date not null default current_date,
  notes                text,
  created_by           uuid references profiles (id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (organization_id, deal_number),
  constraint deals_fee_amount_ck check (fee_amount >= 0),
  constraint deals_window_ck     check (payment_window_days between 0 and 365)
);
create index deals_org_status_idx on deals (organization_id, status, closed_on desc);
create index deals_agent_idx      on deals (organization_id, assigned_agent_id);
create index deals_customer_idx   on deals (customer_id);

-- ------------------------------------------------------------- invoices
create table invoices (
  id                 uuid primary key default gen_random_uuid(),
  organization_id    uuid not null references organizations (id) on delete cascade,
  deal_id            uuid references deals (id) on delete set null,
  customer_id        uuid not null references customers (id) on delete restrict,
  invoice_number     text not null,
  status             invoice_status not null default 'pending',
  issue_date         date not null default current_date,
  due_date           date not null,
  description        text,
  subtotal           numeric(14,2) not null default 0,
  tax_rate           numeric(5,2)  not null default 0,
  tax_amount         numeric(14,2) not null default 0,
  total_amount       numeric(14,2) not null default 0,
  amount_paid        numeric(14,2) not null default 0,
  balance_due        numeric(14,2) not null default 0,
  reminders_paused   boolean not null default false,
  notes              text,
  terms              text,
  settled_at         timestamptz,
  created_by         uuid references profiles (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  -- Unique invoice numbers per tenant.
  constraint invoices_number_unique unique (organization_id, invoice_number),
  constraint invoices_amounts_ck    check (total_amount >= 0 and amount_paid >= 0),
  constraint invoices_dates_ck      check (due_date >= issue_date)
);
-- The index the dues queue, the dashboard and the cron all ride on.
create index invoices_org_status_due_idx on invoices (organization_id, status, due_date);
create index invoices_customer_idx       on invoices (customer_id);
create index invoices_deal_idx           on invoices (deal_id);
create index invoices_open_due_idx       on invoices (due_date)
  where status in ('pending', 'due_soon', 'overdue', 'partially_paid');

-- ------------------------------------------------------------- payments
create table payments (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references organizations (id) on delete cascade,
  invoice_id       uuid not null references invoices (id) on delete cascade,
  amount           numeric(14,2) not null,
  paid_on          date not null default current_date,
  method           payment_method not null default 'upi',
  reference        text,
  receipt_url      text,
  notes            text,
  recorded_by      uuid references profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  constraint payments_amount_ck check (amount > 0)
);
create index payments_invoice_idx on payments (invoice_id);
create index payments_org_date_idx on payments (organization_id, paid_on desc);

-- --------------------------------------------------- reminder_schedules
-- offset_days is relative to the invoice due date: -3 = three days before,
-- 0 = on the due date, +7 = a week after.
create table reminder_schedules (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations (id) on delete cascade,
  rule_key          text not null,
  name              text not null,
  offset_days       integer not null,
  channel           reminder_channel not null default 'email',
  subject_template  text not null default 'Payment reminder — invoice {{invoice_number}}',
  body_template     text,
  is_active         boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (organization_id, rule_key)
);
create index reminder_schedules_org_idx on reminder_schedules (organization_id, is_active);

-- -------------------------------------------------------- reminder_logs
create table reminder_logs (
  id                   uuid primary key default gen_random_uuid(),
  organization_id      uuid not null references organizations (id) on delete cascade,
  invoice_id           uuid not null references invoices (id) on delete cascade,
  schedule_id          uuid references reminder_schedules (id) on delete set null,
  rule_key             text not null,
  scheduled_for        date not null,
  channel              reminder_channel not null default 'email',
  recipient            text,
  subject              text,
  status               reminder_status not null,
  provider_message_id  text,
  error                text,
  is_manual            boolean not null default false,
  sent_at              timestamptz not null default now(),
  created_at           timestamptz not null default now()
);
-- Idempotency: one automatic send per invoice, per rule, per day.
create unique index reminder_logs_idempotency_uidx
  on reminder_logs (invoice_id, rule_key, scheduled_for)
  where is_manual = false;
create index reminder_logs_org_sent_idx on reminder_logs (organization_id, sent_at desc);
create index reminder_logs_invoice_idx  on reminder_logs (invoice_id, sent_at desc);

-- ------------------------------------------------------------ audit_logs
create table audit_logs (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references organizations (id) on delete cascade,
  actor_id         uuid references profiles (id) on delete set null,
  actor_label      text,
  action           text not null,
  entity_type      text not null,
  entity_id        uuid,
  summary          text,
  before           jsonb,
  after            jsonb,
  created_at       timestamptz not null default now()
);
create index audit_logs_org_created_idx on audit_logs (organization_id, created_at desc);
create index audit_logs_entity_idx      on audit_logs (entity_type, entity_id);

-- --------------------------------------------------------- updated_at
create or replace function set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array[
    'organizations','profiles','builders','properties','customers',
    'deals','invoices','reminder_schedules'
  ] loop
    execute format(
      'create trigger %I_set_updated_at before update on %I
         for each row execute function set_updated_at()', t, t);
  end loop;
end;
$$;
