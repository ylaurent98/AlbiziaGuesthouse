begin;
alter table public.initial_booking_intents drop constraint initial_booking_intents_state_check;
alter table public.initial_booking_intents add constraint initial_booking_intents_state_check check(state in ('creating','reserved','review','checkout_ready','paid','expired'));
create function public.sync_initial_booking_payment() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.environment='sandbox' and new.payment_state in ('confirmed','failed') then
 update public.initial_booking_intents set state=case when new.payment_state='confirmed' then 'paid' else 'expired' end
 where order_id=new.order_id and environment=new.environment and deposit_minor=new.amount_minor and state in ('reserved','checkout_ready','review');
 end if;
 return new;
end;
$$;
revoke all on function public.sync_initial_booking_payment() from public,anon,authenticated;
grant execute on function public.sync_initial_booking_payment() to service_role;
create trigger sync_initial_booking_payment after update of payment_state on public.booking_payments for each row execute function public.sync_initial_booking_payment();
update public.initial_booking_intents i set state=case when p.payment_state='confirmed' then 'paid' else 'expired' end
from public.booking_payments p where i.order_id=p.order_id and i.environment=p.environment and i.environment='sandbox' and i.deposit_minor=p.amount_minor and p.payment_state in ('confirmed','failed') and i.state in ('reserved','checkout_ready','review');
commit;
