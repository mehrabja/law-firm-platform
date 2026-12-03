# Phase 5 Report — Admin Authentication and Dashboard Shell

## 1. Summary

Phase 5 implements the isolated Persian RTL administration authentication flow and role-aware dashboard shell at `/admin` using React 19 mounted inside a static Astro entry route (`client:only="react"`). All 42 public Astro pages remain untouched static HTML with zero React hydration.

---

## 2. Implemented Deliverables

### A. Astro Entry Route & SEO Isolation
- `src/pages/admin/index.astro`: Static entry point using `BaseLayout` with `noIndex={true}` (always emits `<meta name="robots" content="noindex, nofollow" />`) and mounts `<AdminApp client:only="react" />`.

### B. Supabase Browser Auth & Session Handling
- Updated `src/lib/supabase/client.ts` to support an optional `storage` adapter (`window.localStorage` when "مرا به خاطر بسپار" is enabled, or `window.sessionStorage` when disabled) using strictly `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- `src/admin/authUtils.ts`: Persian client-side validation for login, forgot-password, and password-recovery flows, safe Persian error message mapping (no raw internal error leakage), and expired-session/JWT detection.
- `src/admin/components/AuthScreen.tsx`:
  - Persian RTL login form with email, password, accessible show/hide toggle, remember-session toggle, loading state, Persian error messages, and return link to the public site.
  - Forgot-password form (`supabase.auth.resetPasswordForEmail`) and `PASSWORD_RECOVERY` password update screen (`supabase.auth.updateUser`).
  - Zero public registration / self-signup flow.
  - Clean configuration notice when `PUBLIC_SUPABASE_URL` / `PUBLIC_SUPABASE_PUBLISHABLE_KEY` are not yet set in `.env`.

### C. Role-Aware Dashboard Shell & 14 Sidebar Sections
- `src/admin/config.ts`: Defines all 14 canonical Persian sidebar sections (`داشبورد`, `مقالات حقوقی`, `وبلاگ`, `ویدئوهای آموزشی`, `حوزه‌های تخصصی`, `وکلا`, `دسته‌بندی‌ها`, `برچسب‌ها`, `نظرات`, `درخواست‌های مشاوره`, `صفحات سایت`, `رسانه‌ها`, `کاربران`, `تنظیمات`) and maps role visibility strictly to Phase 4.1 Migration 005 (`admin`, `editor`, `lawyer`, `reviewer`).
- `src/admin/components/AdminSidebar.tsx`: Permanent desktop RTL sidebar (`272px`) + responsive mobile slide-over drawer with focus trap (`src/lib/focusTrap.ts`), Escape/backdrop close, and desktop resize scroll recovery.
- `src/admin/components/AdminHeader.tsx`: Contextual Persian breadcrumbs, live notification dropdown (driven by real pending reviews and new consultations), manual refresh button, and user profile menu with Persian role badge and logout.
- `src/admin/components/AccessDeniedState.tsx`: Blocks inactive/unprovisioned profiles (`is_active === false`) and unauthorized deep-linked `?section=` URLs cleanly.

### D. Real Supabase Dashboard Overview & Section Shells (Zero Hardcoded Stats)
- `src/admin/dashboardData.ts`: Queries Supabase strictly through the authenticated user's RLS-bound session:
  - Authoritative profile & role lookup from `public.profiles`.
  - Live `count: 'exact'` metrics for published articles, draft articles, blog posts, published videos, pending `in_review` items across content tables, and role-gated consultation requests (`admin` / `lawyer` only).
  - Live recent activity feed (`activity_logs` for `admin`; recent accessible content updates for non-admin roles).
  - Live RLS-scoped record counts and latest 5-row previews for sections 2–14 in `src/admin/components/SectionShellView.tsx`, clearly scoping full CRUD/Tiptap editors to Phase 6.

### E. Automated Tests
- `src/admin/admin.test.ts`: Verifies all 14 Persian sections in order, Migration 005 role access boundaries across all 4 roles, `?section=` query routing & breadcrumbs, Persian auth validation & error mapping, expired-session detection, `noIndex={true}` + `client:only="react"`, and zero references to `src/lib/supabase/server`, `SUPABASE_SECRET_KEY`, `service_role`, or `signUp(` anywhere under `src/admin/`.

---

## 3. Verification Status & Honest External Limitations

### Verified Locally
- `npm run lint` (`astro check`): 0 errors across all Astro, TypeScript, and React `.tsx` files.
- `npm run build`: Static build succeeds (43 HTML pages: 42 public static pages + `/admin`), with zero secret keys in `dist/`.
- `npx --yes tsx --test`: All automated unit & security tests across Phases 2–5 pass.
- Browser verification (`playwright-cli` on `http://localhost:3000/admin`): Desktop (`1440x900`) and mobile (`390x844`) visual, RTL layout, `<meta name="robots" content="noindex, nofollow">`, validation, password visibility toggle, remember-session toggle, forgot-password flow, and zero console error checks verified.

### Not Yet Executable in This Sandbox (Requires Live User Credentials)
- **Live Supabase Auth Login & RLS Dashboard Queries:** Because no live Supabase project credentials (`PUBLIC_SUPABASE_URL` / `PUBLIC_SUPABASE_PUBLISHABLE_KEY`) are configured in the sandbox `.env`, end-to-end live sign-in against a real Supabase Auth instance must be executed once the user configures `.env` per `docs/supabase-setup.md` and creates staff users in Supabase Auth + `public.profiles`.
- **Git / GitHub Status:** The repository is tracked on GitHub (`https://github.com/mehrabja/law-firm-platform`, branch `main`), while this AI Studio runtime workspace does not contain a local `.git` directory or configured Git remote.

---

## 4. Scope Boundaries Preserved

- Phase 6 (Tiptap Persian RTL rich-text editor, full CRUD forms, Supabase Storage uploader), Phase 7 (Astro public Supabase integration & Netlify Build Hook), Phase 8 (Mux), Phase 9 (Consultation serverless endpoint), Phase 10 (GSAP), and Phase 11 (Netlify deployment) were intentionally **not** started.
