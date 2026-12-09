begin;
alter table public.booking_payments add column pms_recorded_at timestamptz;
create function public.stamp_pms_recorded() returns trigger language plpgsql set search_path='' as $$
begin
 if new.pms_state='recorded' and old.pms_state is distinct from 'recorded' then new.pms_recorded_at:=clock_timestamp(); end if;
 return new;
end;
$$;
create trigger stamp_pms_recorded before update on public.booking_payments for each row execute function public.stamp_pms_recorded();
-- Existing recorded payments are conservatively counted until a fresh observation after migration.
update public.booking_payments set pms_recorded_at=clock_timestamp() where pms_state='recorded';
create or replace function public.allocate_live_checkout(p_reservation_id bigint,p_amount_minor integer,p_balance_minor integer,p_observed_at timestamptz,p_lookup jsonb) returns uuid language plpgsql security invoker set search_path='' as $$
declare held bigint; oid uuid:=gen_random_uuid();
begin
 if p_reservation_id is null or p_reservation_id<=0 or p_amount_minor is null or p_amount_minor<=0 or p_balance_minor is null or p_balance_minor<p_amount_minor or p_observed_at is null or p_observed_at<now()-interval '30 seconds' or p_observed_at>now() or p_lookup is null or jsonb_typeof(p_lookup)<>'object' then raise exception 'Invalid allocation'; end if;
 perform pg_advisory_xact_lock(hashtextextended('pms:'||p_reservation_id::text,0));
 -- Count all commitments, including payments recorded after the PMS observation.
 select coalesce(sum(amount_minor),0) into held from public.booking_payments where reservation_id=p_reservation_id and environment='live' and (payment_state in ('pending','review') or (payment_state='confirmed' and (pms_state<>'recorded' or pms_recorded_at is null or pms_recorded_at>=p_observed_at)));
 if held+p_amount_minor>p_balance_minor then raise exception 'Insufficient available balance'; end if;
 insert into public.booking_payments(order_id,reservation_id,amount_minor,currency,environment,provider,payment_purpose,registration_lookup) values(oid,p_reservation_id,p_amount_minor,'RON','live','stripe','installment',p_lookup);
 return oid;
end;
$$;
commit;
