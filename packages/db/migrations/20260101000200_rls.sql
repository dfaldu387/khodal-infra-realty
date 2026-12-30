-- =====================================================================
-- FeePulse Estates — Row Level Security
--
-- Rule of the house: every policy is anchored on organization_id =
-- auth_org_id(). Role then narrows it further:
--   admin    — everything inside the tenant
--   accounts — everything money-shaped; read of the rest
--   agent    — reads the tenant's directory, but only their own deals
--              and the invoices hanging off them
-- Writes to `payments` go exclusively through record_payment(), which is
-- SECURITY DEFINER and takes a row lock — that is why this table has no
-- INSERT policy at all.
-- =====================================================================

alter table organizations      enable row level security;
alter table profiles           enable row level security;
alter table builders           enable row level security;
alter table properties         enable row level security;
alter table customers          enable row level security;
alter table deals              enable row level security;
alter table invoices           enable row level security;
alter table payments           enable row level security;
alter table reminder_schedules enable row level security;
alter table reminder_logs      enable row level security;
alter table audit_logs         enable row level security;

grant usage on schema public to khodal_user;
grant select, insert, update, delete on all tables in schema public to khodal_user;

-- ------------------------------------------------------- organizations
create policy org_select on organizations for select to khodal_user
  using (id = auth_org_id());

create policy org_update on organizations for update to khodal_user
  using (id = auth_org_id() and auth_is_admin())
  with check (id = auth_org_id());

-- ------------------------------------------------------------ profiles
create policy profiles_select on profiles for select to khodal_user
  using (organization_id = auth_org_id());

create policy profiles_insert on profiles for insert to khodal_user
  with check (organization_id = auth_org_id() and auth_is_admin());

create policy profiles_update on profiles for update to khodal_user
  using (organization_id = auth_org_id() and (auth_is_admin() or id = auth.uid()))
  with check (organization_id = auth_org_id());

create policy profiles_delete on profiles for delete to khodal_user
  using (organization_id = auth_org_id() and auth_is_admin() and id <> auth.uid());

-- ------------------------------------- directory tables (shared reads)
do $$
declare t text;
begin
  foreach t in array array['builders', 'properties', 'customers'] loop
    execute format($f$
      create policy %1$s_select on %1$I for select to khodal_user
        using (organization_id = auth_org_id());

      create policy %1$s_insert on %1$I for insert to khodal_user
        with check (organization_id = auth_org_id());

      create policy %1$s_update on %1$I for update to khodal_user
        using (organization_id = auth_org_id())
        with check (organization_id = auth_org_id());

      create policy %1$s_delete on %1$I for delete to khodal_user
        using (organization_id = auth_org_id() and auth_is_admin());
    $f$, t);
  end loop;
end;
$$;

-- --------------------------------------------------------------- deals
create policy deals_select on deals for select to khodal_user
  using (
    organization_id = auth_org_id()
    and (auth_is_back_office()
         or assigned_agent_id = auth.uid()
         or created_by = auth.uid())
  );

create policy deals_insert on deals for insert to khodal_user
  with check (
    organization_id = auth_org_id()
    and (auth_is_back_office() or assigned_agent_id = auth.uid())
  );

create policy deals_update on deals for update to khodal_user
  using (
    organization_id = auth_org_id()
    and (auth_is_back_office() or assigned_agent_id = auth.uid())
  )
  with check (organization_id = auth_org_id());

create policy deals_delete on deals for delete to khodal_user
  using (organization_id = auth_org_id() and auth_is_admin());

-- ------------------------------------------------------------ invoices
create policy invoices_select on invoices for select to khodal_user
  using (
    organization_id = auth_org_id()
    and (auth_is_back_office()
         or exists (select 1 from deals d
                     where d.id = invoices.deal_id
                       and d.assigned_agent_id = auth.uid()))
  );

create policy invoices_insert on invoices for insert to khodal_user
  with check (organization_id = auth_org_id() and auth_is_back_office());

create policy invoices_update on invoices for update to khodal_user
  using (organization_id = auth_org_id() and auth_is_back_office())
  with check (organization_id = auth_org_id());

create policy invoices_delete on invoices for delete to khodal_user
  using (organization_id = auth_org_id() and auth_is_admin());

-- ------------------------------------------------------------ payments
-- Reads only. Inserts and deletes are the RPC's job.
create policy payments_select on payments for select to khodal_user
  using (
    organization_id = auth_org_id()
    and (auth_is_back_office()
         or exists (select 1 from invoices i
                      join deals d on d.id = i.deal_id
                     where i.id = payments.invoice_id
                       and d.assigned_agent_id = auth.uid()))
  );

-- -------------------------------------------------- reminder_schedules
create policy reminder_schedules_select on reminder_schedules for select to khodal_user
  using (organization_id = auth_org_id());

create policy reminder_schedules_write on reminder_schedules for all to khodal_user
  using (organization_id = auth_org_id() and auth_is_back_office())
  with check (organization_id = auth_org_id() and auth_is_back_office());

-- ------------------------------------------------------- reminder_logs
create policy reminder_logs_select on reminder_logs for select to khodal_user
  using (organization_id = auth_org_id());

create policy reminder_logs_insert on reminder_logs for insert to khodal_user
  with check (organization_id = auth_org_id() and auth_is_back_office());

-- ---------------------------------------------------------- audit_logs
create policy audit_logs_select on audit_logs for select to khodal_user
  using (organization_id = auth_org_id() and auth_is_back_office());
