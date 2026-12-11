# Architecture Specification — Persian Law Firm Web Platform

**Architecture Stack (Fixed):**
- **Primary Frontend Framework:** Astro (`astro` v7.x, static SSG by default)
- **Language:** TypeScript (`strict` mode via `astro/tsconfigs/strict`)
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`) with centralized Persian RTL design tokens
- **Interactive Islands / Admin Panel:** React 19 (`@astrojs/react`), strictly limited to `/admin` and isolated interactive widgets where Astro static HTML + vanilla JS is insufficient
- **Backend / Database / Auth / Storage:** Supabase (PostgreSQL + Row Level Security + Supabase Auth + Supabase Storage)
- **Hosting & Serverless APIs:** Provider-agnostic Static CDN + Web Standard Serverless Functions supporting **both Vercel (`/api/*` + `vercel.json` + Deploy Hooks) and Netlify (`netlify/functions/*` + `netlify.toml` + Build Hooks)**
- **Video Pipeline:** Mux (Direct Uploads + Signed Webhooks + `<mux-player>` streaming)
- **Animations:** GSAP + ScrollTrigger + CSS transitions + Astro View Transitions (respecting `prefers-reduced-motion`)
- **Source Control:** GitHub

---

## 1. Application Structure

The application follows an **Islands + Static-First** architecture. Public pages ship near-zero JavaScript for optimal SEO, Core Web Vitals, and Persian typographic rendering, while the custom CMS administration dashboard runs as an isolated React application mounted inside a dedicated Astro route.

### Architectural Layers

1. **Public Static Site (Astro SSG — `src/pages/**`, `src/layouts/**`, `src/components/**`)**
   - Pre-rendered to static HTML at build time (`output: 'static'`).
   - Full Persian RTL (`<html lang="fa" dir="rtl">`) with mixed Persian/English bidi support.
   - Public content pages (`/`, `/about`, `/practice-areas/[slug]`, `/lawyers/[slug]`, `/articles/[slug]`, `/blog/[slug]`, `/videos/[slug]`, `/faqs`, `/contact`, `/consultation`, etc.) fetch **only published & approved records** from Supabase at build time (or typed local demo fixtures during Phases 2–3).
   - Zero React hydration on standard content pages; light progressive enhancement via native HTML, small inline scripts, GSAP animations, and lazy-loaded `<mux-player>` web component on video pages.

2. **Custom Admin Dashboard (React Island — `src/pages/admin/index.astro` + `src/admin/**`)**
   - Mounted inside a single Astro entry route (`/admin`) with `<meta name="robots" content="noindex, nofollow" />`.
   - Rendered using `<AdminApp client:only="react" />` to skip SSR completely and isolate all admin JavaScript, Tiptap rich-text editor bundles, and Supabase Auth browser sessions from public pages.
   - Internal dashboard navigation uses state/hash or query/subpath routing with a Netlify rewrite fallback (`/admin/* -> /admin/index.html`) so deep links never 404 on static hosting.

3. **Serverless Backend Layer (Provider-Agnostic Web Standard Core + Thin Vercel/Netlify Adapters)**
   - Core handler logic (`src/lib/publish/publishHandler.ts`, `deployHook.ts`) uses pure Web Standard `Request` / `Response` APIs so it executes identically on **Vercel** (`/api/publish-content.ts`) and **Netlify** (`netlify/functions/publish-content.ts`).
   - Handles all operations requiring server-side secrets, privileged verification, rate limiting, or third-party webhooks:
     - `publish-content.ts` (Vercel `/api/publish-content` & Netlify `/.netlify/functions/publish-content`): Verifies Supabase JWT & active `admin` role in `profiles`, updates content status, records `activity_logs`, enforces cooldown duplicate-build protection, and triggers `DEPLOY_BUILD_HOOK_URL` (or `VERCEL_DEPLOY_HOOK_URL` / `NETLIFY_BUILD_HOOK`) server-side with strict HTTPS + host allowlist validation.
     - `mux-create-upload.ts` (Vercel `/api/mux-create-upload` & Netlify `/.netlify/functions/mux-create-upload`): Verifies Supabase JWT, active role (`admin`/`editor`/`lawyer`), and video ownership, calls Mux Direct Uploads API with non-wildcard `cors_origin` and `passthrough: videoId`, and returns a one-time direct upload URL.
     - `mux-webhook.ts` (Vercel `/api/mux-webhook` & Netlify `/.netlify/functions/mux-webhook`): Verifies `Mux-Signature` via HMAC-SHA256 + `timingSafeEqual` against the exact raw request body read through the bounded streaming reader, preserves real Mux event IDs in `last_mux_event_id`, stores ID-less signed-body digests separately in `last_mux_event_digest` (Migration 008), and enforces replay checks plus monotonic status transitions, and updates `educational_videos` with `mux_asset_id`, `mux_playback_id`, duration, and processing status.
     - `submit-consultation.ts` (Phase 9): Validates & normalizes Persian phone numbers and form fields, verifies Cloudflare Turnstile token, consumes an atomic PostgreSQL sliding-window rate limit (`consume_public_rate_limit` in Migration 007), and inserts into `consultation_requests` using server-side credentials.
     - `submit-comment.ts` (optional, disabled by default): Validates and stores visitor comments in `pending` moderation status.

4. **Shared Domain & Data Access Layer (`src/lib/**`, `src/types/**`)**
   - Strict TypeScript interfaces for all CMS entities, roles, publication statuses, and structured Tiptap JSON nodes.
   - Clean repository functions (`getPublishedArticles`, `getArticleBySlug`, `getPublishedPracticeAreas`, etc.) abstracted so Phase 3 demo data swaps cleanly to Phase 7 Supabase queries without rewriting Astro page templates.

---

## 2. Directory Structure (Updated Through Phase 6)

```text
/
├── astro.config.mjs                # Astro 7 config (@astrojs/react, @tailwindcss/vite, static output)
├── netlify.toml                    # (Phase 11) Build command, dist/, netlify/functions, /admin/* rewrite
├── package.json                    # Standardized on npm + package-lock.json (+ @supabase/supabase-js, @tiptap/* v3)
├── tsconfig.json                   # Extends astro/tsconfigs/strict with @/* -> ./src/*
├── .env.example                    # Modern Supabase key placeholders (PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY)
├── docs/                           # Architecture, audit, roadmap, design-system, IA, data model, database/RLS/setup, phase reports
│   ├── architecture.md
│   ├── project-audit.md
│   ├── development-roadmap.md
│   ├── design-system.md
│   ├── public-site-information-architecture.md
│   ├── content-data-model.md
│   ├── database-schema.md
│   ├── rls-security.md
│   ├── supabase-setup.md
│   ├── phase-02-report.md
│   ├── phase-02-1-corrections.md
│   ├── phase-03-report.md
│   ├── phase-04-report.md
│   ├── phase-04-1-security-corrections-report.md
│   ├── phase-05-report.md
│   ├── phase-05-1-report.md
│   └── phase-06-report.md
├── public/                         # Static public assets (favicon.svg, robots.txt prelaunch disallow, fonts/README.md)
├── supabase/                       # Phase 4/4.1/4.1.1/7 forward-only SQL migrations (001-008), dev-only seed.sql, tests/rls_security.sql
├── netlify/                        # (Phases 7-9) Netlify Functions v2
└── src/
    ├── assets/images/              # Local editorial photography optimized via astro:assets <Image />
    ├── styles/
    │   ├── tokens.css              # Centralized :root --brand-* variables + Tailwind v4 @theme inline
    │   └── global.css              # @import "tailwindcss"; RTL logical utilities & reduced-motion
    ├── types/
    │   ├── content.ts              # CMS-ready TypeScript interfaces (Supabase/Tiptap/Mux aligned)
    │   └── supabase.ts             # Strict Supabase Database schema types (26 tables, 12 public views, 9 enums)
    ├── layouts/
    │   ├── BaseLayout.astro        # Root <html lang="fa" dir="rtl">, PRELAUNCH_MODE noindex, canonical, OG
    │   └── PublicLayout.astro      # SiteHeader + main + SiteFooter
    ├── components/
    │   ├── common/                 # Container, SectionHeading, PageHero, PrimaryButton, SecondaryButton, Breadcrumbs, CTASection, FAQAccordion, SiteFooter
    │   ├── navigation/             # SiteHeader (with Phase 2.1 focus trap + inert + resize recovery), DesktopNavigation, MobileNavigation, MegaMenu
    │   ├── cards/                  # ArticleCard, BlogCard, VideoCard, LawyerCard, PracticeAreaCard
    │   ├── content/                # RichTextBody, TiptapJsonRenderer (safe whitelisted JSON), ArticleTableOfContents, AuthorProfileBox, ArchiveFilterBar
    │   ├── media/                  # MediaFrame, EditorialPlate, VideoPlayerPlaceholder
    │   ├── conversion/             # ConsultationFormPreview, OfficeCard
    │   └── sections/               # HeroSection, FirmIntroSection, PracticeAreasSection, TrustPrinciplesSection, LawyersPreviewSection, CredentialsPlaceholderBand, ProcessTimeline, ArticlesPreviewSection, BlogAndVideosSection, PracticeFeatureSpotlight, FaqPreviewSection
    ├── data/                       # Centralized typed CMS-ready demo datasets (site, homepage, taxonomies, practiceAreas, lawyers, articles, blogPosts, videos, faqs, offices, testimonials)
    ├── lib/                        # config.ts, content.ts, contentUtils.ts, formatters.ts, focusTrap.ts, richText.ts, supabase/{env,client,server}.ts + tests
    ├── admin/                      # Isolated React 19 admin CMS (AdminApp, authClientManager, cmsUtils, dashboardData, components/cms/*, admin.test.ts, cms.test.ts)
    └── pages/                      # 42 static public pages + isolated /admin/index.astro (noindex, client:only="react")
```

---

## 3. Data Flow

### A. Public Content Delivery (Build-Time SSG)
```text
Supabase PostgreSQL (RLS: status = 'published' & approved)
        │  [PUBLIC_SUPABASE_PUBLISHABLE_KEY]
        ▼
Astro Build (`npm run build`) via `src/lib/repositories/*`
        │  Static route generation (`getStaticPaths`)
        ▼
Static HTML / CSS / Optimized Assets (`dist/`)
        │
        ▼
Netlify Global Edge CDN  ──▶  Public Visitor Browser (RTL HTML, minimal JS)
```
- **No runtime database calls** are required to render public articles, practice areas, lawyer profiles, FAQs, or static listings.
- **No secret keys** are used for public data fetching; build-time reads use the Publishable key constrained by RLS so drafts, archived rows, private notes, and consultation requests can never leak into `dist/`.

### B. Admin CMS Operations (Runtime Authenticated)
```text
Authenticated User (/admin React Island)
        │
        ├── Standard CRUD & Media Uploads ──▶ Supabase Auth + PostgREST + Storage
        │       (Enforced by JWT + PostgreSQL RLS policies per role)
        │
        └── Privileged Actions (Publish / Mux Direct Upload)
                │  [Authorization: Bearer <supabase_access_token>]
                ▼
        Netlify Functions (`netlify/functions/*`)
                │  1. Verify JWT via Supabase Auth
                │  2. Check role in `profiles` table
                │  3. Execute server-side operation (Netlify Build Hook / Mux API)
                ▼
        Supabase DB Updated + Audit Logged (`activity_logs`)
```

### C. Public Consultation Submission (Runtime Serverless)
```text
Visitor Consultation Form (/consultation)
        │  [Form payload + Cloudflare Turnstile token]
        ▼
Netlify Function (`submit-consultation.ts`)
        │  1. Zod schema validation & Persian phone normalization
        │  2. IP/fingerprint rate limiting
        │  3. Cloudflare Turnstile server-side verification
        │  4. Insert into `consultation_requests` (server-side Supabase client)
        ▼
Generic Persian Confirmation Message (no submitted secrets or row dumps returned)
```

---

## 4. Hosting Architecture (GitHub + Netlify)

- **Repository:** GitHub (`main` branch for production, feature/staging branches for previews).
- **Build & Publish Configuration (`netlify.toml`):**
  - Build command: `npm run build`
  - Publish directory: `dist`
  - Functions directory: `netlify/functions`
  - Node.js runtime: Node 22 LTS (project engine baseline `>=22.24.0`; CI also verifies Node 24 and 26)
- **No Astro Netlify SSR Adapter:** The site remains pure static Astro (`output: 'static'`). Netlify Functions operate independently in `netlify/functions/`, avoiding unnecessary SSR cold starts on public legal pages.
- **Environment Separation:**
  - **Production:** Real firm data only, `is_demo` content excluded from public queries, search engine indexing enabled, production Supabase/Mux/Turnstile credentials.
  - **Staging / Deploy Previews:** Separate Supabase development/staging project, `X-Robots-Tag: noindex, nofollow` HTTP response header + `<meta name="robots" content="noindex, nofollow">` so fictional demo content is never indexed by search engines.

---

## 5. CMS Architecture

The CMS is custom-built (no Directus, WordPress, or headless SaaS CMS) and tailored for non-technical Persian-speaking lawyers and editors:

- **20 Relational Tables in PostgreSQL:** `profiles`, `site_settings`, `pages`, `practice_areas`, `lawyers`, `legal_articles`, `blog_posts`, `educational_videos`, `categories`, `tags`, `article_tags`, `blog_tags`, `faqs`, `testimonials`, `case_studies`, `offices`, `consultation_requests`, `comments`, `activity_logs`, `media_metadata` (plus join tables such as `lawyer_practice_areas` and `video_related_articles` where many-to-many relations are needed).
- **Content Lifecycle State Machine:** `draft` → `in_review` → `published` → `archived`.
- **Rich Text Persistence:** Tiptap React editor configured for Persian RTL saves structured ProseMirror JSON into `JSONB` columns. Public Astro pages render structured JSON through a strict whitelisted node renderer (`RichTextRenderer.astro`)—never injecting unsanitized raw HTML.
- **Media Management:** Supabase Storage with two isolated buckets:
  - `public-media`: Public read for published images/thumbnails; authenticated role-restricted write/delete; validated MIME types and file size limits; metadata tracked in `media_metadata`.
  - `private-documents`: Zero public read access; accessible only to authorized roles via short-lived signed URLs.

---

## 6. Authentication & RBAC

- **Identity Provider:** Supabase Auth (email + password, session persistence, password reset flow).
- **Public Registration Disabled:** Self-signup is turned off in Supabase Auth. Only administrators can create or invite staff accounts.
- **Role Storage & Enforcement:**
  - Each `auth.users` account has a corresponding row in `public.profiles` with a constrained role enum: `admin`, `editor`, `lawyer`, `reviewer`.
  - **Never trust `user_metadata`:** Authorization policies read from `public.profiles` via non-recursive `SECURITY DEFINER` helper functions inside the non-exposed `private` schema (`private.current_user_role()`, `private.has_any_role(...)`, `private.is_admin()`, `private.current_lawyer_id()` with `SET search_path = ''`) wrapped in scalar subqueries to prevent RLS infinite recursion and maximize query performance.
  - Users cannot modify their own `role` or `is_active` columns (enforced by RLS + `private.prevent_profile_privilege_escalation()` trigger).
- **Role Matrix (Hardened in Phase 4.1 Migration 005):**
  - **`admin`:** Full access to all content, users, site settings, consultation requests, activity logs (read + append-only), publishing, archiving, approval/verification flags, and media deletion. Sole role allowed to publish or archive content.
  - **`editor`:** Create and edit content strictly within `draft` and `in_review` statuses across articles, blog posts, videos, practice areas, FAQs, pages, offices, unapproved testimonials, unverified case studies, and public media; cannot publish, archive, or edit already published/archived records.
  - **`lawyer`:** Edit own linked lawyer profile (`draft`/`in_review`), create and edit own `draft`/`in_review` legal articles, blog posts, and videos (cannot publish, archive, or edit other lawyers' content), manage own `private-documents`, and review assigned consultation requests.
  - **`reviewer`:** Read-only access to review-eligible content (`in_review` and `published`) and comments; zero direct table-level `UPDATE`/`DELETE` shortcuts. Future reviewer approval actions must use a narrowly scoped server-side endpoint or validated RPC.

---

## 7. Security Boundaries

| Boundary | Public Browser / Astro Build | Netlify Functions (Server-Only) | Supabase Database |
| :--- | :--- | :--- | :--- |
| **API Keys** | `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_...`), `PUBLIC_TURNSTILE_SITE_KEY` | `SUPABASE_SECRET_KEY` (`sb_secret_...`), `MUX_TOKEN_ID`, `MUX_TOKEN_SECRET`, `MUX_WEBHOOK_SECRET`, `NETLIFY_BUILD_HOOK`, `TURNSTILE_SECRET_KEY` | Enforced via PostgreSQL roles (`anon`, `authenticated`, `service_role`) |
| **Access Enforcement** | RLS restricts anonymous/public reads exclusively to `status = 'published'` and approved rows (and excludes `is_demo` in production) | Explicit Supabase JWT verification + role check before any privileged action | Mandatory RLS enabled on all 20 tables; deny-by-default |
| **Private Data Protection** | Zero access to drafts, `consultation_requests`, internal notes, `activity_logs`, `private-documents`, or staff emails | Validates inputs with Zod, enforces rate limits, never leaks raw DB errors | Private columns/tables blocked from `anon` role; public views expose only safe columns |
| **Admin Surface** | `/admin` marked `noindex, nofollow`; client checks session expiry and role | All admin endpoints verify Bearer JWT on every request | Every direct client mutation from `/admin` re-checked by RLS |

---

## 8. Content Publishing Workflow

1. **Drafting & Preview:** Authors/editors save drafts directly to Supabase (`status = 'draft'`). Draft autosaves **never** trigger Netlify builds. Authenticated staff preview drafts securely inside `/admin` using the same structured rich-text renderer styling.
2. **Review & Approval:** Content moves to `in_review`, where a `reviewer` or `admin` inspects legal accuracy and approves it.
3. **Protected Publish Action:** An active `admin` saves content as **منتشرشده (Published)** or **بایگانی (Archived)**, or clicks **انتشار و بازسازی سایت** in the Dashboard overview.
4. **Server Verification & Build Trigger (Vercel & Netlify Compatible):**
   - `/admin` (`src/admin/publishClient.ts`) sends a `POST` request with `Authorization: Bearer <supabase_access_token>` to `/api/publish-content` (Vercel) with automatic fallback to `/.netlify/functions/publish-content` (Netlify), or an explicit `PUBLIC_PUBLISH_ENDPOINT`.
   - The shared handler validates the JWT via Supabase Auth `getUser()`, enforces active `admin` role from `public.profiles`, logs the event to `activity_logs`, enforces cooldown duplicate-build protection via `site_settings.last_publish_triggered_at`, and triggers the validated HTTPS Deploy/Build Hook (`DEPLOY_BUILD_HOOK_URL` -> `VERCEL_DEPLOY_HOOK_URL` -> `NETLIFY_BUILD_HOOK`) server-side without ever exposing the hook URL to the browser.
5. **Static Rebuild & Deploy:** Vercel or Netlify runs `npm run build`, Astro fetches the latest published, non-demo rows from Supabase via `src/lib/repositories/publicContent.ts`, regenerates static HTML pages, excludes archived/draft items, and deploys atomically to CDN.

---

## 9. Video Workflow (Mux Direct Upload & Streaming)

```text
1. Staff member selects video file & metadata in /admin?section=videos
        │
2. Browser calls POST /api/mux-create-upload (Vercel) or /.netlify/functions/mux-create-upload (Netlify)
        │  • Verifies Supabase JWT & active role (admin/editor/lawyer + ownership scope)
        │  • Creates or updates draft row in `educational_videos` (processing_status: uploading)
        │  • Calls Mux REST API `/video/v1/uploads` with non-wildcard `cors_origin` & `passthrough: videoId`
        │  • Returns one-time Direct Upload URL to browser (Mux credentials stay strictly on server)
        ▼
3. Browser uploads video directly to Mux via XHR PUT (never proxied through serverless functions)
        │  • Displays real-time upload progress bar, cancel, and retry controls
        ▼
4. Mux transcodes asset & sends webhooks to /api/mux-webhook or /.netlify/functions/mux-webhook
        │  • Reads the exact webhook body through a streaming UTF-8 byte limit before signature verification
        │  • Cryptographically verifies `Mux-Signature` (HMAC-SHA256 + timingSafeEqual + 300s window)
        │  • Enforces event idempotency (`last_mux_event_id`) & monotonic status transitions
        │  • Handles `video.upload.asset_created`, `video.asset.ready`,
        │    `video.asset.errored`, `video.upload.errored`, `video.upload.cancelled`
        │  • Stores `mux_asset_id`, `mux_playback_id`, `duration_seconds`, `duration_display`, `processing_status`
        ▼
5. Once `processing_status = 'ready'`, authorized admin publishes the video (triggers site rebuild)
        │
        ▼
6. Public Astro `/videos/[slug]` page renders zero-React `MuxVideoPlayer.astro`
   (poster initially; lazily mounts `<mux-player>` web component only when user clicks Play)
```
