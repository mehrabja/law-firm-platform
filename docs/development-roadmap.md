# Development Roadmap — Persian Law Firm Web Platform

This roadmap tracks the 11-phase implementation plan. Each phase executes sequentially, ends with real verification and an honest report of remaining/unconfigured items, and waits for explicit approval before advancing.

---

## Phase Overview & Status

| Phase | Title | Status | Core Deliverables |
| :--- | :--- | :--- | :--- |
| **Phase 1** | Repository Audit and Architecture | **Completed** | `docs/architecture.md`, `docs/project-audit.md`, `docs/development-roadmap.md`, baseline build & dependency audit |
| **Phase 2** | Controlled Astro Migration & Persian Design System | **Completed** | Astro 7 + React 19 + Tailwind v4 + strict TS migration, Persian RTL tokens & bespoke imagery, 17 reusable Astro components, Phase 2.1 focus trap & `@theme inline` audit fixes |
| **Phase 3** | Complete Public Website | **Completed** | 42 static public pages (16-section editorial Home, About, Practice Areas + 6 detail pages, Lawyers + 4 demo profiles, Articles + search/filter + 6 detail pages, Blog + 6 detail pages, Videos Mux-ready library + 5 detail pages, FAQs, Contact, Consultation form preview, Offices, Legal drafts, 404), CMS-ready data model, `PRELAUNCH_MODE` + `robots.txt`, docs |
| **Phase 4, 4.1 & 4.1.1** | Supabase Database and Security Foundation (+ Hardening) | **Completed** | 6 ordered forward-only SQL migrations (`001`–`006`), 20 core + 6 join tables, non-recursive `private` schema RBAC, admin-only publishing/archiving, read-only reviewer scope, `status = 'published' AND is_demo = false` public isolation, least-privilege `anon` column grants, 12 `security_invoker` views, Storage buckets (`owner_id` ownership fix), dev-only `seed.sql`, expanded `tests/rls_security.sql`, strict modern `sb_publishable_`/`sb_secret_` key validation, docs & audit reports |
| **Phase 5 & 5.1** | Admin Authentication, Dashboard Shell & Auth/Scope Hardening | **Completed** | Isolated React 19 `/admin` island (`noindex`, `client:only="react"`), single-client `AdminAuthClientManager` lifecycle + server-validated `getUser()` sessions, Persian RTL login/forgot-password/recovery/logout, Migration 005 role-gated 14-section sidebar + focus-trapped mobile drawer, schema-accurate lawyer/reviewer/editor ownership scoping, strict `MetricState` (never showing `0` on errors/denials), 41 unit/security tests & `docs/phase-05-1-report.md` |
| **Phase 6** | Complete Custom CMS and Content Editors | **Next** | Reusable CRUD kit, Tiptap Persian RTL rich-text JSON editor, full CRUD for Articles, Blog, Practice Areas, Lawyers, FAQs, Testimonials moderation, Pages & Site Settings, Supabase Storage Media Manager |
| **Phase 7** | Connect Astro to Supabase and Automated Publishing | Pending | Typed Supabase public repositories (Publishable key + RLS), static `getStaticPaths` for published rows only, Netlify Function `publish-content.ts` triggering `NETLIFY_BUILD_HOOK` with JWT/role check & duplicate protection, in-admin draft preview |
| **Phase 8** | Mux Video Upload and Streaming | Pending | Admin direct-to-Mux uploader (`mux-create-upload.ts`), raw-body verified idempotent webhook (`mux-webhook.ts`), public lazy-loaded `<mux-player>` video library & detail pages |
| **Phase 9** | Consultation Forms and Visitor Interactions | Pending | Persian RTL consultation form, `netlify/functions/submit-consultation.ts` (Zod validation, phone normalization, rate limiting, Cloudflare Turnstile), Admin consultation triage module, optional moderated comments |
| **Phase 10** | Animations, SEO, Performance and Accessibility | Pending | Restrained GSAP + ScrollTrigger + View Transitions (with `prefers-reduced-motion`), Persian SEO metadata, JSON-LD structured data, `@astrojs/sitemap`, `robots.txt`, Core Web Vitals & WCAG accessibility audit and fixes |
| **Phase 11** | Final Testing, Netlify Deployment and Handover | Pending | `netlify.toml`, staging vs. production env separation, full security & role testing, Persian administrator handbook (`docs/admin-guide-fa.md`), deployment & launch checklist |

---

## Next Phase Entry Plan (Phase 6 — Awaits Approval)

Once Phase 6 is explicitly authorized:
1. Build reusable Persian RTL CMS CRUD primitives (data tables, search/filter/status bar, confirmation dialogs, toast notifications, autosave/dirty-state guard).
2. Integrate Tiptap rich-text editor configured for Persian RTL storing structured ProseMirror JSON into `JSONB` columns.
3. Implement full CRUD modules (Articles, Blog, Practice Areas, Lawyers, Categories/Tags, FAQs, Testimonials moderation, Pages, Site Settings) and Supabase Storage media manager respecting Migration 005 RLS rules.

---

## Governance & Quality Gates (Applies to Every Phase)

- **Architecture Integrity:** Astro remains the primary frontend; React is strictly reserved for `/admin` and isolated interactive widgets.
- **No Fake Integrations:** External services (Supabase, Netlify Build Hooks, Mux, Turnstile) are never claimed as configured or working until real credentials are provided and end-to-end tests succeed.
- **No Unverified Legal Claims:** All demo data remains clearly flagged (`is_demo: true`) and fictional until replaced by verified firm records.
- **Verification Gate:** Every phase ends with `npm run check` / `npm run lint`, `npm run build`, relevant unit/security tests, and an explicit list of completed vs. pending items.
