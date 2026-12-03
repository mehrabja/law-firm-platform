# Phase 4.1 — Supabase Security Hardening & RLS Corrections Report

**Date:** 2026-12-03
**Scope:** Forward-only security hardening of the Phase 4 Supabase database, RLS policies, column-level `anon` grants, modern API key validation, security test suites, and documentation. No Phase 5+ work was started.

---

## 1. Exact Files Changed

### Created
- `supabase/migrations/20261203000005_phase4_security_hardening.sql` (forward-only corrective migration; historical migrations `001`–`004` preserved untouched)
- `docs/phase-04-1-security-corrections-report.md`

### Updated
- `src/lib/supabase/env.ts`
- `src/types/supabase.ts`
- `src/lib/supabase/phase4-security.test.ts`
- `supabase/tests/rls_security.sql`
- `docs/database-schema.md`
- `docs/rls-security.md`
- `docs/supabase-setup.md`
- `docs/phase-04-report.md`
- `docs/architecture.md`
- `docs/development-roadmap.md`

---

## 2. Exact Security Weaknesses Corrected

1. **Publishing & Archiving Privilege Escalation (`editor` & `reviewer`):**
   - *Previous weakness:* Migration `003` allowed `editor` to INSERT/UPDATE `published` or `archived` rows on multiple tables (`practice_areas`, `lawyers`, `legal_articles`, `blog_posts`, `educational_videos`, `faqs`, `offices`) and edit already published/archived records; it also gave `reviewer` broad direct `UPDATE` policies on `in_review` content, `testimonials`, and `comments`.
   - *Fix in Migration `005`:* Dropped and recreated all `INSERT` and `UPDATE` policies across all 10 publication-controlled tables (`pages`, `practice_areas`, `lawyers`, `legal_articles`, `blog_posts`, `educational_videos`, `faqs`, `testimonials`, `case_studies`, `offices`) plus `comments` and the 8 M:N join tables. Both `USING` and `WITH CHECK` now restrict `editor` and `lawyer` strictly to `status IN ('draft', 'in_review')` (plus ownership checks for `lawyer` and `verified_credentials = false` / `is_approved = false` / `verified_by_firm = false` guards). All direct `reviewer` `UPDATE` shortcuts were removed; `reviewer` is strictly read-only on `in_review` and `published` content (future reviewer approvals must use a narrowly scoped server-side endpoint or validated RPC). Only active `admin` may publish, archive, delete, or edit published/archived rows.

2. **Demo Content Public Exposure (`is_demo = true`):**
   - *Previous weakness:* Public `anon` RLS policies and public content views filtered only `status = 'published'`, allowing published demo fixtures (`is_demo = true`) or join rows linked to demo records to become publicly readable.
   - *Fix in Migration `005`:* Enforced `status = 'published' AND is_demo = false` on all 10 publishable tables, `is_demo = false` on `categories`, `tags`, and `media_metadata`, dual-parent non-demo validation across all 8 M:N join tables, published non-demo target validation on `comments`, and matching publication/demo filters across all **11** public content views (`WITH (security_invoker = true)`), including newly added `public_pages` and `public_faqs`. The separate `public_site_settings` view is a singleton configuration view (`WITH (security_invoker = true)`) without publication or demo fields.

3. **Over-Broad Direct `anon` Table/Column Privileges:**
   - *Previous weakness:* Direct `anon` table access could read internal editorial columns (`created_by`, `reviewed_by`, `reviewed_at`, `author_profile_id`, `profile_id`, `approved_by`, `approved_at`, `uploaded_by`, `updated_by`, `last_publish_triggered_at`, `mux_asset_id`) on public tables.
   - *Fix in Migration `005`:* Executed `REVOKE ALL ON public.<table> FROM anon;` across all 26 tables, kept zero privileges on `profiles`, `consultation_requests`, and `activity_logs`, and granted `SELECT` exclusively on exact public columns plus predicate columns (`id`, `status`, `is_demo`, etc.) required by `security_invoker = true` views and join-table RLS checks.

