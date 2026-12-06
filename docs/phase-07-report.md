# Phase 7 Report — Connect Astro to Supabase & Provider-Agnostic Automated Publishing

**Status:** Completed and Verified  
**Architecture:** Astro 7 Static SSG (`output: 'static'`) + Supabase RLS `public_*` Views + Provider-Agnostic Publishing Endpoints (**Vercel & Netlify**)

---

## 1. Deliverables Implemented

1. **Typed, Per-Build Cached Public Supabase Repository:**
   - `src/lib/repositories/publicContent.ts` & `src/lib/repositories/publicContentUtils.ts`
   - Fetches exclusively from Migration 005 RLS-hardened `public_*` views (`public_site_settings`, `public_practice_areas`, `public_lawyers`, `public_legal_articles`, `public_blog_posts`, `public_educational_videos`, `public_faqs`, `public_offices`) plus public taxonomies and `public-media` metadata using **only** `PUBLIC_SUPABASE_PUBLISHABLE_KEY` (zero `SUPABASE_SECRET_KEY` in public/build reads).
   - Defensively filters out `is_demo = true` rows in production builds (`filterPublicProductionRows`) and supports `STRICT_SUPABASE_BUILD=true` fail-fast enforcement when credentials are missing.
   - Falls back cleanly to local typed demo fixtures during local preview when Supabase environment variables are absent.

2. **Public Astro Static Pages & Safe Structured JSON Rendering:**
   - Implemented `src/components/content/TiptapJsonRenderer.astro` (strict whitelisted AST node renderer with Persian H2–H4 anchor IDs matching `extractArticleToc` and zero `set:html`).
   - Extended `MediaFrame.astro` for safe validated remote Supabase Storage images and `RichTextBody.astro` to render Supabase Tiptap JSON seamlessly.
   - Connected all 5 dynamic static route generators (`articles/[slug]`, `blog/[slug]`, `videos/[slug]`, `practice-areas/[slug]`, `lawyers/[slug]`), all listing/static pages (`articles`, `blog`, `videos`, `practice-areas`, `lawyers`, `faqs`, `offices`, `about`, `contact`, `consultation`), and shared layout/navigation/section components (`BaseLayout`, `SiteHeader`, `SiteFooter`, cards, homepage sections) to the async public repository while keeping **zero React hydration** on public pages.

3. **Provider-Agnostic Protected Publishing System (Vercel + Netlify + Custom CI):**
   - `src/lib/publish/deployHook.ts`: Resolves `DEPLOY_BUILD_HOOK_URL` → `VERCEL_DEPLOY_HOOK_URL` → `NETLIFY_BUILD_HOOK`, auto-detects provider (`vercel`, `netlify`, `custom`), enforces HTTPS-only + strict host allowlist (`api.vercel.com`, `api.netlify.com`, or explicit `DEPLOY_HOOK_ALLOWED_HOSTS`), and rejects localhost, loopback, link-local/metadata, and private IP addresses.
   - `src/lib/publish/publishHandler.ts`: Pure Web Standard `Request`/`Response` handler enforcing `POST`, non-wildcard origin check, Bearer JWT verification via Supabase Auth `getUser()`, active `admin` check in `public.profiles`, `activity_logs` audit logging, and duplicate-build cooldown protection via `site_settings.last_publish_triggered_at`. Never echoes hook URLs or secrets.
   - Dual thin hosting entrypoints sharing the exact same handler:
     - **Vercel:** `api/publish-content.ts` (`/api/publish-content`) + `vercel.json`
     - **Netlify:** `netlify/functions/publish-content.ts` (`/.netlify/functions/publish-content`) + `netlify.toml`
   - `src/admin/publishClient.ts`: Auto-detects `/api/publish-content` with automatic fallback to `/.netlify/functions/publish-content` (or `PUBLIC_PUBLISH_ENDPOINT` override).

4. **Admin Publishing & Manual Site Rebuild Controls:**
   - Added an admin-only **«انتشار و بازسازی سایت»** trigger to `DashboardOverview.tsx`.
   - Wired `notifyAdminPublishTrigger` into `ArticlesManager`, `BlogManager`, `PracticeAreasManager`, `LawyersManager`, `PagesAndBlocksManager`, and `SiteSettingsManager` so **only** active admins publishing/archiving content (or saving site settings) invoke the rebuild endpoint — draft and `in_review` saves never trigger builds.

5. **Documentation & Environment Configuration:**
   - Updated `.env.example`, `docs/architecture.md`, `docs/development-roadmap.md`, and created `docs/deployment-publishing.md` with step-by-step instructions for both Vercel and Netlify.

---

## 2. Automated Verification

- **Unit & Security Tests:** Executed via `npx tsx --test` covering all 7 test suites (formatters, focus trap, content utilities, Phase 4/4.1/4.1.1 RLS security, Phase 5/5.1 admin auth/scoping, Phase 6 CMS, and Phase 7 public repository + Vercel/Netlify publishing security).
- **Type & Lint Check:** `astro check` — 0 errors, 0 warnings, 0 hints.
- **Static Production Build:** `npm run build` — 43 static HTML pages generated (`42` public + `/admin`), zero server secrets or hook URLs in `dist/`.

---

## 3. Live Deployment Prerequisites (Honest Scope)

- Real end-to-end Supabase fetching and automated Vercel/Netlify rebuild triggering require setting `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `DEPLOY_BUILD_HOOK_URL` (or `VERCEL_DEPLOY_HOOK_URL` / `NETLIFY_BUILD_HOOK`), and `STRICT_SUPABASE_BUILD=true` in the chosen hosting dashboard.
- Historical SQL migrations `001`–`006` and RLS policies were not modified.
