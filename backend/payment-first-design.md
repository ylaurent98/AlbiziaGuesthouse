# Payment-first initial booking

Selected architecture: collect deposit using hosted Stripe Checkout before creating any PMS reservation. Sandbox and subsequent installments remain separate.

1. Validate quote and store durable private booking intent including guest contact details, quoted room/rate, dates, occupancy and deposit. Restrict access and retention of guest data.
2. Create and attach Stripe session with stable order ID; ledger must allow live initial payments before a reservation ID exists.
3. On verified paid webhook, atomically claim fulfillment, recheck availability and quoted price, then submit send_booking with stable external reference. Persist reservation ID before registering payment.
4. On definitive unavailability or price mismatch, refund verified payment using a stable Stripe idempotency key and notify guest. On ambiguous PMS response, reconcile by external reference; never blindly repeat send_booking or refund while reservation outcome is unknown.
5. Register deposit once using existing PMS claim path, then issue confirmation and manage-booking link. Report unresolved exceptions to staff.
6. Expired/unpaid intents remain private leads; no PMS reservation. Daily dashboard report separates abandoned, paid, confirmed, refund and review states. Follow-up subject to applicable privacy and marketing rules.

Do not enable live initial checkout until the payment-first implementation is complete. Existing reservation-first path is intentionally blocked. No live payments or PMS writes are authorized by this design change.
