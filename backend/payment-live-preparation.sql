begin;
-- Apply after pms-review-migration.sql.
alter table public.booking_payments add column if not exists registration_lookup jsonb;
alter table public.booking_payments add constraint live_registration_lookup_object check(registration_lookup is null or jsonb_typeof(registration_lookup)='object');
alter table public.pms_review_audit drop constraint pms_review_audit_decision_check;
alter table public.pms_review_audit add constraint pms_review_audit_decision_check check(decision in ('mark_recorded','authorize_retry'));
create function public.authorize_pms_retry(p_order_id uuid,p_attempted_at timestamptz,p_checked_at timestamptz,p_reason text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare item public.booking_payments%rowtype;
begin
 if p_reason is null or length(trim(p_reason)) not between 20 and 2000 then raise exception 'Reason required'; end if;
 select * into item from public.booking_payments where order_id=p_order_id and environment='live' and payment_state='confirmed' and pms_state in ('sending','review') and pms_attempted_at=p_attempted_at and pms_checked_at=p_checked_at and pms_checked_at>now()-interval '15 minutes' and pms_attempted_at<now()-interval '30 minutes' and pms_evidence->>'classification'='no_increase' for update;
 if not found then return false; end if;
 insert into public.pms_review_audit(order_id,previous_state,decision,reason,evidence) values(item.order_id,item.pms_state,'authorize_retry',trim(p_reason),item.pms_evidence);
 update public.booking_payments set pms_state='pending',pms_checked_at=null,pms_evidence=null where order_id=item.order_id;
 return true;
end;
$$;
revoke all on function public.authorize_pms_retry(uuid,timestamptz,timestamptz,text) from public,anon,authenticated;
grant execute on function public.authorize_pms_retry(uuid,timestamptz,timestamptz,text) to service_role;
create function public.live_payment_totals(p_reservation_id bigint)
returns table(pending_minor bigint,confirmed_minor bigint) language sql security invoker set search_path='' as $$
 select coalesce(sum(amount_minor) filter(where payment_state in ('pending','review')),0),coalesce(sum(amount_minor) filter(where payment_state='confirmed' and pms_state<>'recorded'),0)
 from public.booking_payments where reservation_id=p_reservation_id and environment='live';
$$;
revoke all on function public.live_payment_totals(bigint) from public,anon,authenticated;
grant execute on function public.live_payment_totals(bigint) to service_role;
commit;
