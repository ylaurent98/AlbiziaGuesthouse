begin;
alter table public.booking_payments alter column reservation_id drop not null;
alter table public.booking_payments add constraint live_reservation_required check (environment <> 'live' or reservation_id is not null);
commit;
