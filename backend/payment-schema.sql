-- Apply in Supabase SQL editor. Server-only service role access.
create table public.booking_payments (
 order_id uuid primary key,
 reservation_id bigint not null,
 amount_minor integer not null check (amount_minor > 0),
 currency text not null default 'RON' check (currency = 'RON'),
 environment text not null check (environment in ('sandbox','live')),
 ntp_id text unique,
 payment_state text not null default 'pending' check (payment_state in ('pending','confirmed','failed','review')),
 pms_state text not null default 'pending' check (pms_state in ('pending','sending','recorded','review')),
 marketing_consent boolean not null default false,
 analytics_consent boolean not null default false,
 created_at timestamptz not null default now(),
 confirmed_at timestamptz,
 unique(reservation_id, environment)
);
alter table public.booking_payments enable row level security;
revoke all on public.booking_payments from anon, authenticated;
grant select,insert,update on public.booking_payments to service_role;
-- Atomic claim. A lost PMS response must be reconciled, never automatically retried.
create function public.claim_pms_payment(p_order_id uuid)
returns setof public.booking_payments language sql security invoker set search_path = '' as $$
 update public.booking_payments set pms_state='sending'
 where order_id=p_order_id and environment='live' and payment_state='confirmed' and pms_state='pending'
 returning *;
$$;
revoke all on function public.claim_pms_payment(uuid) from public, anon, authenticated;
grant execute on function public.claim_pms_payment(uuid) to service_role;
