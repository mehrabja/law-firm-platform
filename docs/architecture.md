# Architecture Specification — Persian Law Firm Web Platform

**Architecture Stack (Fixed):**
- **Primary Frontend Framework:** Astro (`astro` v7.x, static SSG by default)
- **Language:** TypeScript (`strict` mode via `astro/tsconfigs/strict`)
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`) with centralized Persian RTL design tokens
- **Interactive Islands / Admin Panel:** React 19 (`@astrojs/react`), strictly limited to `/admin` and isolated interactive widgets where Astro static HTML + vanilla JS is insufficient
- **Backend / Database / Auth / Storage:** Supabase (PostgreSQL + Row Level Security + Supabase Auth + Supabase Storage)
- **Hosting & Serverless APIs:** Netlify (Static CDN + Netlify Functions v2 + Build Hooks)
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

3. **Serverless Backend Layer (Netlify Functions v2 — `netlify/functions/*.ts`)**
   - Uses Web Standard `Request` / `Response` handlers (`@netlify/functions`).
   - Handles all operations requiring server-side secrets, privileged verification, rate limiting, or third-party webhooks:
     - `publish-content.ts`: Verifies Supabase JWT & RBAC role, updates content status, triggers `NETLIFY_BUILD_HOOK` with debounce/deduplication.
     - `mux-create-upload.ts`: Verifies Supabase JWT & RBAC role, creates a Mux Direct Upload URL via `@mux/mux-node`.
     - `mux-webhook.ts`: Verifies `Mux-Signature` against raw request body (`mux.webhooks.unwrap()`), enforces idempotency, updates `educational_videos` with Mux `asset_id` and `playback_id`.
     - `submit-consultation.ts`: Validates & normalizes Persian phone numbers and form fields, verifies Cloudflare Turnstile token, enforces rate limiting, inserts into `consultation_requests` using server-side credentials.
     - `submit-comment.ts` (optional, disabled by default): Validates and stores visitor comments in `pending` moderation status.

4. **Shared Domain & Data Access Layer (`src/lib/**`, `src/types/**`)**
   - Strict TypeScript interfaces for all CMS entities, roles, publication statuses, and structured Tiptap JSON nodes.
   - Clean repository functions (`getPublishedArticles`, `getArticleBySlug`, `getPublishedPracticeAreas`, etc.) abstracted so Phase 3 demo data swaps cleanly to Phase 7 Supabase queries without rewriting Astro page templates.

---

## 2. Proposed Directory Structure

```text
/
├── astro.config.mjs                # Astro config (@astrojs/react, @astrojs/sitemap, @tailwindcss/vite)
├── netlify.toml                    # Build command, dist/, netlify/functions, headers, /admin/* rewrite
├── package.json
├── tsconfig.json                   # Extends astro/tsconfigs/strict
├── .env.example                    # Public & server-only env var placeholders (zero secrets)
├── docs/                           # Architecture, audit, schema, RLS, deployment, Persian admin guide
│   ├── architecture.md
│   ├── project-audit.md
│   └── development-roadmap.md
├── public/                         # Static public assets (fonts, favicons, robots.txt, og defaults)
├── supabase/
│   ├── migrations/                 # Ordered SQL migrations (20 tables, indexes, triggers, RLS, storage)
│   └── seed/                       # Development/staging-only fictional demo seed scripts
├── netlify/
│   └── functions/                  # Netlify Functions v2 (server-only secrets)
│       ├── publish-content.ts
│       ├── mux-create-upload.ts
│       ├── mux-webhook.ts
│       └── submit-consultation.ts
└── src/
    ├── styles/
    │   ├── tokens.css              # Centralized design tokens (@theme + CSS custom properties)
    │   └── global.css              # @import "tailwindcss"; RTL base typography & utilities
    ├── layouts/
    │   ├── BaseLayout.astro        # Root HTML lang="fa" dir="rtl", SEO meta, View Transitions
    │   ├── PublicLayout.astro      # SiteHeader + main + SiteFooter
    │   └── AdminLayout.astro       # Isolated noindex shell for /admin
    ├── components/
    │   ├── layout/                 # Container, SiteHeader, DesktopNavigation, MobileNavigation, MegaMenu, SiteFooter
    │   ├── ui/                     # PrimaryButton, SecondaryButton, SectionHeading, Breadcrumbs, FAQAccordion
    │   ├── cards/                  # ArticleCard, BlogCard, VideoCard, LawyerCard, PracticeAreaCard
    │   ├── sections/               # Hero, PracticeAreasGrid, ProcessTimeline, CTASection, etc.
    │   ├── content/                # Safe RichTextRenderer.astro (Tiptap JSON -> safe HTML, no raw innerHTML)
    │   └── video/                  # Lazy MuxPlayerEmbed.astro (web component)
    ├── admin/                      # React-only custom CMS dashboard
    │   ├── AdminApp.tsx            # Auth gate, router/view shell, toast provider
    │   ├── auth/                   # Persian RTL LoginScreen, ForgotPassword, SessionGuard
    │   ├── layout/                 # AdminSidebar, AdminHeader, MobileDrawer, Breadcrumbs
    │   ├── components/             # DataTable, StatusBadge, DeleteConfirmModal, MediaPicker, RichTextEditor (Tiptap)
    │   ├── modules/                # DashboardOverview, Articles, Blog, Videos (Mux upload), PracticeAreas, Lawyers, Consultations, Users, Settings
    │   └── hooks/                  # useAuth, usePermissions, useSupabaseQuery
    ├── lib/
    │   ├── supabase/
    │   │   ├── browser.ts          # Browser client (PUBLIC_SUPABASE_URL + PUBLIC_SUPABASE_PUBLISHABLE_KEY)
    │   │   ├── public.ts           # Build-time public read client (publishable key + RLS)
    │   │   └── server.ts           # Server-only helper for Netlify Functions (SUPABASE_SECRET_KEY)
    │   ├── repositories/           # Typed data access (articles, blog, videos, practiceAreas, lawyers, faqs, settings)
    │   ├── demo/                   # Clearly marked fictional demo data (Phases 2–3 & staging only)
    │   ├── animations/             # GSAP + ScrollTrigger setup with reduced-motion guards
    │   └── seo/                    # JSON-LD builders (Organization, LegalService, Article, Person, BreadcrumbList)
    ├── types/                      # Shared domain, database, RBAC, and rich-text JSON types
    └── pages/
        ├── index.astro
        ├── about.astro
        ├── contact.astro
        ├── consultation.astro
        ├── faqs.astro
        ├── offices.astro
        ├── testimonials.astro
        ├── case-studies.astro
        ├── privacy-policy.astro
        ├── legal-disclaimer.astro
        ├── terms.astro
        ├── practice-areas/
        │   ├── index.astro
        │   └── [slug].astro
        ├── lawyers/
        │   ├── index.astro
        │   └── [slug].astro
        ├── articles/
        │   ├── index.astro
        │   └── [slug].astro
        ├── blog/
        │   ├── index.astro
        │   └── [slug].astro
        ├── videos/
        │   ├── index.astro
        │   └── [slug].astro
        └── admin/
            └── index.astro         # Mounts <AdminApp client:only="react" />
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
  - Node.js runtime: Node 22 LTS (matching Astro 7 engine requirement `>=22.23.4`)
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
  - **Never trust `user_metadata`:** Authorization policies read from `public.profiles` via a `SECURITY DEFINER` helper function (e.g., `public.get_my_role()`) to prevent RLS infinite recursion and prevent privilege escalation.
  - Users cannot modify their own `role` column (enforced by RLS + trigger/column restriction).
- **Role Matrix:**
  - **`admin`:** Full access to all content, users, site settings, consultation requests, activity logs, publishing, and media deletion.
  - **`editor`:** Create/edit/manage articles, blog posts, videos, categories, tags, FAQs, practice areas, and media; submit for review or publish per policy.
  - **`lawyer`:** Edit assigned lawyer profile, draft legal articles/educational content, review assigned consultation requests.
  - **`reviewer`:** Review `in_review` content, moderate testimonials and comments, approve or request revisions.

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
3. **Protected Publish Action:** An authorized user clicks **انتشار (Publish)** in `/admin`.
4. **Server Verification & Build Trigger:**
   - `/admin` sends a `POST` request with the user's Supabase JWT to `/.netlify/functions/publish-content`.
   - The function validates the JWT, verifies the caller's role in `profiles`, updates `status = 'published'` and `published_at`, logs the action to `activity_logs`, and triggers `NETLIFY_BUILD_HOOK` (never exposed to the client).
   - **Duplicate Build Protection:** A cooldown/debounce record in `site_settings` or `publish_jobs` prevents burst clicks from queuing redundant Netlify builds (or batches rapid publishes within a short window).
5. **Static Rebuild & Deploy:** Netlify fetches the latest published rows from Supabase during `npm run build`, regenerates static routes, removes archived/unpublished pages, and deploys atomically to CDN.

---

## 9. Video Workflow (Mux Direct Upload & Streaming)

```text
1. Admin selects video file & metadata in /admin
        │
2. Browser calls POST /.netlify/functions/mux-create-upload (with Supabase JWT)
        │  • Verifies JWT & role (admin/editor/lawyer)
        │  • Creates draft row in `educational_videos` (status: uploading)
        │  • Calls Mux API `mux.video.uploads.create(...)` with `passthrough: videoId`
        │  • Returns one-time Direct Upload URL to browser (Mux keys stay on server)
        ▼
3. Browser uploads video directly to Mux (never proxied through Netlify Functions)
        │  • Displays real-time upload progress & handles retry/cancel
        ▼
4. Mux transcodes asset & sends webhooks to POST /.netlify/functions/mux-webhook
        │  • Reads raw unparsed request body (`await req.text()`)
        │  • Verifies `Mux-Signature` via `mux.webhooks.unwrap(rawBody, req.headers)`
        │  • Checks event idempotency (ignoring duplicate webhook deliveries)
        │  • Handles `video.upload.asset_created`, `video.asset.ready`,
        │    `video.asset.errored`, `video.upload.errored`
        │  • Stores `mux_asset_id`, `mux_playback_id`, duration, and processing status
        ▼
5. Once `processing_status = 'ready'`, authorized admin publishes the video
        │
        ▼
6. Public Astro `/videos/[slug]` page renders lazy-loaded `<mux-player>` web component
   using `playback-id` + cover poster (player script loaded only on interaction/viewport)
```
