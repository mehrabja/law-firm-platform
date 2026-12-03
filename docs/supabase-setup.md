# Supabase Setup Guide (Development & Production)

Follow these steps to connect your own Supabase **development** and **production** projects to the Phase 4 database and security foundation.

> **Important Environment Rule:** Always provision **two separate Supabase projects** — one for `development / staging` (where `supabase/seed.sql` and `supabase/tests/rls_security.sql` may be executed) and one clean `production` project (where demo seeds are **never** run).

---

## 1. Create Supabase Project & Configure Authentication

1. Create a new project in the Supabase Dashboard (choose a region close to your primary users).
2. Navigate to **Authentication → Sign In / Providers → Email**:
   - Keep **Email** provider enabled.
   - **Disable "Allow new users to sign up"** (self-registration must remain off; staff accounts are created/invited exclusively by administrators).
   - Configure custom SMTP before production launch so password-reset emails deliver reliably.
3. Navigate to **Project Settings → Data API**:
   - Confirm **Exposed schemas** contains `public` (and `graphql_public` if needed).
   - **Never add `private`** to Exposed schemas.

---

## 2. Retrieve Modern Supabase API Keys

Navigate to **Project Settings → API Keys** and use the modern key pair (do **not** use legacy `anon` / `service_role` JWT keys):

1. **Project URL** → `PUBLIC_SUPABASE_URL`
2. **Publishable Key (`sb_publishable_...`)** → `PUBLIC_SUPABASE_PUBLISHABLE_KEY`
3. **Secret Key (`sb_secret_...`)** → `SUPABASE_SECRET_KEY` (Server-only secret; store only in local `.env` or Netlify server environment variables — never commit to Git or prefix with `PUBLIC_`).

Copy `.env.example` to `.env` locally (gitignored) and populate your development project values:

```bash
cp .env.example .env
```

---

## 3. Apply Phase 4 SQL Migrations

### Option A — Supabase CLI (Recommended)

```bash
npx supabase login
npx supabase link --project-ref <your-dev-project-ref>
npx supabase db push
```

### Option B — Direct `psql` Execution

Run all four migrations in strict numerical order:

```bash
psql "$DEV_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20260401000001_extensions_enums_and_core_rbac.sql
psql "$DEV_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20260401000002_cms_content_and_relations.sql
psql "$DEV_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20260401000003_rls_policies_and_public_views.sql
psql "$DEV_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20260401000004_storage_buckets_and_policies.sql
```

---

## 4. Verify RLS Security Policies (Development Project Only)

Run the transactional RLS test suite (rolls back all test fixtures automatically):

```bash
psql "$DEV_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_security.sql
```

Confirm you see:
`NOTICE: ALL PHASE 4 RLS SECURITY TESTS PASSED — rolling back synthetic fixtures.`

---

## 5. Seed Development Data (Development / Staging ONLY)

> **NEVER execute `supabase/seed.sql` on your production database.**

```bash
psql "$DEV_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/seed.sql
```

---

## 6. Bootstrap the First Active Administrator

1. In the Supabase Dashboard, open **Authentication → Users → Add user → Create new user** (or invite via email).
2. The `on_auth_user_created` trigger automatically inserts an inactive `reviewer` row in `public.profiles`.
3. Run the following SQL in the Supabase SQL Editor (replacing with the real admin email) to activate the first `admin`:

```sql
UPDATE public.profiles
SET role = 'admin', is_active = true
WHERE email = 'admin@your-real-domain.ir';
```

4. Keep at least one active `admin` account at all times; the anti-escalation trigger blocks an admin from accidentally demoting or deactivating themselves.

---

## 7. Optional: Regenerate TypeScript Types from Live Schema

Once migrations are applied to your project, you can verify parity with `src/types/supabase.ts`:

```bash
npx supabase gen types typescript --project-id <your-dev-project-ref> > src/types/supabase.ts
```
