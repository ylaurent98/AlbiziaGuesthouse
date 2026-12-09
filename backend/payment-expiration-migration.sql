begin;
create function public.release_expired_test_checkout(p_order_id uuid,p_checkout_id text,p_amount_minor integer)
returns void language plpgsql security invoker set search_path='' as $$
declare p public.booking_payments%rowtype;
begin
 select * into p from public.booking_payments where order_id=p_order_id and environment='sandbox' and provider='stripe' and provider_checkout_id=p_checkout_id and amount_minor=p_amount_minor for update;
 if not found then raise exception 'Checkout reconciliation required'; end if;
 if p.payment_state='failed' then return; end if;
 if p.payment_state<>'pending' then raise exception 'Checkout reconciliation required'; end if;
 update public.booking_payments set payment_state='failed' where order_id=p_order_id;
 update public.payment_allocations set state='released' where order_id=p_order_id and state='held';
 if exists(select 1 from public.payment_allocations where order_id=p_order_id and state<>'released') then raise exception 'Allocation reconciliation required'; end if;
end;
$$;
revoke all on function public.release_expired_test_checkout(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.release_expired_test_checkout(uuid,text,integer) to service_role;
commit;
