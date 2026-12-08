# Database health check
Create Supabase project and apply payment-schema.sql, payment-stripe-migration.sql, payment-provider-migration.sql in order on a fresh database.
Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (legacy service_role JWT), CRON_SECRET (random >=32 characters) in Vercel. Never commit secrets.
GET /api/health/database requires Authorization: Bearer <CRON_SECRET>. Returns only ok or generic error. Reads at most one order ID, no writes. Cron runs daily at 08:00 UTC on production deployments only; preview deployments require manual testing. Verify deployment and cron logs. Daily requests do not guarantee Supabase will never pause. No automatic restore or alert delivery implemented. Disable or remove cron if provider policy requires it.
