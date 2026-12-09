begin;
create table public.pms_review_audit (
 audit_id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.booking_payments(order_id),
 previous_state text not null check(previous_state in ('sending','review')),
 decision text not null check(decision='mark_recorded'),
 reason text not null check(length(trim(reason)) between 10 and 2000),
 evidence jsonb not null,
 decided_at timestamptz not null default now()
);
alter table public.pms_review_audit enable row level security;
revoke all on public.pms_review_audit from public,anon,authenticated;
grant select,insert on public.pms_review_audit to service_role;
create function public.resolve_pms_recorded(p_order_id uuid,p_attempted_at timestamptz,p_checked_at timestamptz,p_reason text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare item public.booking_payments%rowtype;
begin
 if p_reason is null or length(trim(p_reason)) not between 10 and 2000 then raise exception 'Reason required'; end if;
 select * into item from public.booking_payments where order_id=p_order_id and environment='live' and payment_state='confirmed' and pms_state in ('sending','review') and pms_attempted_at=p_attempted_at and pms_checked_at=p_checked_at and pms_checked_at>now()-interval '15 minutes' and pms_attempted_at<now()-interval '5 minutes' and pms_evidence->>'classification'='matching_increase' for update;
 if not found then return false; end if;
 insert into public.pms_review_audit(order_id,previous_state,decision,reason,evidence) values(item.order_id,item.pms_state,'mark_recorded',trim(p_reason),item.pms_evidence);
 update public.booking_payments set pms_state='recorded' where order_id=item.order_id;
 return true;
end;
$$;
revoke all on function public.resolve_pms_recorded(uuid,timestamptz,timestamptz,text) from public,anon,authenticated;
grant execute on function public.resolve_pms_recorded(uuid,timestamptz,timestamptz,text) to service_role;
commit;
