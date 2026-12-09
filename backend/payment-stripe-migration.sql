-- Apply after payment-schema.sql, before accepting any payments.
alter table public.booking_payments rename column ntp_id to stripe_payment_intent_id;
alter table public.booking_payments add column stripe_checkout_session_id text unique;
-- Existing sandbox environment represents Stripe test mode.
