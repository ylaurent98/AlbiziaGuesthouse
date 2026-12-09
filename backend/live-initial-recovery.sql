begin;
create or replace function public.sync_initial_booking_payment() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.payment_state in ('confirmed','failed') then
 update public.initial_booking_intents set state=case when new.payment_state='confirmed' then 'paid' when new.environment='sandbox' then 'expired' else 'review' end
 where order_id=new.order_id and environment=new.environment and deposit_minor=new.amount_minor and state in ('reserved','checkout_ready','review');
 end if;
 return new;
end;
$$;
create function public.flag_stale_live_intents() returns integer language plpgsql security invoker set search_path='' as $$
declare affected integer;
begin
 update public.initial_booking_intents set state='review' where environment='live' and state in ('creating','reserved') and created_at<now()-interval '15 minutes';
 get diagnostics affected=row_count;
 return affected;
end;
$$;
revoke all on function public.flag_stale_live_intents() from public,anon,authenticated;
grant execute on function public.flag_stale_live_intents() to service_role;
commit;
