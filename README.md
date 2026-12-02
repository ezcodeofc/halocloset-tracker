# HaloCloset Tracker

A private tool for tracking clothing inventory, sales, payouts and expenses.

## Local development

Use Node.js 22.12 or later. Run `npm ci` and `npm run dev`, then open the local demo.
Use `.env.example` for a separate development Supabase project.

Migrations for a fresh development database, in order:

- `supabase/migrations/202610130001_tracker.sql`
- `supabase/migrations/202610150001_inventory_corrections.sql`
- `supabase/migrations/20261202192100_sale_price_correction.sql`

Run `npm test`, `npm run typecheck`, `npm run format:check` and `npm run build` to verify changes.
Use synthetic data in development and testing. Production migrations and deployments have a separate release process.
