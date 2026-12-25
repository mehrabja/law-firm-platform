# Deployment, Staging vs. Production & Launch Handover Checklist

This checklist governs moving the **Persian Law Firm Web Platform** from staging preview to live production on either **Vercel** or **Netlify** (both are supported natively by the exact same codebase).

---

## 1. Environment Separation Matrix (Staging vs. Production)

| Variable | Scope | Staging Value | Production Value |
| :--- | :--- | :--- | :--- |
| `PUBLIC_SUPABASE_URL` | Public / Build | Staging Supabase project URL | Production Supabase project URL |
| `PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public / Build | Staging `sb_publishable_...` | Production `sb_publishable_...` |
| `SUPABASE_SECRET_KEY` | **Server-Only** | Staging `sb_secret_...` | Production `sb_secret_...` |
| `PUBLIC_SITE_URL` | Public / Build | `https://staging.your-domain.ir` | `https://your-domain.ir` (HTTPS required) |
| `PUBLIC_PRELAUNCH_MODE` | Public / Build | `true` (**must remain true**) | `false` (**flip only at final go-live**) |
| `STRICT_SUPABASE_BUILD` | Build / CI | `true` | `true` (**required**) |
| `DEPLOY_BUILD_HOOK_URL` | **Server-Only** | Staging Vercel/Netlify Deploy Hook | Production Vercel/Netlify Deploy Hook |
| `PUBLISH_COOLDOWN_SECONDS` | Server-Only | `45` | `45` (or `60`) |
| `PUBLIC_TURNSTILE_SITE_KEY` | Optional public | Leave empty by default | Leave empty unless a third-party CAPTCHA is explicitly approved |
| `TURNSTILE_SECRET_KEY` | Optional server-only | Leave empty by default | Leave empty unless a third-party CAPTCHA is explicitly approved |
| `REQUIRE_TURNSTILE` | Server-Only | `false` (default) | `false` (default; built-in anti-abuse controls remain active) |
| `CONSULTATION_RATE_LIMIT_SALT` | **Server-Only** | Random 32-char staging secret | Random 32+ char production secret |
| `TRUSTED_PROXY_PLATFORM` | **Server-Only** | Set only after verifying the staging ingress | Exact production ingress: `cloudflare`, `netlify`, or `vercel` |
| `APP_DEPLOY_ENV` | **Function-Only** | Netlify Preview/Staging: `preview` or `staging` | Netlify Production: `production`; Vercel uses `VERCEL_ENV` |
| `CONSULTATION_RATE_LIMIT_MAX` | Server-Only | `5` (default) | `5` (default; tune after traffic review) |
| `CONSULTATION_RATE_LIMIT_WINDOW_MINUTES` | Server-Only | `15` (default) | `15` (default) |
| `MUX_TOKEN_ID` | **Server-Only** | Staging Mux token ID | Production Mux token ID |
| `MUX_TOKEN_SECRET` | **Server-Only** | Staging Mux token secret | Production Mux token secret |
| `MUX_WEBHOOK_SECRET` | **Server-Only** | Staging Mux webhook signing secret | Production Mux webhook signing secret |

> **Preflight CLI Check:** Before any deployment, run:
> - Staging: `npm run verify:release -- --target=staging --strict`
> - Production: `npm run verify:release -- --target=production --strict`

---

## 2. Database & Security Setup (Supabase)

- [ ] Provision separate **Staging** and **Production** Supabase projects.
- [ ] Apply all 12 forward-only migrations in exact order (`20260401000001` through `20261213000010`) to the isolated test/staging database first; do not run new migrations against Production during Preview setup.
- [ ] Verify Migration 008 adds `last_mux_event_digest`, keeps it out of `public_educational_videos`, and does not grant `anon` SELECT access.
- [ ] Verify Migration 009 sets `private.prevent_profile_privilege_escalation()` to `SECURITY INVOKER` (`prosecdef = false`).
- [ ] Verify Migration 010 removes table-wide `SELECT` from `authenticated` on `educational_videos`, denies access to `last_mux_event_digest`, and preserves safe column reads plus `service_role` access.
- [ ] Verify Migration 011 allows Persian/Arabic CMS slugs while preserving rejection of malformed slugs.
- [ ] Verify Migration 012 adds all missing FK indexes, preserves the exact effective join-table RLS predicates, and exposes the atomic rebuild cooldown only to `service_role`.
- [ ] Verify Storage buckets `public-media` (public read, authenticated role write) and `private-documents` (private, `owner_id`-scoped RLS) exist.
- [ ] Execute `supabase/tests/rls_security.sql` on Staging and verify every assertion passes (rolls back cleanly).
- [ ] Create the initial `admin` user in Supabase Auth and assign role `admin` (`is_active = true`) in `user_roles` / `profiles`.
- [ ] Confirm **zero** `is_demo = true` rows remain in Production before public launch.
- [ ] Confirm modern keys (`sb_publishable_...` and `sb_secret_...`) are used everywhere and legacy `service_role` keys are never exposed.
- [ ] Verify Production anti-abuse settings: `TRUSTED_PROXY_PLATFORM=vercel`, a dedicated random `CONSULTATION_RATE_LIMIT_SALT`, and `REQUIRE_TURNSTILE=false` unless a third-party CAPTCHA has been deliberately approved.

