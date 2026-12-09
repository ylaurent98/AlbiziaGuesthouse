# Stripe Checkout setup
## Values to replace
File: [api/create-checkout-session.js](api/create-checkout-session.js)
| Field | Current | Replace with |
|---|---|---|
| mode | payment | Keep for one-time stays |
| success_url | https://example.com/success?session_id={CHECKOUT_SESSION_ID} | Albizia confirmation URL; preserve session template |
| cancel_url | https://example.com/cancel | Albizia return URL |
| line_items[0].price | price_... | Test Price ID for isolated test; for real bookings use server-validated PMS quote and RON price_data instead |
## Configured parameters
File: [api/create-checkout-session.js](api/create-checkout-session.js)
| Parameter | Value |
|---|---|
| ui_mode | hosted_page (SDK >=21; hosted for older SDKs) |
| billing_address_collection | auto |
| phone_number_collection.enabled | false |
| automatic_tax.enabled | false |
| allow_promotion_codes | false |
| submit_type | auto |
| integration_identifier | hosted_web_0001 |
| origin_context | web |
payment_method_collection omitted as instructed for one-time payment.
## Setup
- [package.json](package.json) adds Stripe SDK ^21.0.0; install and verify compatibility with Studio fields. No API version override.
- Set STRIPE_SECRET_KEY (sk_test_...), PAYMENT_MODE=test in protected Vercel preview. Never commit keys. ENABLE_STRIPE_SAMPLE=true only after replacing placeholders and protecting preview. Endpoint POST /api/create-checkout-session returns hosted URL; no PMS mutation.
- Test card 4242 4242 4242 4242, future expiry, any valid-format CVC. Never use live cards here.
- Before real checkout: replace sample with authenticated booking flow, verified server quote, durable idempotency, ledger and signed webhook; set STRIPE_WEBHOOK_SECRET. Confirm amount, currency, mode and payment status before PMS platit. Handle abandoned reservations and refunds. Add consent-aware Meta/GA4 tracking. See [integration specification](backend/payment-integration.md). No webhook or fulfillment implemented yet.
- Resources: https://support.stripe.com and https://docs.stripe.com/mcp
