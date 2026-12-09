begin;
create function public.test_allocation_totals(p_reservation_id text)
returns table(pending_minor bigint, confirmed_minor bigint)
language sql stable security invoker set search_path='' as $$
 select coalesce(sum(amount_minor) filter(where state='held'),0),coalesce(sum(amount_minor) filter(where state='confirmed'),0)
 from public.payment_allocations where reservation_id=p_reservation_id and environment='sandbox';
$$;
revoke all on function public.test_allocation_totals(text) from public,anon,authenticated;
grant execute on function public.test_allocation_totals(text) to service_role;
commit;