4. **Permissive Supabase API Key Format Validation:**
   - *Previous weakness:* `src/lib/supabase/env.ts` blocked swapped prefixes (`sb_secret_` in public or `sb_publishable_` in server) but accepted arbitrary strings and legacy JWT keys (`eyJ...`).
   - *Fix in `src/lib/supabase/env.ts`:* Strictly requires `^sb_publishable_[A-Za-z0-9._-]{8,}$` for `PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `^sb_secret_[A-Za-z0-9._-]{8,}$` for `SUPABASE_SECRET_KEY`, explicitly rejecting legacy `anon`/`service_role` JWT tokens and arbitrary strings.

5. **Incomplete Multi-Role SQL Test Coverage:**
   - *Previous weakness:* `supabase/tests/rls_security.sql` provisioned an `editor` user without running an `editor` session, and did not test demo-vs-non-demo isolation, column-level denials across editorial tables, admin self-demotion blocks, or `storage.objects` bucket ownership.
   - *Fix in `supabase/tests/rls_security.sql`:* Added full transactional (`BEGIN ... ROLLBACK`) test coverage for `anon`, inactive `authenticated`, `editor`, `lawyer`, `reviewer`, `admin`, demo vs. non-demo fixtures, dual-parent join filtering, direct column denials, and `public-media` / `private-documents` storage policies.

---

## 3. Final Permission Matrix

| Resource | `anon` | Inactive `authenticated` | `reviewer` | `lawyer` | `editor` | `admin` |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`profiles`** | None (Revoked) | Own non-role fields | Own non-role fields | Own non-role fields | Own non-role fields | Full CRUD (no self-demote/self-deactivate) |
| **`site_settings`** | Public cols only | None | Read | Read | Read | Read & Update |
| **`pages`, `practice_areas`, `faqs`, `offices`** | `published` & `is_demo = false` (public cols) | None | Read `in_review`/`published` | Read all | INSERT/UPDATE `draft`/`in_review` only | Full CRUD |
| **`lawyers`** | `published` & `is_demo = false` (no `profile_id`) | None | Read `in_review`/`published` | Own row `draft`/`in_review` only (`verified_credentials = false`) | INSERT/UPDATE `draft`/`in_review` only (`verified_credentials = false`) | Full CRUD |
| **`legal_articles`, `blog_posts`, `educational_videos`** | `published` & `is_demo = false` (public cols only) | None | Read `in_review`/`published` | Own rows `draft`/`in_review` only | INSERT/UPDATE `draft`/`in_review` only | Full CRUD |
| **`testimonials`** | `published` + `is_approved` + `has_consent` + `is_demo = false` | None | Read `in_review`/`published` | Read all | Unapproved `draft`/`in_review` only | Full CRUD |
| **`case_studies`** | `published` + `verified_by_firm` + `is_demo = false` | None | Read `in_review`/`published` | Read all | Unverified `draft`/`in_review` only | Full CRUD |
| **`categories`, `tags`** | `is_demo = false` (public cols) | None | Read | Read | Read/Insert/Update | Full CRUD |
| **8 M:N Join Tables** | Both parents published & `is_demo = false` | None | Read all | Read all; tags on own drafts | Manage on `draft`/`in_review` parents | Full CRUD |
| **`consultation_requests`** | **None (Revoked)** | None | None | Assigned requests only | None | Full CRUD |
| **`comments`** | `approved` on published non-demo target (no `author_email`) | None | Read all (Read-only) | None | Read all (Read-only) | Full CRUD |
| **`activity_logs`** | **None (Revoked)** | None | Append own only | Append own only | Append own only | Read all & Append own (Immutable) |
| **`media_metadata`** | `public-media` + `public` + `is_demo = false` (no `uploaded_by`) | None | Read `public-media` | `public-media` + own `private-documents` | `public-media` CRUD (no delete) | Full CRUD |
| **`storage.objects` (`private-documents`)** | **None** | None | None | Own `owner_id = (SELECT auth.uid()::text)` SELECT & INSERT (updated in Phase 4.1.1 Migration `006`; see `docs/phase-04-1-1-storage-owner-correction-report.md`) | None | Full CRUD |

---

## 4. Automated Verification Results

*(Updated after final verification run — all checks passed after the final file edit.)*

- `npm run lint` (`astro check`): **Passed — 88 files, 0 errors, 0 warnings, 0 hints**
- `npm run build` (`astro build`): **Passed — all 42 static public pages built cleanly**
- `npx tsx --test src/lib/supabase/phase4-security.test.ts`: **Passed — all 10 Phase 4.1 security & SQL verification tests passed**
- Full existing unit test suite (`formatters.test.ts`, `focusTrap.test.ts`, `content.test.ts`, `phase4-security.test.ts`): **Passed — 26/26 tests passed**

---

## 5. Public Static Build Compatibility

Confirmed: `astro build` continues to generate all **42** static public Persian RTL pages without regression, preserving all Phase 2/3 routes, design tokens, and local demo datasets untouched.

---

## 6. Live Deployment & Local Git Honesty Statement

- **No live Supabase migration was deployed.** Neither a development nor production Supabase project was connected to or modified from this sandbox, and `supabase/tests/rls_security.sql` has **not** yet been executed against a live PostgreSQL instance (static TypeScript assertions verify SQL policy definitions and env guards only).
- **Local Git environment status:** The AI Studio container does not contain a `.git` repository (`fatal: not a git repository`), so `git commit` could not be executed locally inside this sandbox. Sync/commit these changes to `main` on `https://github.com/mehrabja/law-firm-platform` using:
  `fix(phase-4): harden Supabase RLS and publishing security`

---

## 7. Remaining Limitations Requiring User's Supabase Development Project

1. Provisioning a Supabase development project (and a separate clean production project) with public signup disabled and `private` excluded from PostgREST Exposed Schemas.
2. Pushing Migrations `001`–`005` in order via `supabase db push` or `psql`.
3. Executing `psql "$DEV_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_security.sql` to verify PostgreSQL runtime enforcement of all role boundaries, column grants, `security_invoker = true` views, and storage policies.
4. Bootstrapping the first active `admin` profile and populating local `.env` with modern `sb_publishable_...` / `sb_secret_...` keys before starting Phase 5.
