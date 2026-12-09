begin;
create table public.bookings (
 booking_id uuid primary key default gen_random_uuid(),
 reservation_id bigint,
 environment text not null check(environment in ('sandbox','live')),
 total_minor integer not null check(total_minor>0),
 currency text not null default 'RON' check(currency='RON'),
 checkin date not null,
 checkout date not null check(checkout>checkin),
 deposit_percentage integer not null check(deposit_percentage between 1 and 100),
 pms_balance_minor integer check(pms_balance_minor>=0),
 pms_balance_checked_at timestamptz,
 created_at timestamptz not null default now(),
 unique(reservation_id,environment),
 unique(booking_id,environment),
 check(environment<>'live' or reservation_id is not null)
);
alter table public.bookings enable row level security;
revoke all on public.bookings from anon,authenticated;
grant select,insert,update on public.bookings to service_role;
alter table public.booking_payments add column booking_id uuid;
alter table public.booking_payments add foreign key(booking_id,environment) references public.bookings(booking_id,environment);
-- Keep legacy uniqueness until live installment allocation and reconciliation are implemented.
create index booking_payments_booking_idx on public.booking_payments(booking_id);
commit;
