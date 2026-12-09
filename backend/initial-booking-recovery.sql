begin;
create function public.reconcile_initial_booking_intents() returns integer language plpgsql security invoker set search_path='' as $$
declare affected integer;
begin
 with candidates as (
 select i.order_id,case when p.payment_state='confirmed' then 'paid' when p.payment_state='failed' then 'expired' when p.provider_checkout_id is not null then 'checkout_ready' else 'review' end as next_state
 from public.initial_booking_intents i left join public.booking_payments p on p.order_id=i.order_id and p.environment=i.environment and p.amount_minor=i.deposit_minor
 where i.environment='sandbox' and i.state in ('creating','reserved','review') and i.created_at<now()-interval '10 minutes'
 and (i.state<>'review' or p.payment_state in ('confirmed','failed') or p.provider_checkout_id is not null)
 order by i.created_at limit 100 for update of i skip locked
 )
 update public.initial_booking_intents i set state=c.next_state from candidates c where i.order_id=c.order_id;
 get diagnostics affected=row_count;
 return affected;
end;
$$;
revoke all on function public.reconcile_initial_booking_intents() from public,anon,authenticated;
grant execute on function public.reconcile_initial_booking_intents() to service_role;
commit;
