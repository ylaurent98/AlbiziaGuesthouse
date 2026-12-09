begin;
alter table public.initial_booking_intents add column fulfillment_checked_at timestamptz;
create index initial_fulfillment_queue on public.initial_booking_intents(fulfillment_checked_at,created_at) where environment='live' and state='paid' and fulfillment_state in ('awaiting_payment','review','refund_required');
commit;
