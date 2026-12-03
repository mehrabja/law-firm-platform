# Project Audit Report — Phase 1

**Audit Date:** 2026-12-03  
**Runtime Environment:** Node.js `v22.23.5` | npm `10.9.9`  
**Audit Scope:** Full read-only repository inspection, dependency audit, build configuration check, and gap analysis against the required Astro + React Admin + Supabase + Netlify + Mux architecture.

---

## 1. Existing Project Structure

The workspace currently contains **8 root files** and **2 directories** (`public/`, `src/`):

```text
/
├── .env.example                                              # Starter env template (GEMINI_API_KEY, APP_URL)
├── .gitignore                                                # Ignores node_modules, build, dist, coverage, .env*
├── bun.lock                                                  # Bun lockfile (conflicts with npm usage)
├── index.html                                                # Vite React SPA HTML entry point (lang="en", no RTL)
├── metadata.json                                             # AI Studio applet metadata
├── package.json                                              # "react-example" Vite + React 19 starter
├── tsconfig.json                                             # Non-strict TypeScript config targeting ES2022/React
├── vite.config.ts                                            # Vite config with @vitejs/plugin-react & @tailwindcss/vite
├── public/
│   └── assets/
│       └── aistudio/
│           └── Paste_December_03__2026_-_3_35PM_72606abc     # Uploaded prompt roadmap text file (30.6 KB)
└── src/
    ├── App.tsx                                               # Empty placeholder component returning <div />
    ├── index.css                                             # Single line: @import "tailwindcss";
    └── main.tsx                                              # React DOM root mounting App.tsx
```

### Inspection Findings by Checklist Item

1. **`package.json`:** Configured as a React + Vite SPA (`"name": "react-example"`, `"dev": "vite --port=3000 --host=0.0.0.0"`, `"build": "vite build"`, `"lint": "tsc --noEmit"`). Contains no Astro scripts (`astro dev`, `astro build`, `astro check`).
2. **Astro Configuration:** **Missing.** Neither `astro.config.mjs` nor `astro.config.ts` exists, and `astro` is not installed.
3. **TypeScript Configuration (`tsconfig.json`):**
   - Does **not** enable `"strict": true` (violates the mandatory TypeScript strict mode rule).
   - Does **not** extend `astro/tsconfigs/strict`.
   - Maps `"@/*": ["./*"]` (root) instead of `"@/*": ["./src/*"]`.
   - References `"types": ["vite/client"]` only.
4. **Existing Folders & Files:** Minimal starter template with no `pages/`, `layouts/`, `components/`, `styles/`, `lib/`, `supabase/`, `netlify/functions/`, or `docs/` directories (prior to Phase 1 docs).
5. **Current Pages & Layouts:** None. Only a single blank React mount (`src/App.tsx` returning `<div></div>`) served by `index.html`.
6. **Existing Components:** None.
7. **Git Repository Status:** Running `git status` returned `fatal: not a git repository`. Local Git initialization and GitHub remote binding are not yet configured in this workspace.
8. **Current Build Configuration:** `vite.config.ts` bundles a React SPA into `dist/`. No `netlify.toml` exists.

---

## 2. Installed Dependencies & Outdated Packages

### Current Dependencies (`package.json` vs. `npm outdated`)

