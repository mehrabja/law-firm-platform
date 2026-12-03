# Phase 5.1 Report — Authentication & Data-Scope Hardening

## 1. Objective & Scope

Phase 5.1 performs a narrowly scoped security and correctness hardening pass over the Phase 5 `/admin` implementation without altering the static Astro architecture, any of the 42 public pages, database schema/RLS migrations, or starting Phase 6 features.

---

## 2. Corrections Implemented

### A. Single Supabase Client Lifecycle & Server-Verified Session (`src/admin/authClientManager.ts`, `src/admin/AdminApp.tsx`)
- **Resolved client-switching listener leak:** Replaced ad-hoc `clientRef` replacement with `AdminAuthClientManager`, guaranteeing a single active Supabase client and a single `onAuthStateChange` subscription at all times.
- **Clean storage mode switching ("مرا به خاطر بسپار"):** When switching between `localStorage` and `sessionStorage`, the manager signs out stale tokens on the outgoing client, unsubscribes the previous `onAuthStateChange` listener, increments a monotonic lifecycle `generation`, creates the new client, and attaches a single listener to it. Any late callback from a prior client generation is ignored.
- **Server-side session validation (`getUser()`):** Added `verifyServerAuthenticatedUser(client)` which checks `getSession()` and immediately confirms token authenticity and user identity against the Supabase Auth server via `getUser()` (also checking `user.id === session.user.id`). Expired, revoked, mismatched, or network-unverifiable sessions trigger clean `signOut()` and block dashboard entry.

### B. Schema-Accurate Role & Ownership Data Scoping (`src/admin/dashboardData.ts`, `src/admin/types.ts`)
- **Linked lawyer identity resolution:** `fetchAdminProfile` now resolves `public.lawyers.id` via `lawyers.profile_id = profiles.id` for active `lawyer` accounts (`profile.lawyerId`) without inventing new columns or relations.
- **`lawyer` ownership filters (reinforcing RLS, never replacing it):**
  - `legal_articles`: `.or("created_by.eq.<profileId>,author_lawyer_id.eq.<lawyerId>")` (or `created_by.eq.<profileId>` if unlinked).
  - `blog_posts`: `.or("created_by.eq.<profileId>,author_lawyer_id.eq.<lawyerId>")`.
  - `educational_videos`: `.or("created_by.eq.<profileId>,presenter_lawyer_id.eq.<lawyerId>")`.
  - `lawyers` preview: `.eq('profile_id', profile.id)`.
  - `consultation_requests`: strictly `.eq('assigned_lawyer_id', profile.lawyerId)`; if `profile.lawyerId === null`, skips querying and returns an explicit `restricted` state instead of running an unfiltered query or displaying `0`.
  - `media_metadata`: `.or("and(bucket_id.eq.public-media,visibility.eq.public),and(bucket_id.eq.private-documents,uploaded_by.eq.<profileId>)")`.
  - `pages`: excluded from `lawyer` pending-review aggregates.
- **`reviewer` scoping:**
  - `draftArticles` is explicitly marked `restricted` (never queried or shown as `0`) to align with Migration 005 RLS (`status IN ('in_review', 'published')`).
  - Content overview/preview queries explicitly filter `.in('status', ['in_review', 'published'])`.
- **`editor` scoping:**
  - `consultation_requests`, `activity_logs`, `users`, and `settings` are never queried.
  - `media_metadata` explicitly filters `bucket_id = 'public-media'` and `visibility = 'public'`.
- **Pre-query authorization check:** `fetchSectionPreview` verifies `canRoleAccessSection(profile.role, sectionId)` before executing any Supabase query.

### C. Metric & Error Accuracy (`src/admin/types.ts`, `src/admin/dashboardData.ts`, `src/admin/components/DashboardOverview.tsx`, `src/admin/components/SectionShellView.tsx`)
- Replaced raw numeric counters with the discriminated union `MetricState` (`ok` | `restricted` | `error` | `unknown`).
- `resolveCountMetric` returns `{ status: 'ok', value: 0 }` **only** when `error === null` and `typeof count === 'number'`. Permission errors (`42501`/403) yield `restricted`, transport/server errors yield `error`, expired tokens (`401`/JWT expired) throw `AdminSessionExpiredError`, and missing count headers yield `unknown`.
- `combineCountMetrics` preserves errors/unknown states when aggregating `pendingReviews` instead of hiding failures behind a partial sum or `0`.
- Activity feed errors (`activitiesError`) are explicitly surfaced in the UI with a retry action rather than falling back to the empty state.
- **Phase 5.1.1 Correction (`newConsultationRequests` propagation & display):** Included `newConsultationRequests` inside `allMetrics` in `src/admin/dashboardData.ts` so any `error` or `unknown` state on the new-consultations sub-query sets `hasPartialErrors = true`, and updated `DashboardOverview.tsx` so `error`, `unknown`, and `restricted` states of `newConsultationRequests` are explicitly displayed in the consultation card helper copy instead of falling back to generic text.

---

## 3. Verification Results (Actual Runs)

- **Unit & Security Tests (`npx --yes tsx --test`):** All 42 tests across Phases 2–5.1.1 pass without live Supabase credentials (including 15 tests in `src/admin/admin.test.ts`, with a dedicated test verifying that a failure solely on the `newConsultationRequests` query sets `hasPartialErrors === true` while all other queries succeed).
- **Typecheck & Lint (`npm run lint` / `astro check`):** 103 files checked — 0 errors, 0 warnings, 0 hints.
- **Production Build (`npm run build`):** Succeeded — 43 static HTML pages generated (42 public static pages unchanged + `/admin`), zero server client or secret key exposure in `dist/`.
- **Browser Verification (`playwright-cli` on `http://localhost:3000/admin`):** Verified clean RTL rendering, `<meta name="robots" content="noindex, nofollow">`, interactive validation, and 0 console errors.

---

## 4. Remaining Limitations (Honest Status)

1. **Live Supabase Auth & PostgreSQL RLS Verification:** No live Supabase project credentials (`PUBLIC_SUPABASE_URL` / `PUBLIC_SUPABASE_PUBLISHABLE_KEY`) are present in this sandbox `.env`, so live sign-in and end-to-end PostgreSQL RLS queries against a real Supabase project must be tested once the user configures `.env` per `docs/supabase-setup.md`.
2. **Local Git Repository Absent in Sandbox:** Running `git status` in this AI Studio workspace returns `fatal: not a git repository (or any of the parent directories): .git`. Therefore, a Git commit (`fix(phase-5.1): surface consultation metric errors`) could not be created locally from inside this runtime environment; changes should be committed/pushed to `mehrabja/law-firm-platform` (`main`) from the connected Git/GitHub workflow.
