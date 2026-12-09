begin;
alter table public.initial_booking_intents add column confirmation_state text not null default 'pending' check(confirmation_state in ('pending','sending','sent','review'));
alter table public.initial_booking_intents add column confirmation_attempted_at timestamptz;
alter table public.initial_booking_intents add column confirmation_message_id text;
create function public.claim_booking_confirmation(p_order_id uuid) returns setof public.initial_booking_intents language sql security invoker set search_path='' as $$
 update public.initial_booking_intents i set confirmation_state='sending',confirmation_attempted_at=clock_timestamp()
 where i.order_id=p_order_id and i.environment='live' and i.fulfillment_state='reserved' and i.confirmation_state='pending' and i.guest_details is not null and exists(select 1 from public.booking_payments p where p.order_id=i.order_id and p.environment='live' and p.payment_state='confirmed' and p.pms_state='recorded' and p.reservation_id=i.reservation_id)
 returning i.*;
$$;
revoke all on function public.claim_booking_confirmation(uuid) from public,anon,authenticated;
grant execute on function public.claim_booking_confirmation(uuid) to service_role;
commit;
