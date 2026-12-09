begin;
create table public.initial_booking_intents (
 order_id uuid primary key,
 environment text not null check(environment in ('sandbox','live')),
 request_hash text not null check(request_hash ~ '^[0-9a-f]{64}$'),
 lookup jsonb not null check(jsonb_typeof(lookup)='object'),
 total_minor integer not null check(total_minor>0),
 deposit_minor integer not null check(deposit_minor>0 and deposit_minor<=total_minor),
 deposit_percentage integer not null check(deposit_percentage between 1 and 100),
 state text not null default 'creating' check(state in ('creating','reserved','review','checkout_ready')),
 reservation_id bigint,
 created_at timestamptz not null default now(),
 check(environment<>'live' or state not in ('reserved','checkout_ready') or reservation_id is not null)
);
alter table public.initial_booking_intents enable row level security;
revoke all on public.initial_booking_intents from public,anon,authenticated;
grant select,insert,update on public.initial_booking_intents to service_role;
commit;
