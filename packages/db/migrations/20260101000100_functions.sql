-- =====================================================================
-- FeePulse Estates — functions, RPCs and triggers
-- =====================================================================

-- ------------------------------------------------- tenant/role helpers
-- SECURITY DEFINER so RLS policies can call them without recursing into
-- the profiles policy that is itself being evaluated.
create or replace function auth_org_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select organization_id from profiles where id = auth.uid();
$$;

create or replace function auth_role()
returns user_role
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select role from profiles where id = auth.uid() and is_active;
$$;

create or replace function auth_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((select role = 'admin' from profiles where id = auth.uid() and is_active), false);
$$;

-- Admin and accounts both handle money and org-wide records.
create or replace function auth_is_back_office()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    (select role in ('admin', 'accounts') from profiles where id = auth.uid() and is_active),
    false);
$$;

grant execute on function auth_org_id, auth_role, auth_is_admin, auth_is_back_office to khodal_user;

-- ------------------------------------------------------ audit shortcut
create or replace function write_audit(
  p_org_id      uuid,
  p_action      text,
  p_entity_type text,
  p_entity_id   uuid,
  p_summary     text default null,
  p_before      jsonb default null,
  p_after       jsonb default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_label text;
begin
  select coalesce(nullif(full_name, ''), email) into v_label from profiles where id = auth.uid();

  insert into audit_logs (organization_id, actor_id, actor_label, action, entity_type,
                          entity_id, summary, before, after)
  values (p_org_id, auth.uid(), coalesce(v_label, 'system'), p_action, p_entity_type,
          p_entity_id, p_summary, p_before, p_after);
end;
$$;

-- --------------------------------------------------- numbering helpers
-- Locks the organization row, so two concurrent invoices can never take
-- the same number. The unique constraint is the second line of defence.
create or replace function next_invoice_number(p_org_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_prefix text;
  v_next   integer;
begin
  update organizations
     set invoice_next_number = invoice_next_number + 1
   where id = p_org_id
  returning invoice_prefix, invoice_next_number - 1 into v_prefix, v_next;

  if v_prefix is null then
    raise exception 'Organization % not found', p_org_id using errcode = 'P0002';
  end if;

  return v_prefix || '/' || v_next::text;
end;
$$;

create or replace function next_deal_number(p_org_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_next integer;
begin
  -- Allocated from a counter on the organization row, exactly like
  -- next_invoice_number. UPDATE ... RETURNING locks that row, so two
  -- concurrent deals can never be handed the same number.
  --
  -- The previous version derived it from max(deal_number) via
  -- regexp_replace(deal_number, '\D', '', 'g'), which stripped the YY
  -- prefix along with the dash -- so 'D-260001' read back as 260001 --
  -- and then fed a six-digit value to lpad(..., 4), which TRUNCATES in
  -- Postgres rather than padding. Every deal past the third collided.
  update organizations
     set deal_next_number = deal_next_number + 1
   where id = p_org_id
  returning deal_next_number - 1 into v_next;

  if v_next is null then
    raise exception 'Organization % not found', p_org_id using errcode = 'P0002';
  end if;

  return 'D-' || to_char(current_date, 'YY') ||
         case when v_next >= 10000 then v_next::text
              else lpad(v_next::text, 4, '0') end;
end;
$$;

-- ------------------------------------------------------ fee calculator
create or replace function compute_fee_amount(
  p_fee_type   fee_type,
  p_fee_value  numeric,
  p_base       numeric
)
returns numeric
language sql
immutable
as $$
  select round(
    case when p_fee_type = 'flat' then coalesce(p_fee_value, 0)
         else coalesce(p_base, 0) * coalesce(p_fee_value, 0) / 100
    end, 2);
$$;

-- ------------------------------------------- invoice status derivation
-- Pure function: given the money and the dates, what should the badge say?
create or replace function derive_invoice_status(
  p_total       numeric,
  p_paid        numeric,
  p_due_date    date,
  p_current     invoice_status,
  p_due_soon_window integer default 3
)
returns invoice_status
language sql
stable
as $$
  select case
    when p_current in ('draft', 'cancelled')          then p_current
    when p_paid >= p_total and p_total > 0            then 'paid'::invoice_status
    when p_total = 0                                  then 'paid'::invoice_status
    when p_due_date < current_date                    then 'overdue'::invoice_status
    when p_paid > 0                                   then 'partially_paid'::invoice_status
    when p_due_date <= current_date + p_due_soon_window then 'due_soon'::invoice_status
    else 'pending'::invoice_status
  end;
$$;

-- ------------------------------------------------- recalc one invoice
-- Single source of truth for balance_due. Always called with the invoice
-- row already locked.
create or replace function recalc_invoice(p_invoice_id uuid)
returns invoices
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_inv  invoices;
  v_paid numeric(14,2);
begin
  select * into v_inv from invoices where id = p_invoice_id for update;
  if not found then
    raise exception 'Invoice % not found', p_invoice_id using errcode = 'P0002';
  end if;

  select coalesce(sum(amount), 0) into v_paid from payments where invoice_id = p_invoice_id;

  update invoices
     set amount_paid = v_paid,
         balance_due = greatest(total_amount - v_paid, 0),
         status      = derive_invoice_status(total_amount, v_paid, due_date, status),
         settled_at  = case when v_paid >= total_amount and total_amount > 0
                            then coalesce(settled_at, now()) else null end
   where id = p_invoice_id
  returning * into v_inv;

  return v_inv;
end;
$$;

-- ------------------------------------------------------- record_payment
-- The money path. Runs as one transaction; the FOR UPDATE inside
-- recalc_invoice serialises concurrent callers, so two staff members
-- hitting "Mark as Paid" at the same moment cannot double-count.
create or replace function record_payment(
  p_invoice_id  uuid,
  p_amount      numeric,
  p_paid_on     date default current_date,
  p_method      payment_method default 'upi',
  p_reference   text default null,
  p_receipt_url text default null,
  p_notes       text default null,
  p_allow_overpay boolean default false
)
returns invoices
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_inv     invoices;
  v_before  jsonb;
  v_result  invoices;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment amount must be greater than zero' using errcode = '22023';
  end if;

  -- Lock first; everything below reads a stable row.
  select * into v_inv from invoices where id = p_invoice_id for update;
  if not found then
    raise exception 'Invoice % not found', p_invoice_id using errcode = 'P0002';
  end if;

  if v_inv.organization_id <> auth_org_id() then
    raise exception 'Not permitted for this organization' using errcode = '42501';
  end if;

  if not auth_is_back_office() then
    raise exception 'Only admin or accounts roles may record payments' using errcode = '42501';
  end if;

  if v_inv.status = 'cancelled' then
    raise exception 'Invoice % is cancelled', v_inv.invoice_number using errcode = '22023';
  end if;

  if not p_allow_overpay and p_amount > v_inv.balance_due then
    raise exception 'Payment of % exceeds the outstanding balance of %',
      p_amount, v_inv.balance_due using errcode = '22023';
  end if;

  v_before := to_jsonb(v_inv);

  insert into payments (organization_id, invoice_id, amount, paid_on, method,
                        reference, receipt_url, notes, recorded_by)
  values (v_inv.organization_id, p_invoice_id, p_amount, coalesce(p_paid_on, current_date),
          coalesce(p_method, 'upi'), p_reference, p_receipt_url, p_notes, auth.uid());

  v_result := recalc_invoice(p_invoice_id);

  -- Settling an invoice closes its deal.
  if v_result.status = 'paid' and v_result.deal_id is not null then
    update deals set status = 'completed'
     where id = v_result.deal_id and status <> 'cancelled';
  end if;

  perform write_audit(
    v_inv.organization_id, 'payment.recorded', 'invoice', p_invoice_id,
    format('Recorded %s against %s', p_amount, v_inv.invoice_number),
    v_before, to_jsonb(v_result));

  return v_result;
end;
$$;

-- -------------------------------------------------------- void_payment
create or replace function void_payment(p_payment_id uuid)
returns invoices
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_pay payments;
  v_res invoices;
begin
  select * into v_pay from payments where id = p_payment_id;
  if not found then
    raise exception 'Payment % not found', p_payment_id using errcode = 'P0002';
  end if;

  if v_pay.organization_id <> auth_org_id() or not auth_is_back_office() then
    raise exception 'Not permitted' using errcode = '42501';
  end if;

  delete from payments where id = p_payment_id;
  v_res := recalc_invoice(v_pay.invoice_id);

  perform write_audit(v_pay.organization_id, 'payment.voided', 'invoice', v_pay.invoice_id,
    format('Voided payment of %s', v_pay.amount), to_jsonb(v_pay), null);

  return v_res;
end;
$$;

-- --------------------------------------------- create_invoice_for_deal
create or replace function create_invoice_for_deal(
  p_deal_id     uuid,
  p_issue_date  date default current_date,
  p_tax_rate    numeric default null,
  p_description text default null,
  p_notes       text default null
)
returns invoices
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_deal   deals;
  v_org    organizations;
  v_number text;
  v_sub    numeric(14,2);
  v_tax    numeric(14,2);
  v_total  numeric(14,2);
  v_rate   numeric(5,2);
  v_inv    invoices;
begin
  select * into v_deal from deals where id = p_deal_id for update;
  if not found then
    raise exception 'Deal % not found', p_deal_id using errcode = 'P0002';
  end if;

  if v_deal.organization_id <> auth_org_id() then
    raise exception 'Not permitted for this organization' using errcode = '42501';
  end if;

  select * into v_org from organizations where id = v_deal.organization_id;

  v_rate   := coalesce(p_tax_rate, v_org.default_tax_rate, 0);
  v_sub    := v_deal.fee_amount;
  v_tax    := round(v_sub * v_rate / 100, 2);
  v_total  := v_sub + v_tax;
  v_number := next_invoice_number(v_deal.organization_id);

  insert into invoices (
    organization_id, deal_id, customer_id, invoice_number, status, issue_date, due_date,
    description, subtotal, tax_rate, tax_amount, total_amount, amount_paid, balance_due,
    terms, notes, created_by)
  values (
    v_deal.organization_id, v_deal.id, v_deal.customer_id, v_number, 'pending',
    coalesce(p_issue_date, current_date),
    coalesce(p_issue_date, current_date) + v_deal.payment_window_days,
    coalesce(p_description, 'Professional brokerage / consultancy services'),
    v_sub, v_rate, v_tax, v_total, 0, v_total,
    v_org.invoice_terms, p_notes, auth.uid())
  returning * into v_inv;

  update deals set status = 'invoiced' where id = v_deal.id and status = 'active';

  -- Re-derive immediately: a short payment window can make it due_soon on day one.
  v_inv := recalc_invoice(v_inv.id);

  perform write_audit(v_deal.organization_id, 'invoice.created', 'invoice', v_inv.id,
    format('Invoice %s raised for deal %s', v_number, v_deal.deal_number), null, to_jsonb(v_inv));

  return v_inv;
end;
$$;

-- --------------------------------------------- refresh_invoice_statuses
-- Idempotent sweep the cron runs before sending reminders: moves pending
-- rows into due_soon / overdue as the calendar advances.
create or replace function refresh_invoice_statuses(p_org_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  with updated as (
    update invoices i
       set status = derive_invoice_status(i.total_amount, i.amount_paid, i.due_date, i.status)
     where i.status in ('pending', 'due_soon', 'overdue', 'partially_paid')
       and (p_org_id is null or i.organization_id = p_org_id)
       and i.status is distinct from
           derive_invoice_status(i.total_amount, i.amount_paid, i.due_date, i.status)
    returning 1)
  select count(*) into v_count from updated;

  return v_count;
end;
$$;

-- ------------------------------------------------- dashboard aggregate
create or replace function org_dashboard_metrics(p_org_id uuid default null)
returns table (
  total_billed    numeric,
  total_collected numeric,
  outstanding     numeric,
  overdue_amount  numeric,
  overdue_count   bigint,
  due_soon_count  bigint,
  paid_count      bigint,
  open_count      bigint,
  recovery_rate   numeric
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with scope as (
    select * from invoices
     where organization_id = coalesce(p_org_id, auth_org_id())
       and status <> 'cancelled'
  )
  select
    coalesce(sum(total_amount), 0),
    coalesce(sum(amount_paid), 0),
    coalesce(sum(balance_due), 0),
    coalesce(sum(balance_due) filter (where status = 'overdue'), 0),
    count(*) filter (where status = 'overdue'),
    count(*) filter (where status = 'due_soon'),
    count(*) filter (where status = 'paid'),
    count(*) filter (where status in ('pending','due_soon','overdue','partially_paid')),
    case when coalesce(sum(total_amount), 0) = 0 then 0
         else round(coalesce(sum(amount_paid), 0) * 100 / sum(total_amount), 2) end
  from scope;
$$;

grant execute on function
  record_payment, void_payment, create_invoice_for_deal,
  refresh_invoice_statuses, org_dashboard_metrics,
  next_invoice_number, next_deal_number, compute_fee_amount,
  derive_invoice_status, recalc_invoice
to khodal_user;

-- -------------------------------------------------- deal fee auto-calc
create or replace function deals_before_write()
returns trigger
language plpgsql
as $$
declare
  v_base numeric;
begin
  if new.deal_number is null or new.deal_number = '' then
    new.deal_number := next_deal_number(new.organization_id);
  end if;

  v_base := case when new.deal_type = 'rent'
                 then coalesce(new.agreed_rent, 0)
                 else coalesce(new.deal_value, 0) end;

  -- Only auto-fill when the caller did not set an explicit amount.
  if new.fee_amount is null or new.fee_amount = 0 then
    new.fee_amount := compute_fee_amount(new.fee_type, new.fee_value, v_base);
  end if;

  return new;
end;
$$;

create trigger deals_before_write_trg
  before insert on deals
  for each row execute function deals_before_write();

-- ------------------------------------------- new user -> profile + org
-- Self sign-up creates a fresh agency with the user as admin. An invited
-- user carries organization_id in their metadata and joins that agency.
create or replace function handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_org_id uuid;
  v_role   user_role;
  v_name   text;
  v_org    text;
  v_slug   text;
begin
  v_name := coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1));
  v_org_id := nullif(new.raw_user_meta_data ->> 'organization_id', '')::uuid;
  v_role := coalesce(nullif(new.raw_user_meta_data ->> 'role', ''), 'agent')::user_role;

  if v_org_id is null then
    v_org  := coalesce(nullif(new.raw_user_meta_data ->> 'organization_name', ''), v_name || '''s agency');
    v_slug := regexp_replace(lower(v_org), '[^a-z0-9]+', '-', 'g') || '-' ||
              substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);

    insert into organizations (name, slug, invoice_prefix, default_payment_window_days)
    values (v_org, v_slug, 'INV', 7)
    returning id into v_org_id;

    v_role := 'admin';

    perform seed_default_reminder_rules(v_org_id);
  end if;

  insert into profiles (id, organization_id, full_name, email, role)
  values (new.id, v_org_id, v_name, new.email, v_role)
  on conflict (id) do nothing;

  return new;
end;
$$;

create or replace function seed_default_reminder_rules(p_org_id uuid)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  insert into reminder_schedules (organization_id, rule_key, name, offset_days, subject_template)
  values
    (p_org_id, 't_minus_3', 'Three days before due',  -3, 'Reminder: invoice {{invoice_number}} is due on {{due_date}}'),
    (p_org_id, 'due_today', 'On the due date',         0, 'Invoice {{invoice_number}} is due today'),
    (p_org_id, 'plus_2',    'Two days overdue',        2, 'Overdue: invoice {{invoice_number}}'),
    (p_org_id, 'plus_7',    'One week overdue',        7, 'Second notice: invoice {{invoice_number}} is a week overdue')
  on conflict (organization_id, rule_key) do nothing;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();
