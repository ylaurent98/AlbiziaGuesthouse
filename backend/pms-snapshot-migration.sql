begin;
create table public.pms_booking_snapshots (
 reservation_id text primary key,
 snapshot jsonb not null check(jsonb_typeof(snapshot)='object'),
 fetched_at timestamptz not null
);
alter table public.pms_booking_snapshots enable row level security;
revoke all on public.pms_booking_snapshots from anon, authenticated;
grant select,insert,update on public.pms_booking_snapshots to service_role;
commit;
