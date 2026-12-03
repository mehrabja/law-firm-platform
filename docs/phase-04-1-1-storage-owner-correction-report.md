# Phase 4.1.1 — Supabase Storage `owner_id` Correction Report

**Date:** 2026-12-03
**Scope:** Forward-only correction of Supabase Storage ownership policies for `private-documents`, transactional SQL test coverage, static TypeScript test assertions, and documentation consistency. Historical Migrations `001`–`005` were not modified, and Phase 5 was not started.

---

## 1. Exact Files Changed

### Created
- `supabase/migrations/20261203000006_phase4_storage_owner_id_fix.sql`
- `docs/phase-04-1-1-storage-owner-correction-report.md`

### Updated
- `supabase/tests/rls_security.sql`
- `src/lib/supabase/phase4-security.test.ts`
- `docs/rls-security.md`
- `docs/supabase-setup.md`
- `docs/phase-04-1-security-corrections-report.md`
- `docs/phase-04-report.md`
- `docs/database-schema.md`

---

## 2. Old vs. New Storage Ownership Policy Behavior (`private-documents`)

| Policy / Operation | Previous Behavior (Migration 004) | Corrected Behavior (Migration 006) |
| :--- | :--- | :--- |
| **`private_documents_select_admin_or_owner_lawyer` (SELECT)** | Checked deprecated `owner = (SELECT auth.uid())` | Checks current text column `owner_id = (SELECT auth.uid()::text)` for active `lawyer`; active `admin` reads all; zero `anon` or other-role access |
| **`private_documents_insert_admin_or_lawyer` (INSERT)** | Allowed `admin` or `lawyer` without checking `owner_id` on insert | Allows active `admin`, or active `lawyer` **only** when `owner_id = (SELECT auth.uid()::text)` (blocks uploading an object attributed to another user's ID); zero `anon` or other-role uploads |
| **`private_documents_update_admin_only` (UPDATE)** | Active `admin` only | Preserved unchanged (active `admin` only) |
| **`private_documents_delete_admin_only` (DELETE)** | Active `admin` only | Preserved unchanged (active `admin` only) |
| **`public-media` bucket & policies** | Public read, staff upload, admin/editor update, admin delete | Completely unchanged |

### Operational Guidance Documented
- Real files must always be uploaded, moved, and deleted through the Supabase Storage API (`supabase.storage.from(...)`), allowing the Storage service to manage `owner_id` and object metadata safely.
- Direct `storage.objects` inserts in `supabase/tests/rls_security.sql` are strictly isolated, rolled-back development-test setup fixtures.
- Public-view documentation was also clarified: there are **11 public content views** with publication/demo filters, plus **`public_site_settings`** as a singleton configuration view without publication or demo fields (all using `WITH (security_invoker = true)`).

---

## 3. Automated Test Results

*(Executed after the final edit in this turn.)*

- `npm run lint` (`astro check`): **Passed** — 88 files, 0 errors, 0 warnings, 0 hints
- `npm run build` (`astro build`): **Passed** — all **42** public static HTML routes generated cleanly in `dist/`
- `npx --yes tsx --test src/lib/supabase/phase4-security.test.ts`: **Passed** — 11/11 tests passed (including Migration `006` `owner_id = (SELECT auth.uid()::text)` assertions and verifying no deprecated `owner =` comparisons remain in Migration `006` or `rls_security.sql`)
- `npx --yes tsx --test`: **Passed** — 27/27 tests passed across all 4 test files (`content.test.ts`, `focusTrap.test.ts`, `formatters.test.ts`, `phase4-security.test.ts`)

---

## 4. Historical Migrations & Live Project Confirmations

- **Historical Migrations `001`–`005` Untouched:** Confirmed none of the five prior migration files (`20260401000001` through `20261203000005`) were edited or replaced; the fix is strictly forward-only in `20261203000006_phase4_storage_owner_id_fix.sql`.
- **No Live Supabase Project Modified:** Confirmed zero connections or deployments were made to any development or production Supabase project. Live PostgreSQL verification of `supabase/tests/rls_security.sql` remains pending execution against your own Supabase development project after pushing Migrations `001`–`006`.
- **Local Git Environment Note:** This build sandbox does not contain a local `.git` repository (`fatal: not a git repository`), so `git commit` could not be executed locally here. Commit these changes to `main` on `https://github.com/mehrabja/law-firm-platform` using:
  `fix(phase-4): use Supabase Storage owner_id for private documents`
