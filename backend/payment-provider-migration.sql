-- Apply after payment-schema.sql and payment-stripe-migration.sql, once only.
begin;
alter table public.booking_payments add column provider text not null default 'stripe' check(provider in ('stripe','netopia'));
alter table public.booking_payments rename column stripe_payment_intent_id to provider_payment_id;
alter table public.booking_payments rename column stripe_checkout_session_id to provider_checkout_id;
alter table public.booking_payments drop constraint if exists booking_payments_ntp_id_key;
alter table public.booking_payments drop constraint if exists booking_payments_stripe_checkout_session_id_key;
alter table public.booking_payments add unique(provider,environment,provider_payment_id);
alter table public.booking_payments add unique(provider,environment,provider_checkout_id);
commit;
