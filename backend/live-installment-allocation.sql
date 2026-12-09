begin;
alter table public.booking_payments drop constraint booking_payments_reservation_id_environment_key;
create unique index booking_payments_sandbox_reservation_unique on public.booking_payments(reservation_id,environment) where environment='sandbox';
create unique index booking_payments_live_initial_unique on public.booking_payments(reservation_id) where environment='live' and payment_purpose in ('deposit','full_payment');
create index booking_payments_live_reservation_idx on public.booking_payments(reservation_id) where environment='live';
create function public.allocate_live_checkout(p_reservation_id bigint,p_amount_minor integer,p_balance_minor integer,p_observed_at timestamptz,p_lookup jsonb) returns uuid language plpgsql security invoker set search_path='' as $$
declare held bigint; oid uuid:=gen_random_uuid();
begin
 if p_reservation_id is null or p_reservation_id<=0 or p_amount_minor is null or p_amount_minor<=0 or p_balance_minor is null or p_balance_minor<p_amount_minor or p_observed_at is null or p_observed_at<now()-interval '30 seconds' or p_observed_at>now() or p_lookup is null or jsonb_typeof(p_lookup)<>'object' then raise exception 'Invalid allocation'; end if;
 perform pg_advisory_xact_lock(hashtextextended('pms:'||p_reservation_id::text,0));
 -- Count all commitments, including payments recorded after the PMS observation.
 select coalesce(sum(amount_minor),0) into held from public.booking_payments where reservation_id=p_reservation_id and environment='live' and (payment_state in ('pending','review') or (payment_state='confirmed' and (pms_state<>'recorded' or pms_attempted_at is null or pms_attempted_at>=p_observed_at)));
 if held+p_amount_minor>p_balance_minor then raise exception 'Insufficient available balance'; end if;
 insert into public.booking_payments(order_id,reservation_id,amount_minor,currency,environment,provider,payment_purpose,registration_lookup) values(oid,p_reservation_id,p_amount_minor,'RON','live','stripe','installment',p_lookup);
 return oid;
end;
$$;
revoke all on function public.allocate_live_checkout(bigint,integer,integer,timestamptz,jsonb) from public,anon,authenticated;
grant execute on function public.allocate_live_checkout(bigint,integer,integer,timestamptz,jsonb) to service_role;
commit;
