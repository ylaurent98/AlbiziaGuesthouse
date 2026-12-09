begin;
create function public.expire_live_checkout(p_order_id uuid,p_checkout_id text,p_amount_minor integer) returns void language plpgsql security invoker set search_path='' as $$
declare p public.booking_payments%rowtype;
begin
 select * into p from public.booking_payments where order_id=p_order_id and environment='live' and provider='stripe' and provider_checkout_id=p_checkout_id and amount_minor=p_amount_minor and currency='RON' for update;
 if not found then raise exception 'Unknown checkout'; end if;
 if p.payment_state='failed' then return; end if;
 if p.payment_state<>'pending' then raise exception 'Payment requires review'; end if;
 update public.booking_payments set payment_state='failed' where order_id=p_order_id;
 update public.initial_booking_intents set state='review' where order_id=p_order_id and environment='live' and state in ('reserved','checkout_ready');
end;
$$;
revoke all on function public.expire_live_checkout(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.expire_live_checkout(uuid,text,integer) to service_role;
commit;
