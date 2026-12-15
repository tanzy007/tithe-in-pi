-- Testnet App-to-User welcome gifts.
-- Apply this entire file in the Supabase SQL editor for project olfuqxvmcbuohdyyuvyh.
-- The app writes this table with the service role. Anon cannot read or write it.
-- Re-running this file is safe.

create table if not exists public.a2u_payments (
  id uuid primary key default gen_random_uuid(),
  uid text not null,
  payment_id text,
  txid text,
  amount numeric not null,
  memo text not null,
  status text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint a2u_payments_status_check
    check (status in ('pending', 'submitted', 'completed', 'cancelled', 'failed'))
);

create unique index if not exists a2u_payments_one_gift
  on public.a2u_payments (uid)
  where status in ('pending', 'submitted', 'completed');

create unique index if not exists a2u_payments_payment_id
  on public.a2u_payments (payment_id)
  where payment_id is not null;

alter table public.a2u_payments enable row level security;
alter table public.a2u_payments force row level security;

do $$
declare
  pol record;
begin
  for pol in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'a2u_payments'
  loop
    execute format('drop policy if exists %I on public.a2u_payments', pol.policyname);
  end loop;
end
$$;

revoke all privileges on table public.a2u_payments from PUBLIC, anon, authenticated;
grant all privileges on table public.a2u_payments to service_role;

comment on table public.a2u_payments is
  'One Testnet welcome gift per Pi user. No anon access. Service role only.';

notify pgrst, 'reload schema';