| Package | Type | Declared | Installed | Latest (npm) | Status / Architectural Disposition |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `react` | runtime | `^19.0.1` | `19.x` | `19.x` | **Keep** — Required for `/admin` React island (`@astrojs/react` supports React 19) |
| `react-dom` | runtime | `^19.0.1` | `19.x` | `19.x` | **Keep** — Required for `/admin` React island |
| `@tailwindcss/vite` | runtime | `^4.3.3` | `4.3.x` | `4.3.x` | **Keep** — Official Tailwind v4 integration for Astro (`astro.config.mjs` `vite.plugins`) |
| `tailwindcss` | dev | `^4.3.3` | `4.3.x` | `4.3.x` | **Keep** — Tailwind CSS v4 core |
| `lucide-react` | runtime | `^0.546.0` | `0.546.0` | `1.87.0` | **Keep & Update (Phase 5)** — Useful for `/admin` UI icons (outdated by major version) |
| `vite` | runtime | `^8.3.0` | `8.4.1` | `8.4.x` | **Transition** — Bundled directly by `astro@7.4.14` (`vite@^8.4.0`); redundant as standalone runtime dep |
| `@vitejs/plugin-react` | runtime | `^6.1.1` | `6.x` | `6.x` | **Replace in Phase 2** — Replaced by `@astrojs/react` |
| `@google/genai` | runtime | `^2.4.0` | `2.32.0` | `3.7.0` | **Unused / Remove in Phase 2** — Starter template artifact; not part of the law firm architecture |
| `express` | runtime | `^4.21.2` | `4.22.3` | `5.3.0` | **Unused / Remove in Phase 2** — Starter template artifact; backend uses Netlify Functions, not Express |
| `@types/express` | dev | `^4.17.21` | `4.17.25` | `5.0.6` | **Unused / Remove in Phase 2** — Tied to unused `express` |
| `motion` | runtime | `^12.23.24` | `12.43.0` | `14.14.0` | **Conflict / Remove in Phase 2** — Architecture mandates GSAP (`gsap`), not Motion |
| `dotenv` | runtime | `^17.2.3` | `17.4.2` | `18.0.10` | **Evaluate / Optional** — Astro natively loads `.env` files; keep only if needed for local CLI scripts |
| `autoprefixer` | dev | `^10.4.21` | `10.4.x` | `10.4.x` | **Redundant / Remove in Phase 2** — Tailwind CSS v4 via `@tailwindcss/vite` handles prefixing natively via Lightning CSS |
| `esbuild` | dev | `^0.25.0` | `0.25.12` | `0.28.2` | **Outdated / Transitive** — Managed by Vite/Astro/Netlify CLI |
| `@types/node` | dev | `^22.14.0` | `22.20.7` | `26.6.11` | **Keep on v22.x** — Matches runtime Node `v22.23.5` (do not jump to v26 types on Node 22) |
| `@types/react` | dev | `^19.3.0` | `19.3.x` | `19.3.x` | **Keep** — Compatible with React 19 & `@astrojs/react` |
| `@types/react-dom` | dev | `^19.3.0` | `19.3.x` | `19.3.x` | **Keep** — Compatible with React 19 & `@astrojs/react` |
| `tsx` | dev | `^4.21.0` | `4.21.x` | `4.21.x` | **Keep (Dev)** — Useful for running `node:test` TypeScript unit tests and seed scripts |
| `typescript` | dev | `^7.0.2` | `7.0.x` | `7.0.x` | **Verify in Phase 2** — Confirm full compatibility with `@astrojs/check@0.9.12`; pin to stable TypeScript if `@astrojs/check` requires TypeScript 5.x/6.x |

---

## 3. Problems & Risks Identified

1. **Critical — Architecture Mismatch (React SPA Starter vs. Required Astro Foundation):**
   The repository is currently a blank Vite + React SPA template, not an Astro project. Proceeding to build pages in React would violate Critical Rule #1 (*"Never convert Astro into React SPA or Next.js"*). Astro must be bootstrapped first at the start of Phase 2.
2. **Critical — Public Exposure of Internal Roadmap Document:**
   `/public/assets/aistudio/Paste_December_03__2026_-_3_35PM_72606abc` resides inside `public/`, which Vite and Astro copy verbatim into `dist/`. If left in `public/`, the internal implementation plan would be publicly downloadable on the deployed website.
3. **High — TypeScript Strict Mode Disabled:**
   `tsconfig.json` does not set `"strict": true` or extend `astro/tsconfigs/strict`.
4. **High — Missing Security & Deployment Infrastructure Files:**
   No `netlify.toml`, no `supabase/migrations/`, and `.env.example` contains unrelated starter variables (`GEMINI_API_KEY`, `APP_URL`) instead of the target Supabase/Mux/Netlify/Turnstile variables.
