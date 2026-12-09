# Backend deployment checkpoint

Keep PAYMENT_MODE=test. Do not enable live checkout or automatic PMS writes.

Apply in order after initial-booking-migration.sql:
1. initial-booking-lifecycle.sql
2. initial-booking-recovery.sql
3. live-checkout-expiration.sql
4. live-initial-recovery.sql

The live initial function is deliberately not exposed by the public checkout route yet.
Live launch blockers:
- Verify cancellation / unpaid reservation expiry behavior with 5starDesk.
- Implement live installment allocation with transaction-level reservation lock; remove legacy reservation/environment uniqueness only with replacement safeguards.
- Recover uncertain reservation outcomes using external reference; never blindly repeat send_booking.
- Recover missing Stripe checkout bindings and reconcile live pending sessions.
- Schedule stale live intent review and ensure payment dispatch cannot starve other orders.
- Verify SQL migrations in a disposable database, then sandbox integration.
- Add rate limiting, customer notifications, refund/dispute handling and operational alerts.
- Disable or protect legacy direct reservation route before exposing live checkout.

No production secrets should be stored in this repository.
