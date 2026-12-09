begin;
-- Disable the old claim path which did not persist a baseline.
drop function public.claim_pms_payment(uuid);
create function public.claim_pms_payment(p_order_id uuid,p_before_paid_minor bigint,p_lookup jsonb,p_payment_id text,p_amount_minor integer)
returns setof public.booking_payments language plpgsql security invoker set search_path='' as $$
declare rid bigint;
begin
 select reservation_id into rid from public.booking_payments where order_id=p_order_id and environment='live';
 if rid is null or p_before_paid_minor is null or p_before_paid_minor<0 or jsonb_typeof(p_lookup) is distinct from 'object' then return; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pms:'||rid::text,0));
 if exists(select 1 from public.booking_payments where reservation_id=rid and environment='live' and pms_state in ('sending','review')) then return; end if;
 return query update public.booking_payments set pms_state='sending',pms_before_paid_minor=p_before_paid_minor,pms_lookup=p_lookup,pms_attempted_at=now(),pms_checked_at=null,pms_evidence=null
 where order_id=p_order_id and reservation_id=rid and environment='live' and provider='stripe' and payment_state='confirmed' and pms_state='pending' and provider_payment_id=p_payment_id and amount_minor=p_amount_minor and currency='RON'
 returning *;
end;
$$;
revoke all on function public.claim_pms_payment(uuid,bigint,jsonb,text,integer) from public,anon,authenticated;
grant execute on function public.claim_pms_payment(uuid,bigint,jsonb,text,integer) to service_role;
commit;