5. **Medium — Package Manager Lockfile Mismatch:**
   `bun.lock` is present while `npm 10.9.9` is the active tool in the container. Using mixed package managers causes non-deterministic builds in Netlify CI.
6. **Medium — Extraneous / Conflicting Dependencies:**
   `motion` conflicts with the mandated GSAP animation stack; `express`, `@types/express`, `@google/genai`, `@vitejs/plugin-react`, and `autoprefixer` add unnecessary dependency surface and audit noise.
7. **Low — Vite 8 Deprecation Warning:**
   `vite.config.ts` line 22 uses CommonJS `__dirname`, triggering a Vite 8 warning recommending `import.meta.dirname`. (Will be resolved when `vite.config.ts` is replaced by `astro.config.mjs` in Phase 2.)
8. **Low — Uninitialized Git Repository:**
   `.git` is absent in the workspace, so branch protection, commit history, and GitHub integration are not yet established locally.

---

## 4. Existing Checks & Build Verification Results

Actual commands executed during Phase 1 (before modifying any application code):

| Check | Command | Result | Details |
| :--- | :--- | :--- | :--- |
| TypeScript Check | `npm run lint` (`tsc --noEmit`) | **PASS (exit 0)** | 0 type errors on current starter files (`strict` mode currently off) |
| Production Build | `npm run build` (`vite build`) | **PASS (exit 0)** | Built in 277ms (`dist/index.html` 0.76 kB, CSS 4.25 kB, JS 426.27 kB). Emitted Vite 8 `__dirname` warning. |
| Astro Check | `astro check` | **NOT AVAILABLE** | `astro` and `@astrojs/check` are not installed yet |
| Git Status | `git status` | **NOT A GIT REPO** | No `.git` directory found in workspace |

> **Honest Status Note:** The current passing build only proves the empty Vite + React starter compiles. No Astro configuration, RTL design system, Supabase schema, Netlify Functions, or Mux integrations exist or have been tested yet.

---

## 5. Required Dependencies (Verified Stable Versions)

Verified against npm registry on 2026-12-03 for compatibility with Node `v22.23.5`, React `19.x`, Vite `8.4.x`, and Tailwind CSS `4.3.x`:

| Phase | Package | Verified Stable Version | Purpose |
| :--- | :--- | :--- | :--- |
| **Phase 2** | `astro` | `7.4.14` | Primary static-first frontend framework (`node >= 22.23.4`, uses `vite@^8.4.0`) |
| **Phase 2** | `@astrojs/react` | `7.1.9` | Official React 19 island integration (for `/admin` only) |
| **Phase 2** | `@astrojs/check` | `0.9.12` | Official Astro TypeScript diagnostics (`npm run check`) |
| **Phase 2** | `@tailwindcss/vite` | `^4.3.3` *(installed)* | Native Tailwind CSS v4 Vite plugin for Astro (replaces deprecated `@astrojs/tailwind`) |
| **Phase 4** | `@supabase/supabase-js` | `2.120.0` | Supabase PostgreSQL, Auth, and Storage SDK (publishable & secret keys) |
| **Phase 6** | `@tiptap/react` | `3.35.1` | Rich-text editor React integration (structured JSON output, RTL support) |
| **Phase 6** | `@tiptap/starter-kit` | `3.35.1` | Core Tiptap extensions (headings, lists, blockquote, undo/redo, marks) + table/link/underline/text-align/image extensions |
| **Phase 7** | `@netlify/functions` | `6.1.2` | TypeScript types & helpers for Netlify Functions v2 (`Request`, `Context`, `Config`) |
| **Phase 8** | `@mux/mux-node` | `15.5.0` | Server-side Mux Direct Uploads & `mux.webhooks.unwrap()` signature verification |
| **Phase 8** | `@mux/mux-player` | `3.14.1` | Lightweight framework-agnostic `<mux-player>` web component for public Astro video pages |
| **Phase 9** | `zod` | `4.6.7` | Strict schema validation for consultation forms, API payloads, and CMS inputs |
| **Phase 10** | `gsap` | `3.15.1` | ScrollTrigger and restrained editorial animations |
| **Phase 10** | `@astrojs/sitemap` | `3.7.7` | Automatic XML sitemap generation for public static routes |

