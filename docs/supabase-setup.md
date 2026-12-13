# Supabase Setup Guide (Development & Production)

Follow these steps to provision and connect separate Supabase **development/staging** and **production** projects. Run new migrations and SQL verification against development/staging first; do not point this workflow at Production during Vercel Preview preparation.

> **Important Environment Rule:** Always maintain **two separate Supabase projects** — one for `development / staging` (where `supabase/seed.sql` and `supabase/tests/rls_security.sql` may be executed) and one clean `production` project (where demo seeds are **never** run). Production database migration deployment remains pending your own Supabase project provisioning.

---

## 1. Create Supabase Project & Configure Authentication

1. Create a new project in the Supabase Dashboard.
2. Navigate to **Authentication → Sign In / Providers → Email**:
   - Keep **Email** provider enabled.
   - **Disable "Allow new users to sign up"** (self-registration must remain off; staff accounts are created/invited exclusively by administrators).
   - Configure custom SMTP before production launch for password-reset delivery.
3. Navigate to **Project Settings → Data API**:
   - Confirm **Exposed schemas** contains `public` (and `graphql_public` if needed).
   - **Never add `private`** to Exposed schemas.

---

## 2. Retrieve Modern Supabase API Keys

Navigate to **Project Settings → API Keys** and use ONLY the modern key pair (legacy `anon` / `service_role` JWT keys are explicitly rejected by `src/lib/supabase/env.ts`):

1. **Project URL** (`https://<project-ref>.supabase.co`) → `PUBLIC_SUPABASE_URL`
2. **Publishable Key** (must start with `sb_publishable_`) → `PUBLIC_SUPABASE_PUBLISHABLE_KEY`
3. **Secret Key** (must start with `sb_secret_`) → `SUPABASE_SECRET_KEY` (Server-only secret; never commit to Git or prefix with `PUBLIC_`).

Copy `.env.example` to `.env` locally (gitignored) and populate your development project values:

```bash
cp .env.example .env
```

---

## 3. Apply All Nine Ordered SQL Migrations (001–009)

Migrations are strictly forward-only and **must** be applied in numerical order through Migration 009 (`20261212000009_profiles_privilege_guard_invoker.sql`). Apply all nine migrations to a dedicated development/staging Supabase project first. Apply the same nine migrations to the separate Production project only during an explicitly approved Production release; never run the demo seed in Production and never apply Production migrations as part of Preview setup.

### Option A — Supabase CLI (Recommended)

```bash
npx supabase login
npx supabase link --project-ref <your-dev-project-ref>
npx supabase db push
```

### Option B — Direct `psql` Execution

```bash
psql "$DEV_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20260401000001_extensions_enums_and_core_rbac.sql
psql "$DEV_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20260401000002_cms_content_and_relations.sql
psql "$DEV_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20260401000003_rls_policies_and_public_views.sql
psql "$DEV_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20260401000004_storage_buckets_and_policies.sql
psql "$DEV_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261203000005_phase4_security_hardening.sql
psql "$DEV_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261203000006_phase4_storage_owner_id_fix.sql
psql "$DEV_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261212000007_public_rate_limit_windows.sql
psql "$DEV_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261212000008_mux_webhook_digest_idempotency.sql
psql "$DEV_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261212000009_profiles_privilege_guard_invoker.sql
```

---

## 4. Run Live Multi-Role RLS & Storage Verification (Development Project Only)

After applying Migrations `001`–`009`, execute the transactional RLS and atomic rate-limit test suite against your **development** Supabase PostgreSQL instance (rolls back automatically):

```bash
psql "$DEV_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_security.sql
```

Confirm you see:
`NOTICE: ALL PHASE 4.1.1 RLS & STORAGE SECURITY TESTS PASSED — rolling back synthetic fixtures.`

> **Storage Upload Rule:** Direct `storage.objects` inserts in `rls_security.sql` are strictly isolated development-test fixtures. All real application uploads, moves, and deletes must go through the Supabase Storage API so the Storage service manages `owner_id` and object metadata safely.

---

## 5. Seed Development Data (Development / Staging ONLY)

> **NEVER execute `supabase/seed.sql` on your production database.**
> All seed fixtures remain tagged `is_demo = true` so Migration 005 blocks them from ever appearing in public `anon` reads or `public_*` views.

```bash
psql "$DEV_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/seed.sql
```

---

## 6. Bootstrap the First Active Administrator

1. In the Supabase Dashboard, open **Authentication → Users → Add user → Create new user** (or invite via email).
2. The `on_auth_user_created` trigger automatically creates an inactive `reviewer` row in `public.profiles`.
3. Run the following SQL in the Supabase SQL Editor (replacing with the real admin email) to activate the first `admin`:

```sql
UPDATE public.profiles
SET role = 'admin', is_active = true
WHERE email = 'admin@your-real-domain.ir';
```

4. Keep at least one active `admin` account at all times; the anti-escalation trigger prevents an admin from accidentally self-demoting or self-deactivating.
