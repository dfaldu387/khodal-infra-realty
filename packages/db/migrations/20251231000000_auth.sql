-- =====================================================================
-- Accounts and sessions, owned by the app itself.
--
-- The app connects as the database owner. For a signed-in request it
-- switches to the unprivileged role khodal_user and sets app.user_id for
-- the length of one transaction; auth.uid() reads that back, and every
-- row-level-security policy hangs off it. khodal_user can call auth.uid()
-- but cannot read any table in this schema.
--
-- The khodal_user role itself is created by `npm run db:setup`.
-- =====================================================================

create schema if not exists auth;

create table auth.users (
  id                  uuid primary key default gen_random_uuid(),
  email               text not null,
  password_hash       text,                       -- null until an invite is accepted
  raw_user_meta_data  jsonb not null default '{}',
  invite_token_hash   text unique,
  invite_expires_at   timestamptz,
  failed_logins       integer not null default 0,
  locked_until        timestamptz,
  last_sign_in_at     timestamptz,
  created_at          timestamptz not null default now(),
  constraint users_email_lower_ck check (email = lower(email)),
  constraint users_email_unique unique (email)
);

-- Only a SHA-256 of the cookie value is stored, so a leaked table cannot
-- be replayed as live sessions.
create table auth.sessions (
  token_hash  text primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now()
);
create index sessions_user_idx on auth.sessions (user_id);

create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('app.user_id', true), '')::uuid;
$$;

grant usage on schema auth to khodal_user;
grant execute on function auth.uid() to khodal_user;