---

## 3. Hosting Setup (Choose Vercel OR Netlify)

### Option A — Vercel
- [ ] Connect Git repository to Vercel (`vercel.json` is already configured with `npm run build` and `dist`).
- [ ] For the first safe Preview-only stage, set the Ignored Build Step behavior to **Only build preview**. This cancels Production builds from `main` while allowing branch/PR Preview builds. Keep this setting until a separate go-live approval.
- [ ] Add only Preview-scoped variables needed for the chosen test mode. For a UI-only Preview without a confirmed staging database, use `PUBLIC_PRELAUNCH_MODE=true` and `ALLOW_DEMO_FALLBACK=true`. For a database-connected Preview, point all Supabase variables to the isolated staging/test project and set `ALLOW_DEMO_FALLBACK=false`. Never add Production secrets or a Production Supabase URL/key to Preview.
- [ ] Create a **Deploy Hook** in **Project Settings → Git → Deploy Hooks** and store it in `DEPLOY_BUILD_HOOK_URL`.
- [ ] Verify serverless endpoints are reachable:
  - `/api/publish-content`
  - `/api/mux-create-upload`
  - `/api/mux-webhook`
  - `/api/submit-consultation`
  - `/api/submit-comment`
- [ ] Attach custom HTTPS domain and verify automatic SSL + apex/www canonical redirect only during the approved Production launch stage; do not configure domain or DNS for Preview.

### Option B — Netlify
- [ ] Connect Git repository to Netlify (`netlify.toml` is already configured with `npm run build`, `dist`, and `netlify/functions`).
- [ ] Add all environment variables from Section 1 in **Site configuration → Environment variables**.
- [ ] Create a **Build Hook** in **Site configuration → Build & deploy → Build hooks** and store it in `DEPLOY_BUILD_HOOK_URL`.
- [ ] Verify serverless endpoints are reachable:
  - `/.netlify/functions/publish-content`
  - `/.netlify/functions/mux-create-upload`
  - `/.netlify/functions/mux-webhook`
  - `/.netlify/functions/submit-consultation`
  - `/.netlify/functions/submit-comment`
- [ ] Attach custom HTTPS domain and verify automatic Let's Encrypt SSL.

---

## 4. External Services Registration

- [ ] **Third-party CAPTCHA (optional):** Keep Turnstile disabled by default for the Iranian audience. Enable it only after confirming that its challenge assets and verification endpoint are reachable on the networks used by clients; when disabled, leave both Turnstile keys empty and keep `REQUIRE_TURNSTILE=false`.
- [ ] **Mux Video (if using educational videos):**
  - Generate Access Token with `Mux Video: Write` permission → `MUX_TOKEN_ID` / `MUX_TOKEN_SECRET`.
  - Register Webhook pointing to `https://<your-domain>/api/mux-webhook` (Vercel) or `https://<your-domain>/.netlify/functions/mux-webhook` (Netlify), copy signing secret → `MUX_WEBHOOK_SECRET`.

---

## 5. Content & Legal Sign-Off (Before Flipping `PUBLIC_PRELAUNCH_MODE=false`)

- [ ] Replace all demo firm details (brand name, phone numbers, email addresses, physical office addresses, working hours) in `/admin` → **تنظیمات سایت** and **دفاتر**.
- [ ] Replace all demo lawyer profiles with verified attorneys and verified credentials.
- [ ] Publish real initial Practice Areas, FAQs, Legal Articles, and Blog Posts.
- [ ] Obtain legal counsel review and approval for:
  - `/legal-disclaimer` (سلب مسئولیت حقوقی)
  - `/privacy-policy` (حریم خصوصی)
  - `/terms` (شرایط استفاده)
- [ ] Trigger a production rebuild and verify all live pages load real Supabase content (zero demo notices remaining).

---

## 6. Final Go-Live & Post-Launch Verification

- [ ] Run local CI verification:
  - `npm test` (all unit & security suites pass)
  - `npm run lint` (`astro check` — 0 errors)
  - `npm run build` (static build succeeds)
- [ ] Flip `PUBLIC_PRELAUNCH_MODE=false` on Production and trigger one clean rebuild.
- [ ] Verify `https://<your-domain>/robots.txt` returns `Allow: /`, `Disallow: /admin`, and `Sitemap: https://<your-domain>/sitemap-index.xml`.
- [ ] Verify `https://<your-domain>/sitemap-index.xml` and `sitemap-0.xml` list public routes and exclude `/admin` and `/404`.
- [ ] Verify `https://<your-domain>/admin` returns HTTP header `X-Robots-Tag: noindex, nofollow` and `Cache-Control: no-store`.
- [ ] Submit a synthetic end-to-end test consultation on `/consultation` with `REQUIRE_TURNSTILE=false` and built-in anti-abuse controls active, confirm it appears in `/admin?section=consultations`, verify lawyer role scoping, and delete the test entry.
- [ ] Test a real Mux video upload (if Mux is configured) and confirm lazy-loaded `<mux-player>` playback on `/videos/[slug]`.
- [ ] Submit `https://<your-domain>/sitemap-index.xml` to Google Search Console and validate structured data with Google Rich Results Test.