*(Do not install packages ahead of their respective phases; install incrementally as each phase is approved and implemented.)*

---

## 6. Recommended Fixes (To Execute Starting in Phase 2)

1. **Bootstrap Astro Cleanly (Phase 2, Step 1):**
   - Install `astro`, `@astrojs/react`, and `@astrojs/check`.
   - Create `astro.config.mjs` configuring `integrations: [react()]` and `vite: { plugins: [tailwindcss()] }`, with dev server bound to port `3000` (`--port 3000 --host 0.0.0.0`).
   - Update `package.json` scripts to `dev: "astro dev --port 3000 --host 0.0.0.0"`, `build: "astro build"`, `preview: "astro preview"`, `check: "astro check"`, `lint: "astro check && tsc --noEmit"`.
   - Migrate `tsconfig.json` to extend `astro/tsconfigs/strict` with `"@/*": ["./src/*"]`.
   - Remove the unused React SPA starter shell (`index.html`, `src/main.tsx`, `src/App.tsx`, `vite.config.ts`) and unused starter packages (`@vitejs/plugin-react`, `express`, `@types/express`, `@google/genai`, `motion`, `autoprefixer`) once Astro builds and serves on port 3000.
2. **Clean Up Public Directory:**
   - Remove or move `/public/assets/aistudio/Paste_December_03__2026_-_3_35PM_72606abc` out of `public/` before deployment so internal planning text is never published.
3. **Standardize Package Manager & Git:**
   - Standardize on `npm` (remove `bun.lock` once `package-lock.json` is generated), initialize Git, and add `.astro/`, `.netlify/`, and `supabase/.temp/` to `.gitignore`.
4. **Update `.env.example` (Phase 4):**
   - Replace starter keys with the documented `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `PUBLIC_TURNSTILE_SITE_KEY`, and server-only `SUPABASE_SECRET_KEY`, `MUX_TOKEN_ID`, `MUX_TOKEN_SECRET`, `MUX_WEBHOOK_SECRET`, `NETLIFY_BUILD_HOOK`, `TURNSTILE_SECRET_KEY` placeholders.

---

## 7. Phase 2 Audit Resolution Update (2026-12-03)

- **Resolved — Astro 7 Migration:** Installed `astro@7.4.14`, `@astrojs/react@7.1.9`, and `@astrojs/check@0.9.12`; created `astro.config.mjs` with native Tailwind CSS v4 (`@tailwindcss/vite`); removed legacy Vite SPA starter shell (`index.html`, `vite.config.ts`, `src/main.tsx`, `src/App.tsx`, `src/index.css`).
- **Resolved — TypeScript Strict Mode & Peer Alignment:** Migrated `tsconfig.json` to extend `astro/tsconfigs/strict` and aligned `typescript` to `^6.0.3` for conflict-free `@astrojs/check` execution (`0 errors`, `0 warnings`, `0 hints`).
- **Resolved — Package Manager & Unused Dependencies:** Standardized on `npm` with `package-lock.json`, removed `bun.lock`, and removed unused starter packages (`@vitejs/plugin-react`, `vite`, `@google/genai`, `express`, `@types/express`, `motion`, `autoprefixer`, `dotenv`, `esbuild`).
- **Resolved — Public Directory Exposure:** Confirmed `public/` no longer contains any internal planning documents.
- **Open for Later Phases:** Upstream GitHub repository (`https://github.com/mehrabja/law-firm-platform`) is initialized externally (the AI Studio container itself does not carry a local `.git` folder or verified local remote); `.env.example` Supabase/Mux variables & `supabase/migrations/` (Phase 4); `netlify.toml` & Functions (Phases 7–11).

