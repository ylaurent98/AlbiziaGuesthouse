begin;
create or replace function public.sync_initial_booking_payment() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.payment_state in ('confirmed','failed') then
 update public.initial_booking_intents set state=case when new.payment_state='confirmed' then 'paid' else 'expired' end
 where order_id=new.order_id and environment=new.environment and deposit_minor=new.amount_minor and state in ('creating','reserved','checkout_ready','review');
 end if;
 return new;
end;
$$;
create or replace function public.flag_stale_live_intents() returns integer language plpgsql security invoker set search_path='' as $$
declare affected integer;
begin
 update public.initial_booking_intents set fulfillment_state='review' where environment='live' and fulfillment_state='creating' and fulfillment_attempted_at<clock_timestamp()-interval '5 minutes';
 get diagnostics affected=row_count;
 return affected;
end;
$$;
create function public.recover_paid_initial(p_order_id uuid,p_reservation_id bigint) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_reservation_id is null or p_reservation_id<=0 then return false; end if;
 update public.initial_booking_intents set reservation_id=p_reservation_id,fulfillment_state='reserved',state='paid' where order_id=p_order_id and environment='live' and fulfillment_state='review' and reservation_id is null;
 if not found then return false; end if;
 update public.booking_payments set reservation_id=p_reservation_id where order_id=p_order_id and environment='live' and payment_state='confirmed' and reservation_id is null;
 if not found then raise exception 'Payment binding conflict'; end if;
 return true;
end;
$$;
revoke all on function public.recover_paid_initial(uuid,bigint) from public,anon,authenticated;
grant execute on function public.recover_paid_initial(uuid,bigint) to service_role;
commit;
