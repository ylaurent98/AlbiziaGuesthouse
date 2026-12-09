begin;
alter table public.booking_payments add column pms_before_paid_minor bigint;
alter table public.booking_payments add column pms_lookup jsonb;
alter table public.booking_payments add column pms_attempted_at timestamptz;
alter table public.booking_payments add column pms_checked_at timestamptz;
alter table public.booking_payments add column pms_evidence jsonb;
create index booking_payments_pms_review_idx on public.booking_payments(pms_checked_at,order_id) where environment='live' and payment_state='confirmed' and pms_state in ('sending','review');
commit;
