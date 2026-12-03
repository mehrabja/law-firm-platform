# Development Roadmap — Persian Law Firm Web Platform

This roadmap tracks the 11-phase implementation plan. Each phase executes sequentially, ends with real verification and an honest report of remaining/unconfigured items, and waits for explicit approval before advancing.

---

## Phase Overview & Status

| Phase | Title | Status | Core Deliverables |
| :--- | :--- | :--- | :--- |
| **Phase 1** | Repository Audit and Architecture | **Completed** | `docs/architecture.md`, `docs/project-audit.md`, `docs/development-roadmap.md`, baseline build & dependency audit |
| **Phase 2** | Controlled Astro Migration & Persian Design System | **Completed** | Astro 7 + React 19 + Tailwind v4 + strict TS migration, Persian RTL tokens & bespoke imagery, 17 reusable Astro components, homepage foundation, `docs/design-system.md`, `docs/phase-02-report.md` |
| **Phase 3** | Complete Public Website | **Next** | All public pages (Home full sections, About, Practice Areas + detail, Lawyers + detail, Articles + search/filter + detail, Blog + detail, Videos placeholder + detail, FAQs, Contact, Consultation, Offices, Testimonials, Case Studies, Legal pages) powered by typed fictional demo data |
| **Phase 4** | Supabase Database and Security Foundation | Pending | 20-table SQL migrations under `supabase/migrations/`, RBAC (`admin`, `editor`, `lawyer`, `reviewer`), non-recursive RLS policies, Storage buckets (`public-media`, `private-documents`), `.env.example`, schema/RLS/setup docs |
| **Phase 5** | Admin Authentication and Dashboard Shell | Pending | React island `/admin` dashboard, Persian RTL login/forgot-password/logout via Supabase Auth, role-based sidebar (14 sections), live overview metrics, `noindex`, session expiry handling |
| **Phase 6** | Complete Custom CMS and Content Editors | Pending | Reusable CRUD kit, Tiptap Persian RTL rich-text JSON editor, full CRUD for Articles, Blog, Practice Areas, Lawyers, FAQs, Testimonials moderation, Pages & Site Settings, Supabase Storage Media Manager |
| **Phase 7** | Connect Astro to Supabase and Automated Publishing | Pending | Typed Supabase public repositories (Publishable key + RLS), static `getStaticPaths` for published rows only, Netlify Function `publish-content.ts` triggering `NETLIFY_BUILD_HOOK` with JWT/role check & duplicate protection, in-admin draft preview |
| **Phase 8** | Mux Video Upload and Streaming | Pending | Admin direct-to-Mux uploader (`mux-create-upload.ts`), raw-body verified idempotent webhook (`mux-webhook.ts`), public lazy-loaded `<mux-player>` video library & detail pages |
| **Phase 9** | Consultation Forms and Visitor Interactions | Pending | Persian RTL consultation form, `netlify/functions/submit-consultation.ts` (Zod validation, phone normalization, rate limiting, Cloudflare Turnstile), Admin consultation triage module, optional moderated comments |
| **Phase 10** | Animations, SEO, Performance and Accessibility | Pending | Restrained GSAP + ScrollTrigger + View Transitions (with `prefers-reduced-motion`), Persian SEO metadata, JSON-LD structured data, `@astrojs/sitemap`, `robots.txt`, Core Web Vitals & WCAG accessibility audit and fixes |
| **Phase 11** | Final Testing, Netlify Deployment and Handover | Pending | `netlify.toml`, staging vs. production env separation, full security & role testing, Persian administrator handbook (`docs/admin-guide-fa.md`), deployment & launch checklist |

---

## Exact Next Implementation Steps (Phase 2 Entry Plan)

Once Phase 2 is approved, execute in this exact order:

1. **Initialize Astro Foundation (Non-Destructive Migration):**
   - Install `astro`, `@astrojs/react`, and `@astrojs/check`.
   - Create `astro.config.mjs` with `integrations: [react()]` and `vite: { plugins: [tailwindcss()] }`.
   - Update `tsconfig.json` to extend `astro/tsconfigs/strict` with `@/*` mapped to `./src/*`.
   - Update `package.json` scripts (`dev` on port 3000, `build`, `preview`, `check`, `lint`) and remove unused React-SPA-only starter packages (`@vitejs/plugin-react`, `express`, `@types/express`, `@google/genai`, `motion`, `autoprefixer`) and starter entry files (`index.html`, `src/main.tsx`, `src/App.tsx`, `vite.config.ts`).
   - Clean `public/assets/aistudio/` so internal notes are not served publicly.
2. **Build Centralized Persian RTL Design Tokens:**
   - Configure `src/styles/tokens.css` and `src/styles/global.css` (`@import "tailwindcss";`) with the editorial legal palette (deep forest green, midnight navy, warm ivory, muted bronze, restrained gold accents, neutral charcoal), Persian editorial + body fonts (e.g., Vazirmatn / Estedad / Lalezar or high-legibility Persian typography with crisp Latin fallback), spacing scale, borders, shadows, radii, and transition timings.
3. **Create Core Layouts:**
   - `src/layouts/BaseLayout.astro` (`<html lang="fa" dir="rtl">`, font preloading, canonical/meta defaults) and `src/layouts/PublicLayout.astro`.
4. **Build All 17 Reusable Astro Components (Zero Unnecessary React):**
   - `SiteHeader`, `DesktopNavigation`, `MobileNavigation` (touch & keyboard accessible), `MegaMenu`, `SiteFooter`
   - `PrimaryButton`, `SecondaryButton`, `SectionHeading`, `Container`, `Breadcrumbs`
   - `ArticleCard`, `BlogCard`, `VideoCard`, `LawyerCard`, `PracticeAreaCard`, `CTASection`, `FAQAccordion`
5. **Create Design System Showcase & Verify:**
   - Render a clean Phase 2 foundation preview route (`src/pages/index.astro`) demonstrating typography, tokens, navigation, mobile menu, cards, accordion, and footer with clearly labeled placeholder content.
   - Document the design system and component APIs in `docs/design-system.md`.
   - Run `npm run check`, `npm run build`, and visual desktop + mobile browser verification in RTL mode.

---

## Governance & Quality Gates (Applies to Every Phase)

- **Architecture Integrity:** Astro remains the primary frontend; React is strictly reserved for `/admin` and isolated interactive widgets.
- **No Fake Integrations:** External services (Supabase, Netlify Build Hooks, Mux, Turnstile) are never claimed as configured or working until real credentials are provided and end-to-end tests succeed.
- **No Unverified Legal Claims:** All demo data remains clearly flagged (`is_demo: true`) and fictional until replaced by verified firm records.
- **Verification Gate:** Every phase ends with `npm run check` / `npm run lint`, `npm run build`, relevant unit/security tests, and an explicit list of completed vs. pending items.
