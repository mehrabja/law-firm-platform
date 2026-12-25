# Row Level Security (RLS) & RBAC Architecture (Phase 4, 4.1 & 4.1.1)

This document defines the exact database-level security model enforced by Migrations `001` through `006` (`20261203000005_phase4_security_hardening.sql` and `20261203000006_phase4_storage_owner_id_fix.sql`). Every rule below maps directly to SQL policies, column grants, and triggers in `supabase/migrations/`.

---

## 1. Core Security Principles

1. **Mandatory RLS Everywhere:** `ENABLE ROW LEVEL SECURITY` is enabled on all **26 tables** (20 core + 6 join tables) and `storage.objects`. No public table defaults to open access.
2. **Admin-Only Publishing & Archiving:** Only an active `admin` may transition content to `published` or `archived`, modify already published/archived rows, verify credentials/case studies, approve testimonials, or delete content.
3. **Strict Public Non-Demo Isolation:** Every public content `anon` policy and all **11** public content views enforce `status = 'published' AND is_demo = false` (plus `is_demo = false` on `categories`, `tags`, and `media_metadata`). All 8 M:N join tables validate **both** parent sides. The separate `public_site_settings` view is a singleton configuration view without publication or demo fields. Demo content (`is_demo = true`) is never exposed publicly even when `status = 'published'`.
4. **Never Trust `user_metadata`:** Authorization reads exclusively from `public.profiles` (`role`, `is_active`) via `STABLE SECURITY DEFINER SET search_path = ''` helpers inside the non-exposed `private` schema (`private.current_user_role()`, `private.is_active_staff()`, `private.has_any_role(...)`, `private.is_admin()`, `private.current_lawyer_id()`), invoked inside `(SELECT ...)` subqueries to prevent RLS recursion.
5. **Privilege Escalation Prevention:**
   - `private.handle_new_user()` initializes new `auth.users` profiles as inactive `reviewer` (`is_active = false`).
   - `private.prevent_profile_privilege_escalation()` blocks non-admins from changing `role`, `is_active`, or `id`, and blocks admins from self-demoting or self-deactivating.
6. **Read-Only Reviewer Design:** `reviewer` has **zero** direct `INSERT`, `UPDATE`, or `DELETE` policies on content or comment tables. If a future phase adds a reviewer approval/comment-moderation workflow, it **must** be implemented via a narrowly scoped server-side endpoint (Netlify Function) or validated RPC rather than granting broad table-level `UPDATE` privileges.
7. **Least-Privilege `anon` Column Grants:** Migration 005 revokes broad table privileges from `anon` across all 26 tables and grants `SELECT` strictly on public columns plus columns required by RLS predicates (`id`, `status`, `is_demo`, etc.). Internal editorial and PII columns (`created_by`, `reviewed_by`, `reviewed_at`, `author_profile_id`, `profile_id`, `approved_by`, `approved_at`, `uploaded_by`, `updated_by`, `last_publish_triggered_at`, `author_email`, `moderated_by`, `moderated_at`, `mux_upload_id`, `mux_asset_id`, `last_mux_event_id`) cannot be queried directly by `anon`, while all **11** public content views plus `public_site_settings` (all `WITH (security_invoker = true)`) remain fully operational under `anon`.

---

## 2. Final Role Access Control Matrix (Enforced by Migrations 001–005)

| Table / Resource | `anon` (Public / Build) | Inactive `authenticated` | `reviewer` | `lawyer` | `editor` | `admin` |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`profiles`** | None (Revoked) | Read/update own non-role fields | Read/update own non-role fields | Read/update own non-role fields | Read/update own non-role fields | Full CRUD (cannot self-demote/self-deactivate/self-delete) |
| **`site_settings`** | Read public columns only (no `updated_by` / `last_publish_triggered_at`) | None | Read | Read | Read | Read & Update |
| **`pages`, `practice_areas`, `faqs`, `offices`** | Read `published` + `is_demo = false` (public cols only) | None | Read `in_review` & `published` only (Read-only) | Read all | Read all; INSERT/UPDATE **only** `draft`/`in_review` (cannot publish, archive, or edit published/archived) | Full CRUD (sole publisher/archiver) |
| **`lawyers`** | Read `published` + `is_demo = false` (no `profile_id`/staff cols) | None | Read `in_review` & `published` only (Read-only) | Read all; UPDATE own linked row **only** in `draft`/`in_review` (`verified_credentials = false`) | Read all; INSERT/UPDATE **only** `draft`/`in_review` (`verified_credentials = false`) | Full CRUD |
| **`legal_articles`, `blog_posts`, `educational_videos`** | Read `published` + `is_demo = false` (public cols only; no internal Mux/staff cols) | None | Read `in_review` & `published` only (Read-only) | Read all; INSERT/UPDATE **own** rows only in `draft`/`in_review` (cannot publish/archive or edit others) | Read all; INSERT/UPDATE **only** `draft`/`in_review` (cannot publish, archive, or edit published/archived) | Full CRUD |
| **`testimonials`** | Read `published` + `is_approved` + `has_consent` + `is_demo = false` (no `approved_by`/staff cols) | None | Read `in_review` & `published` only (Read-only) | Read all | Read all; INSERT/UPDATE **only** unapproved `draft`/`in_review` | Full CRUD (sole approver/publisher) |
| **`case_studies`** | Read `published` + `verified_by_firm` + `is_demo = false` (public cols only) | None | Read `in_review` & `published` only (Read-only) | Read all | Read all; INSERT/UPDATE **only** unverified `draft`/`in_review` | Full CRUD (sole verifier/publisher) |
| **`categories`, `tags`** | Read `is_demo = false` (public cols only) | None | Read | Read | Read, Create, Update | Full CRUD |
| **8 M:N Join Tables** | Read only when **both** parent records are published & `is_demo = false` | None | Read all | Read all; manage `article_tags`/`blog_tags` on own `draft`/`in_review` | Read all; manage links only on `draft`/`in_review` parents | Full CRUD |
| **`consultation_requests`** | **None (Revoked)** | **None** | **None** | Read & update **assigned** requests only | **None** | Full CRUD |
| **`comments`** | Read `approved` on published non-demo targets (no `author_email`/moderation cols) | None | Read all (Read-only; future moderation via server endpoint/RPC) | None | Read all (Read-only) | Full CRUD |
| **`activity_logs`** | **None (Revoked)** | **None** | Append own actor log only | Append own actor log only | Append own actor log only | Read all & Append own (Immutable: zero UPDATE/DELETE) |
| **`media_metadata`** | Read `public-media` + `visibility = 'public'` + `is_demo = false` (no `uploaded_by`) | None | Read `public-media` | Read/upload `public-media` & own `private-documents` | Read/upload/update `public-media` | Full CRUD |

