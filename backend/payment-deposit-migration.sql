begin;
create table public.deposit_policy (
 nights_min integer primary key check(nights_min>0),
 percentage integer not null check(percentage between 1 and 100)
);
insert into public.deposit_policy values (1,100),(2,50),(3,30);
alter table public.deposit_policy enable row level security;
revoke all on public.deposit_policy from anon,authenticated;
grant select,update on public.deposit_policy to service_role;
alter table public.booking_payments add column booking_total_minor integer;
alter table public.booking_payments add column deposit_percentage integer;
alter table public.booking_payments add constraint deposit_snapshot_valid check (
 (booking_total_minor is null and deposit_percentage is null) or
 (booking_total_minor is not null and deposit_percentage is not null and booking_total_minor >= amount_minor and deposit_percentage between 1 and 100)
);
commit;
