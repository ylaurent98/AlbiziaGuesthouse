begin;
alter table public.booking_payments add column stripe_checked_at timestamptz;
alter table public.booking_payments add column dispatch_checked_at timestamptz;
create index booking_payments_stripe_queue_idx on public.booking_payments(environment,stripe_checked_at asc nulls first,created_at,order_id) where payment_state='pending';
create index booking_payments_dispatch_queue_idx on public.booking_payments(dispatch_checked_at asc nulls first,confirmed_at,order_id) where environment='live' and payment_state='confirmed' and pms_state='pending';
commit;
