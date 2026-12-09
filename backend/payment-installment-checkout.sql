begin;
create function public.allocate_test_checkout(p_reservation_id text,p_amount_minor integer,p_balance_minor integer)
returns uuid language plpgsql security invoker set search_path='' as $$
declare id uuid;
begin
 id:=public.allocate_test_payment(p_reservation_id,p_amount_minor,p_balance_minor);
 insert into public.booking_payments(order_id,amount_minor,currency,environment,provider) values(id,p_amount_minor,'RON','sandbox','stripe');
 return id;
end;
$$;
revoke all on function public.allocate_test_checkout(text,integer,integer) from public,anon,authenticated;
grant execute on function public.allocate_test_checkout(text,integer,integer) to service_role;
create function public.confirm_test_allocation() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.environment='sandbox' and new.payment_state='confirmed' and old.payment_state is distinct from new.payment_state then
 update public.payment_allocations set state='confirmed' where order_id=new.order_id and state='held' and amount_minor=new.amount_minor;
 if exists(select 1 from public.payment_allocations where order_id=new.order_id and state<>'confirmed') then raise exception 'Allocation reconciliation required'; end if;
 end if;
 return new;
end;
$$;
create trigger confirm_test_allocation after update of payment_state on public.booking_payments for each row execute function public.confirm_test_allocation();
commit;
