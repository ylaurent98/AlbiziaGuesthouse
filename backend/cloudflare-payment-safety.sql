begin;

-- Keep the intent and ledger in one transaction. Duplicate order IDs still fail,
-- and no guest contact details are persisted for sandbox bookings.
create function public.create_initial_checkout_order(
 p_order_id uuid, p_environment text, p_request_hash text, p_lookup jsonb,
 p_total_minor integer, p_deposit_minor integer, p_deposit_percentage integer,
 p_guest_details jsonb
) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_environment not in ('live','sandbox')
 or (p_environment='live' and p_guest_details is null)
 or (p_environment='sandbox' and p_guest_details is not null)
 then raise exception 'Invalid booking environment'; end if;

 insert into public.initial_booking_intents
 (order_id,environment,request_hash,lookup,total_minor,deposit_minor,deposit_percentage,state,guest_details)
 values (p_order_id,p_environment,p_request_hash,p_lookup,p_total_minor,p_deposit_minor,p_deposit_percentage,
 case when p_environment='live' then 'creating' else 'reserved' end,p_guest_details);

 insert into public.booking_payments
 (order_id,environment,provider,amount_minor,booking_total_minor,deposit_percentage,payment_purpose,registration_lookup)
 values (p_order_id,p_environment,'stripe',p_deposit_minor,p_total_minor,p_deposit_percentage,
 case when p_deposit_percentage=100 then 'full_payment' else 'deposit' end,
 case when p_environment='live' then p_lookup end);
 return true;
end;
$$;
revoke all on function public.create_initial_checkout_order(uuid,text,text,jsonb,integer,integer,integer,jsonb) from public,anon,authenticated;
grant execute on function public.create_initial_checkout_order(uuid,text,text,jsonb,integer,integer,integer,jsonb) to service_role;

-- Select across the entire queue, while returning only one eligible order.
create function public.next_booking_confirmation()
returns table(order_id uuid) language sql stable security invoker set search_path='' as $$
 select i.order_id
 from public.initial_booking_intents i
 join public.booking_payments p on p.order_id=i.order_id and p.environment=i.environment
 where i.environment='live' and i.fulfillment_state='reserved' and i.confirmation_state='pending'
 and i.guest_details is not null and p.payment_state='confirmed' and p.pms_state='recorded'
 and p.reservation_id=i.reservation_id
 order by i.created_at,i.order_id
 limit 1;
$$;
revoke all on function public.next_booking_confirmation() from public,anon,authenticated;
grant execute on function public.next_booking_confirmation() to service_role;

commit;
