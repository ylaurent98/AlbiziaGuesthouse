# Stripe payment integration (not enabled)
Use Stripe hosted Checkout in test mode first. Never collect card details.
Server configuration: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, PAYMENT_MODE=test, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, APP_ORIGIN. Optional META_PIXEL_ID, META_ACCESS_TOKEN, GA4_MEASUREMENT_ID, GA4_API_SECRET. Never commit secrets.
## Proposed routes
- POST /api/payments/start: validate quote, create PMS reservation and ledger entry, create Checkout Session with server-derived RON amount and stable order UUID in metadata, use Stripe idempotency key. Do not trust client amounts or reservation IDs.
- POST /api/payments/webhook: verify Stripe signature against raw body, retrieve session from Stripe, verify payment_status=paid, amount_total, currency, order metadata and livemode. Handle checkout.session.completed and checkout.session.async_payment_succeeded; unpaid sessions are not success. Persist verified result before acknowledgement.
- GET /api/payments/status: authenticate with opaque booking access token; return minimal status.
- Return page: display pending until server confirms; never infer success from redirect.
## PMS
Apply payment-schema.sql and Stripe migration before implementation. Only confirmed live transactions may claim PMS delivery. Call platit with reservation ID, amount in RON, tip_plata card. On ambiguous outcome mark review; never automatically repeat. Test mode must not mutate PMS payment records.
## Analytics
Consent defaults to denied. Meta browser PageView, ViewContent, InitiateCheckout only after marketing consent; Purchase only after verified payment. Meta CAPI uses same event_id as browser Purchase, stable order UUID. GA4 purchase uses transaction_id=order UUID, value actually paid, currency RON, only after analytics consent. Avoid double sending GA4 purchase from browser and server. Google Ads import GA4 purchase or use one dedicated conversion, not both as primary. Persist consent and permitted attribution identifiers at checkout; do not send test transactions to production analytics.
## Release gates
Stripe test credentials, signed webhook tests, database deployment, protected booking creation, durable booking idempotency, payment outbox/reconciliation, consent UI, abandoned reservation policy, refunds workflow. No live payment or tracking endpoints enabled by this document.
