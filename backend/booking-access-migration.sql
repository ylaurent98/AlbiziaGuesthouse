begin;
create table public.booking_access_links (
 link_id uuid primary key default gen_random_uuid(),
 token_hash text not null unique check(token_hash ~ '^[0-9a-f]{64}$'),
 reservation_id text not null check(reservation_id ~ '^[0-9]+$'),
 lookup jsonb not null check(jsonb_typeof(lookup)='object'),
 expires_at timestamptz not null,
 revoked_at timestamptz,
 created_at timestamptz not null default now()
);
alter table public.booking_access_links enable row level security;
revoke all on public.booking_access_links from anon,authenticated;
grant select,insert,update on public.booking_access_links to service_role;
commit;
