begin;
create table public.payment_allocations (
 order_id uuid primary key default gen_random_uuid(),
 reservation_id text not null,
 environment text not null check(environment='sandbox'),
 amount_minor integer not null check(amount_minor>0),
 state text not null default 'held' check(state in ('held','confirmed','released')),
 created_at timestamptz not null default now()
);
create index payment_allocations_reservation_idx on public.payment_allocations(reservation_id,environment);
alter table public.payment_allocations enable row level security;
revoke all on public.payment_allocations from anon,authenticated;
grant select,insert,update on public.payment_allocations to service_role;
create function public.allocate_test_payment(p_reservation_id text,p_amount_minor integer,p_balance_minor integer)
returns uuid language plpgsql security invoker set search_path='' as $$
declare used bigint; new_id uuid;
begin
 if p_reservation_id is null or p_reservation_id !~ '^[0-9]+$' or p_amount_minor is null or p_balance_minor is null or p_amount_minor<=0 or p_balance_minor<0 then raise exception 'Invalid allocation'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('sandbox:'||p_reservation_id,0));
 select coalesce(sum(amount_minor),0) into used from public.payment_allocations where reservation_id=p_reservation_id and environment='sandbox' and state in ('held','confirmed');
 if p_amount_minor::bigint+used>p_balance_minor then raise exception 'Insufficient available balance'; end if;
 insert into public.payment_allocations(reservation_id,environment,amount_minor) values(p_reservation_id,'sandbox',p_amount_minor) returning order_id into new_id;
 return new_id;
end;
$$;
revoke all on function public.allocate_test_payment(text,integer,integer) from public,anon,authenticated;
grant execute on function public.allocate_test_payment(text,integer,integer) to service_role;
commit;
