# Payment integration (not enabled)
Use NETOPIA API v2 hosted checkout, never collect card details. Official sample: https://github.com/netopiapayments/sample-app-js
Required server configuration: NETOPIA_API_KEY, NETOPIA_POS_SIGNATURE, NETOPIA_PUBLIC_KEY, NETOPIA_MODE=sandbox, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, APP_ORIGIN. Optional META_PIXEL_ID, META_ACCESS_TOKEN, GA4_MEASUREMENT_ID, GA4_API_SECRET. Never commit secrets.
## Proposed routes
- POST /api/payments/start: server creates reservation and ledger entry, derives amount from validated quote, starts hosted checkout. Do not accept client-supplied reservation IDs or amounts as authoritative.
- POST /api/payments/notify: verify raw IPN signature and payload with official SDK; independently query provider status; match order ID, transaction ID, amount, currency and merchant. Persist verified result before acknowledgement.
- GET /api/payments/status: authenticate with opaque booking access token; return minimal status, never customer data.
- Return page: display pending until server confirms; never infer success from redirect.
## PMS
Apply payment-schema.sql first. Only confirmed live transactions may claim PMS delivery. Call platit with reservation ID, amount in RON, tip_plata card. On ambiguous outcome mark review; never automatically repeat. Sandbox must not mutate PMS payment records.
## Analytics
Consent defaults to denied. Meta browser PageView, ViewContent, InitiateCheckout only after marketing consent; Purchase only after verified payment. Meta CAPI uses same event_id as browser Purchase, stable order UUID. GA4 purchase uses transaction_id=order UUID, value actually paid, currency RON, only after analytics consent. Avoid double sending GA4 purchase from browser and server. Google Ads import GA4 purchase or use one dedicated conversion, not both as primary. Do not transmit personal data without appropriate consent and lawful basis. Persist consent and permitted attribution identifiers at checkout; do not send test transactions to production analytics.
## Release gates
Merchant sandbox credentials, official SDK verification tests, database deployment, protected booking creation, durable booking idempotency, payment outbox/reconciliation, consent UI, abandoned reservation policy, refunds workflow. No live payment or tracking endpoints enabled by this document.