---

## 3. Supabase Storage Bucket Policies (Updated in Migration 006)

| Bucket | Public Flag | Max File Size | Allowed MIME Types | Access Rules |
| :--- | :---: | :---: | :--- | :--- |
| **`public-media`** | `true` | 10 MB | `image/jpeg`, `image/png`, `image/webp`, `image/avif` | Public SELECT; `admin`/`editor`/`lawyer` INSERT; `admin`/`editor` UPDATE; `admin` DELETE |
| **`private-documents`** | `false` | 20 MB | `application/pdf`, `image/jpeg`, `image/png`, `image/webp`, `.docx` | **Zero `anon` access**; `admin` full access; `lawyer` SELECT & INSERT **only** when `owner_id = (SELECT auth.uid()::text)`; admin-only UPDATE & DELETE |

### Storage API Ownership vs. Database RLS Ownership Checks
- **Storage API ownership (runtime application layer):** Real application files must always be uploaded, moved, and deleted through the Supabase Storage API (`supabase.storage.from(...)`), which manages `storage.objects` metadata and populates the text `owner_id` column automatically. Never mutate `storage.objects` directly from application code.
- **Database RLS ownership checks (PostgreSQL policy layer):** Migration 006 replaces the deprecated `storage.objects.owner` comparison from Migration 004 with `owner_id = (SELECT auth.uid()::text)` on both `SELECT` and `INSERT` policies for `private-documents`, preventing cross-lawyer reads and preventing any lawyer from uploading an object attributed to another user's `owner_id`. Direct `storage.objects` rows in `supabase/tests/rls_security.sql` are strictly isolated, rolled-back dev-test setup fixtures.

---

## 4. Modern Supabase API Key Enforcement (`src/lib/supabase/env.ts`)

- **`PUBLIC_SUPABASE_PUBLISHABLE_KEY`** MUST match `^sb_publishable_[A-Za-z0-9._-]{8,}$`.
- **`SUPABASE_SECRET_KEY`** MUST match `^sb_secret_[A-Za-z0-9._-]{8,}$`.
- Legacy JWT `anon` / `service_role` keys (`eyJ...`), swapped prefixes, and arbitrary strings are strictly rejected at runtime.
- `createServerSupabaseClient()` explicitly throws if invoked in a browser context (`typeof window !== 'undefined'`).

---

## 5. Verification Boundaries (Static vs. Live PostgreSQL)

1. **Automated Static SQL & Unit Security Tests (Executed in Repo):**
   ```bash
   npx tsx --test src/lib/supabase/phase4-security.test.ts
   ```
   Verifies migration structure, RLS enablement, policy definitions (`USING` & `WITH CHECK`), `is_demo = false` filters, `anon` column grants, `security_invoker = true` views, modern key format enforcement, and browser runtime guards.
   > **Important:** Static TypeScript tests verify SQL definitions and client guards in source code; they do **not** replace live PostgreSQL runtime execution.
2. **Live PostgreSQL Multi-Role RLS Test Suite (Requires User's Dev Supabase DB):**
   ```bash
   psql "$DEV_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_security.sql
   ```
   Executes live role-switched transactions (`anon`, inactive `authenticated`, `editor`, `lawyer`, `reviewer`, `admin`) covering non-demo isolation, column-level denials, publishing blocks, storage ownership, admin self-demotion blocks, and immutable audit logs, ending with `ROLLBACK`.


## 6. Production Audit Hardening (Migration 012)

- Public taxonomy reads use only the explicit `anon` column grants on `categories` and `tags`; public snapshot code must never use `SELECT *` on these base tables.
- Six relation-table write policies are separated into `INSERT`, `UPDATE`, and `DELETE` rules. Their predicates remain unchanged; active-staff read policies remain separate, removing duplicate permissive SELECT policies without expanding access.
- All 26 previously-unindexed foreign keys have supporting B-tree indexes.
- Deploy rebuild cooldown state lives in a private singleton table. The `public.claim_publish_rebuild` and `public.complete_publish_rebuild` RPCs are `SECURITY DEFINER`, use an empty `search_path`, and are executable only by `service_role`. The table has no direct role grants and RLS is enabled/forced.
