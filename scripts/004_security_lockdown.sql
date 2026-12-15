-- Tithe in Pi security lockdown
-- Apply this ENTIRE file in the Supabase SQL editor for project olfuqxvmcbuohdyyuvyh.
-- Do not run only part of it. Apply it together with the app deploy that reads
-- public.public_churches and writes only through server routes.
--
-- After this migration:
--   * anon/authenticated can SELECT only the public columns of listed churches
--   * they cannot read emails, PINs, verification tokens, or other private columns
--   * they cannot INSERT, UPDATE, or DELETE churches, reports, or requests
--   * plaintext onboarding PINs are wiped (they were world-readable and are compromised)
--   * submissions (register, report, request) and onboarding go through the Next.js
--     server, which uses the service role
--
-- Re-running this file is safe.

-- ---------------------------------------------------------------------------
-- Columns the app and this lockdown need. IF NOT EXISTS keeps this idempotent
-- on a database that already picked some of these up outside the repo scripts.
-- ---------------------------------------------------------------------------

alter table public.churches
  add column if not exists onboarding_step integer default 0,
  add column if not exists onboarding_completed boolean default false,
  add column if not exists trust_level text default 'listed',
  add column if not exists wallet_confirmed boolean default false,
  add column if not exists verification_method text,
  add column if not exists verification_link text,
  add column if not exists leader_name text,
  add column if not exists leader_title text,
  add column if not exists charity_number text,
  add column if not exists physical_address text,
  add column if not exists last_updated timestamptz default now(),
  add column if not exists email_verified boolean default false,
  add column if not exists email_verified_at timestamptz,
  add column if not exists onboard_pin text,
  add column if not exists onboard_pin_hash text,
  add column if not exists onboard_pin_expires_at timestamptz,
  add column if not exists onboard_pin_attempts integer not null default 0,
  add column if not exists onboard_pin_locked_until timestamptz,
  add column if not exists email_verification_token_hash text,
  add column if not exists email_verification_expires_at timestamptz,
  add column if not exists email_normalized text;

comment on column public.churches.onboard_pin is
  'Deprecated plaintext PIN. Must stay NULL. Secrets live in onboard_pin_hash.';
comment on column public.churches.onboard_pin_hash is
  'HMAC-SHA256 of the onboarding PIN, keyed with the server PIN_PEPPER. Never grant this column to anon.';
comment on column public.churches.email_verification_token_hash is
  'SHA-256 of the single-use email verification token. Never grant this column to anon.';

-- Plaintext PINs were readable by anyone with the anon key. Discard them.
update public.churches
set onboard_pin = null
where onboard_pin is not null;

update public.churches
set email_normalized = lower(trim(email))
where email is not null
  and (email_normalized is null or email_normalized = '');

update public.churches
set onboard_pin_attempts = 0
where onboard_pin_attempts is null;

-- ---------------------------------------------------------------------------
-- Submission tables. Create them only when missing so an existing production
-- table (and its rows) is left in place. The app writes these via the service
-- role; anon is not granted access below.
-- ---------------------------------------------------------------------------

create table if not exists public.church_requests (
  id uuid primary key default gen_random_uuid(),
  church_name text not null,
  city text not null,
  country text not null,
  website text,
  requester_email text,
  created_at timestamptz not null default now()
);

create table if not exists public.church_reports (
  id uuid primary key default gen_random_uuid(),
  church_id uuid references public.churches (id) on delete cascade,
  reason text not null,
  details text,
  reporter_email text,
  created_at timestamptz not null default now()
);

create table if not exists public.security_events (
  id uuid primary key default gen_random_uuid(),
  action text not null,
  bucket_key text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_churches_trust_level on public.churches (trust_level);
create index if not exists idx_churches_email_normalized on public.churches (email_normalized);
create unique index if not exists idx_churches_onboard_pin_hash
  on public.churches (onboard_pin_hash)
  where onboard_pin_hash is not null;
create unique index if not exists idx_churches_email_token_hash
  on public.churches (email_verification_token_hash)
  where email_verification_token_hash is not null;
create index if not exists security_events_lookup_idx
  on public.security_events (action, bucket_key, created_at desc);
create index if not exists security_events_created_at_idx
  on public.security_events (created_at);

-- ---------------------------------------------------------------------------
-- Enable RLS, then drop every existing policy. scripts/003 granted anon
-- select, insert, AND update on churches. Those policies (and any others
-- added in the dashboard) are removed here on purpose.
-- ---------------------------------------------------------------------------

alter table public.churches enable row level security;
alter table public.churches force row level security;
alter table public.church_requests enable row level security;
alter table public.church_requests force row level security;
alter table public.church_reports enable row level security;
alter table public.church_reports force row level security;
alter table public.security_events enable row level security;
alter table public.security_events force row level security;

do $$
declare
  pol record;
begin
  for pol in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('churches', 'church_requests', 'church_reports', 'security_events')
  loop
    execute format('drop policy if exists %I on %I.%I', pol.policyname, pol.schemaname, pol.tablename);
  end loop;
end
$$;

-- Public directory rows only. Private columns are revoked below, so this
-- policy cannot expose email, PIN, or verification secrets.
create policy churches_public_read
  on public.churches
  for select
  to anon, authenticated
  using (
    trust_level is null
    or trust_level in ('listed', 'pi_ready', 'pending', 'verified', 'highly_verified')
  );

-- No INSERT/UPDATE/DELETE policies: anon and authenticated cannot write.
-- No policies at all on requests, reports, or security_events: anon cannot
-- read or write them. The Next.js server uses the service role, which
-- bypasses RLS, and checks every write itself.

revoke all privileges on table public.churches from PUBLIC, anon, authenticated;
revoke all privileges on table public.church_requests from PUBLIC, anon, authenticated;
revoke all privileges on table public.church_reports from PUBLIC, anon, authenticated;
revoke all privileges on table public.security_events from PUBLIC, anon, authenticated;

grant select (
  id,
  name,
  denomination,
  city,
  country,
  website,
  description,
  wallet_address,
  trust_level,
  wallet_confirmed,
  leader_name,
  leader_title,
  last_updated,
  created_at
) on table public.churches to anon, authenticated;

grant all privileges on table public.churches to service_role;
grant all privileges on table public.church_requests to service_role;
grant all privileges on table public.church_reports to service_role;
grant all privileges on table public.security_events to service_role;

-- Public projection. security_invoker so RLS and column grants still apply
-- to the caller. select * on this view cannot return private columns because
-- those columns are not in the view.
create or replace view public.public_churches
with (security_invoker = true) as
select
  id,
  name,
  denomination,
  city,
  country,
  website,
  description,
  wallet_address,
  coalesce(trust_level, 'listed') as trust_level,
  coalesce(wallet_confirmed, false) as wallet_confirmed,
  leader_name,
  leader_title,
  last_updated,
  created_at
from public.churches
where trust_level is null
   or trust_level in ('listed', 'pi_ready', 'pending', 'verified', 'highly_verified');

revoke all privileges on table public.public_churches from PUBLIC, anon, authenticated;
grant select on table public.public_churches to anon, authenticated, service_role;

comment on view public.public_churches is
  'Directory-safe church columns for approved/listed trust levels. Do not add email, PIN, or token columns.';

notify pgrst, 'reload schema';
