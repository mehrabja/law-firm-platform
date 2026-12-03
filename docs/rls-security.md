# Row Level Security (RLS) & RBAC Architecture (Phase 4)

This document defines the database-level security architecture enforced in PostgreSQL for the Persian Law Firm Platform.

---

## 1. Core Security Principles

1. **Mandatory RLS Everywhere:** `ENABLE ROW LEVEL SECURITY` is active on all **26 tables** (all 20 core tables + all 6 M:N join tables) as well as `storage.objects`. No public table defaults to open access.
2. **Never Trust `user_metadata`:** Supabase `auth.jwt() -> 'user_metadata'` is editable by authenticated users. All authorization decisions read exclusively from `public.profiles` (`role` and `is_active`).
3. **Non-Recursive `private` Schema Helpers:**
   - Helper functions live inside the non-exposed `private` schema (`REVOKE ALL ON SCHEMA private FROM PUBLIC; GRANT USAGE ON SCHEMA private TO authenticated, service_role;`).
   - Functions (`private.current_user_role()`, `private.is_active_staff()`, `private.has_any_role(...)`, `private.is_admin()`, `private.current_lawyer_id()`) are marked `STABLE SECURITY DEFINER SET search_path = ''`.
   - Every RLS policy wraps helper calls in scalar subqueries — e.g. `(SELECT private.is_admin())` — preventing PostgreSQL `42P17` infinite recursion on `profiles` and allowing the query planner to evaluate once per query (`initPlan`).
4. **Defense-in-Depth Against Privilege Escalation:**
   - `private.handle_new_user()` creates newly invited/created `auth.users` profiles with `role = 'reviewer'` and `is_active = false`. Inactive accounts hold **zero** staff permissions until explicitly activated by an administrator.
   - `private.prevent_profile_privilege_escalation()` (`BEFORE UPDATE` trigger on `public.profiles`) rejects any non-admin/non-service_role attempt to alter `role`, `is_active`, or `id`, and prevents an active admin from accidentally self-demoting or self-deactivating.
5. **Column-Level & View Protection:**
   - `REVOKE ALL` from `anon` on `profiles`, `consultation_requests`, and `activity_logs`.
   - `author_email` and moderation columns on `comments` are revoked from `anon`.
   - Internal Mux fields (`mux_upload_id`, `last_mux_event_id`) on `educational_videos` are revoked from `anon`.
   - All 10 `public_*` views declare `WITH (security_invoker = true)` so base table RLS is always enforced.

---

## 2. Role Access Control Matrix

| Table / Resource | `anon` (Public / Build) | Inactive `authenticated` | `reviewer` | `lawyer` | `editor` | `admin` |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`profiles`** | None (Revoked) | Read/update own non-role fields | Read/update own non-role fields | Read/update own non-role fields | Read/update own non-role fields | Full CRUD (cannot self-demote/self-delete) |
| **`site_settings`** | Read public config | None | Read | Read | Read | Read & Update |
| **`pages`, `practice_areas`, `faqs`, `offices`** | Read `published` only | None | Read all; review `in_review` | Read all | Read, Create, Update | Full CRUD |
| **`lawyers`** | Read `published` only | None | Read all; review `in_review` | Read all; update own linked profile (`draft`/`in_review`) | Read, Create, Update | Full CRUD |
| **`legal_articles`, `blog_posts`, `educational_videos`** | Read `published` only | None | Read all; approve/return `in_review` | Read all; create/edit own `draft`/`in_review` (no self-publish) | Read, Create, Update | Full CRUD |
| **`categories`, `tags`** | Read | None | Read | Read | Read, Create, Update | Full CRUD |
| **M:N Join Tables** | Read only if parent is `published` | None | Read all | Read all; manage tags on own drafts | Read, Create, Delete | Full CRUD |
| **`testimonials`** | Read only if `published` + `is_approved` + `has_consent` | None | Read all; moderate/approve | Read all | Read all; insert unapproved drafts | Full CRUD |
| **`case_studies`** | Read only if `published` + `verified_by_firm` | None | Read all; review `in_review` | Read all | Read all; draft unverified | Full CRUD |
| **`consultation_requests`** | **None (Revoked)** | **None** | **None** | Read & update **assigned** requests only | **None** | Full CRUD |
| **`comments`** | Read `approved` only (no `author_email`) | None | Read all; moderate status | None | Read all | Full CRUD |
| **`activity_logs`** | **None (Revoked)** | **None** | Insert own actor log only | Insert own actor log only | Insert own actor log only | Read all & Insert own (Immutable: no Update/Delete) |
| **`media_metadata`** | Read `public-media` only | None | Read `public-media` | Read/upload `public-media` & own `private-documents` | Read/upload/update `public-media` | Full CRUD |

---

## 3. Supabase Storage Bucket Policies

| Bucket | Public Flag | Max File Size | Allowed MIME Types | Access Rules |
| :--- | :---: | :---: | :--- | :--- |
| **`public-media`** | `true` | 10 MB | `image/jpeg`, `image/png`, `image/webp`, `image/avif` | Public SELECT; `admin`/`editor`/`lawyer` INSERT; `admin`/`editor` UPDATE; `admin` DELETE |
| **`private-documents`** | `false` | 20 MB | `application/pdf`, `image/jpeg`, `image/png`, `image/webp`, `.docx` | **Zero `anon` access**; `admin` full access; `lawyer` SELECT own owned files & INSERT |

---

## 4. Client vs. Server API Key Separation

- **Public/Browser & Astro Build (`src/lib/supabase/client.ts`):** Uses ONLY `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_...`). Validated at runtime to reject any `sb_secret_...` key.
- **Server-Only (`src/lib/supabase/server.ts`):** Uses `SUPABASE_SECRET_KEY` (`sb_secret_...`) exclusively inside trusted server functions (Netlify Functions in Phases 7–9). Explicitly throws if invoked in a browser environment (`typeof window !== 'undefined'`).

---

## 5. Automated & Live Verification

1. **Repository Automated Security & Static SQL Tests (`npm` / `tsx`):**
   ```bash
   npx --yes tsx --test src/lib/supabase/phase4-security.test.ts
   ```
   Verifies all 26 tables, RLS enablement, non-recursive `private` schema functions, `SET search_path = ''`, zero `user_metadata` checks, `security_invoker = true` views, `.env.example` hygiene, and client/server key boundary enforcement.
2. **Live PostgreSQL Multi-Role RLS Test Suite (`supabase/tests/rls_security.sql`):**
   Execute against a **development** Supabase PostgreSQL instance after applying migrations:
   ```bash
   psql "$DEV_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_security.sql
   ```
   Runs inside `BEGIN ... ROLLBACK` simulating `anon`, inactive `authenticated`, `lawyer`, `reviewer`, and `admin` roles.
