begin;
alter table public.booking_payments add column payment_purpose text not null default 'unknown' check(payment_purpose in ('unknown','test_sample','deposit','full_payment','installment'));
update public.booking_payments p set payment_purpose='installment'
where p.environment='sandbox' and exists(select 1 from public.payment_allocations a where a.order_id=p.order_id and a.environment=p.environment);
update public.booking_payments set payment_purpose=case when deposit_percentage=100 then 'full_payment' else 'deposit' end
where environment='sandbox' and payment_purpose='unknown' and booking_total_minor is not null and deposit_percentage between 1 and 100;
create or replace function public.allocate_test_checkout(p_reservation_id text,p_amount_minor integer,p_balance_minor integer)
returns uuid language plpgsql security invoker set search_path='' as $$
declare id uuid;
begin
 id:=public.allocate_test_payment(p_reservation_id,p_amount_minor,p_balance_minor);
 insert into public.booking_payments(order_id,amount_minor,currency,environment,provider,payment_purpose) values(id,p_amount_minor,'RON','sandbox','stripe','installment');
 return id;
end;
$$;
commit;
