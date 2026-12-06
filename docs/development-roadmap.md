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
| **Phase 6** | Complete Custom CMS and Content Editors | **Completed** | Reusable Persian RTL CRUD kit (`CmsPrimitives`, `ToastRegion`, `cmsUtils`), Tiptap v3 Persian RTL structured JSON editor (`PersianRichTextEditor`, `richText.ts`, `RichTextPreview`, `TiptapJsonRenderer.astro`), full Supabase-backed CRUD for Articles, Blog, Categories & Tags, Practice Areas, Lawyers (admin-only credential verification), Pages + FAQs (with reordering) + Testimonials moderation, Site Settings, and Supabase Storage Media Manager (`public-media` + `private-documents`), unit & security tests (`cms.test.ts`) & `docs/phase-06-report.md` |
| **Phase 7** | Connect Astro to Supabase and Automated Publishing | **Completed** | Cached typed Supabase public repository (`src/lib/repositories/publicContent.ts` using Publishable key + RLS `public_*` views), async `getStaticPaths` & Tiptap JSON AST rendering (`TiptapJsonRenderer.astro`) across all public pages, provider-agnostic publishing handler (`src/lib/publish/publishHandler.ts` + `deployHook.ts`) with dual thin entrypoints for **Vercel** (`/api/publish-content.ts` + `vercel.json`) and **Netlify** (`netlify/functions/publish-content.ts` + `netlify.toml`), auto-detecting admin client (`publishClient.ts`), manual & auto admin-only rebuild triggers with cooldown protection, unit/security tests (`phase7.test.ts`), and `docs/deployment-publishing.md` + `docs/phase-07-report.md` |
| **Phase 8** | Mux Video Upload and Streaming | **Completed** | Provider-agnostic Mux direct-upload & webhook core (`src/lib/mux/{muxSecurity,createUploadHandler,webhookHandler}.ts`) with dual adapters for **Vercel** (`/api/mux-create-upload.ts`, `/api/mux-webhook.ts`) and **Netlify** (`netlify/functions/mux-create-upload.ts`, `netlify/functions/mux-webhook.ts`), raw-body HMAC-SHA256 `Mux-Signature` verification + replay/idempotency/monotonic guards, Admin `/admin?section=videos` CRUD + direct browser-to-Mux uploader (`VideosManager.tsx`, `muxClient.ts`), zero-React lazy-loaded `<mux-player>` (`MuxVideoPlayer.astro`), unit/security tests (`phase8.test.ts`), and `docs/mux-video-setup.md` + `docs/phase-08-report.md` |
| **Phase 9** | Consultation Forms and Visitor Interactions | **Completed** | Provider-agnostic consultation & optional comments core (`src/lib/consultation/{consultationValidation,turnstile,submitConsultationHandler,submitCommentHandler,consultationClient}.ts`) with dual adapters for **Vercel** (`/api/submit-consultation.ts`, `/api/submit-comment.ts`) and **Netlify** (`netlify/functions/submit-consultation.ts`, `netlify/functions/submit-comment.ts`), Persian/international phone normalization, honeypot + Cloudflare Turnstile + salted `ip_hash` rate limiting, live `/consultation` static Astro form, Admin `/admin?section=consultations` triage (`ConsultationsManager.tsx`) & `/admin?section=comments` moderation (`CommentsManager.tsx`), unit/security tests (`phase9.test.ts`), and `docs/consultation-turnstile-setup.md` + `docs/phase-09-report.md` |
| **Phase 10** | Animations, SEO, Performance and Accessibility | **Completed** | Restrained GSAP + ScrollTrigger + Astro View Transitions (`editorialMotion.ts`, strict `prefers-reduced-motion` & LCP guards, full `astro:page-load`/`astro:before-swap` teardown), Persian SEO & OpenGraph/Twitter metadata + default OG card (`/og-default.svg`), XSS-safe JSON-LD engine (`WebSite`, `LegalService`, `Service`, `Attorney`, `Article`, `BlogPosting`, `VideoObject`, `FAQPage`, `BreadcrumbList`), `@astrojs/sitemap` excluding `/admin` & `/404`, environment-aware `robots.txt.ts`, immutable asset caching & security headers in `vercel.json`/`netlify.toml`, `MediaFrame` remote image optimization, unit tests (`phase10.test.ts`), and `docs/phase-10-report.md` |
| **Phase 11** | Final Testing, Deployment and Handover | **Next** | Staging vs. production env separation, full security & role testing, Persian administrator handbook (`docs/admin-guide-fa.md`), deployment & launch checklist |

---

## Next Phase Entry Plan (Phase 11 — Awaits Approval)

Once Phase 11 is explicitly authorized:
1. Conduct final cross-phase security, RBAC, build, and environment verification (staging vs. production checklist, `PUBLIC_PRELAUNCH_MODE=false` launch gate).
2. Produce the Persian Administrator & Editor Handbook (`docs/admin-guide-fa.md`) covering daily CMS workflows, Mux video uploads, consultation triage, and publishing.
3. Produce the final Deployment & Launch Handover Checklist (`docs/launch-checklist.md`) for both Vercel and Netlify.

---

## Governance & Quality Gates (Applies to Every Phase)

- **Architecture Integrity:** Astro remains the primary frontend; React is strictly reserved for `/admin` and isolated interactive widgets.
- **No Fake Integrations:** External services (Supabase, Netlify Build Hooks, Mux, Turnstile) are never claimed as configured or working until real credentials are provided and end-to-end tests succeed.
- **No Unverified Legal Claims:** All demo data remains clearly flagged (`is_demo: true`) and fictional until replaced by verified firm records.
- **Verification Gate:** Every phase ends with `npm run check` / `npm run lint`, `npm run build`, relevant unit/security tests, and an explicit list of completed vs. pending items.
