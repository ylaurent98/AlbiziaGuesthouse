begin;

-- payment-first-migration
alter table public.booking_payments drop constraint live_reservation_required;
alter table public.booking_payments add constraint live_reservation_required check(environment<>'live' or reservation_id is not null or (payment_purpose in ('deposit','full_payment') and pms_state='pending'));
alter table public.initial_booking_intents add column guest_details jsonb check(guest_details is null or jsonb_typeof(guest_details)='object');
alter table public.initial_booking_intents add column fulfillment_state text not null default 'awaiting_payment' check(fulfillment_state in ('awaiting_payment','creating','reserved','review','refund_required','refunded'));
alter table public.initial_booking_intents add column fulfillment_attempted_at timestamptz;
alter table public.initial_booking_intents add column refund_id text;
create function public.claim_paid_initial(p_order_id uuid) returns setof public.initial_booking_intents language sql security invoker set search_path='' as $$
 update public.initial_booking_intents i set fulfillment_state='creating',fulfillment_attempted_at=clock_timestamp()
 where i.order_id=p_order_id and i.environment='live' and i.fulfillment_state='awaiting_payment' and i.guest_details is not null and exists(select 1 from public.booking_payments p where p.order_id=i.order_id and p.environment='live' and p.payment_state='confirmed' and p.reservation_id is null and p.amount_minor=i.deposit_minor and p.provider='stripe' and p.provider_payment_id is not null)
 returning i.*;
$$;
revoke all on function public.claim_paid_initial(uuid) from public,anon,authenticated;
grant execute on function public.claim_paid_initial(uuid) to service_role;
create function public.bind_paid_initial(p_order_id uuid,p_reservation_id bigint) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_reservation_id is null or p_reservation_id<=0 then raise exception 'Invalid reservation'; end if;
 update public.initial_booking_intents set reservation_id=p_reservation_id,fulfillment_state='reserved',state='paid' where order_id=p_order_id and environment='live' and fulfillment_state='creating' and reservation_id is null;
 if not found then return false; end if;
 update public.booking_payments set reservation_id=p_reservation_id where order_id=p_order_id and environment='live' and payment_state='confirmed' and reservation_id is null;
 if not found then raise exception 'Payment binding conflict'; end if;
 return true;
end;
$$;
revoke all on function public.bind_paid_initial(uuid,bigint) from public,anon,authenticated;
grant execute on function public.bind_paid_initial(uuid,bigint) to service_role;


-- payment-first-recovery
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


-- payment-first-queue
alter table public.initial_booking_intents add column fulfillment_checked_at timestamptz;
create index initial_fulfillment_queue on public.initial_booking_intents(fulfillment_checked_at,created_at) where environment='live' and state='paid' and fulfillment_state in ('awaiting_payment','review','refund_required');


-- booking-notifications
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
