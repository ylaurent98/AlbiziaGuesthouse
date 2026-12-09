begin;
create table public.pms_test_claims (
 order_id uuid not null references public.booking_payments(order_id),
 test_run_id uuid not null,
 claimed_at timestamptz not null default now(),
 before_paid_minor bigint not null check(before_paid_minor>=0),
 lookup jsonb not null check(jsonb_typeof(lookup)='object'),
 primary key(order_id,test_run_id)
);
alter table public.pms_test_claims enable row level security;
revoke all on public.pms_test_claims from public,anon,authenticated;
grant select,insert on public.pms_test_claims to service_role;
create function public.claim_test_pms_payment(p_order_id uuid,p_test_run_id uuid,p_before_paid_minor bigint,p_lookup jsonb)
returns boolean language sql security invoker set search_path='' as $$
 with claimed as (
 insert into public.pms_test_claims(order_id,test_run_id,before_paid_minor,lookup)
 select order_id,p_test_run_id,p_before_paid_minor,p_lookup
 from public.booking_payments
 where order_id=p_order_id and environment='sandbox' and payment_state='confirmed' and pms_state='pending'
 on conflict(order_id,test_run_id) do nothing
 returning order_id
 )
 select exists(select 1 from claimed);
$$;
revoke all on function public.claim_test_pms_payment(uuid,uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.claim_test_pms_payment(uuid,uuid,bigint,jsonb) to service_role;
commit;
