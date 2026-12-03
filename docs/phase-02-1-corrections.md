# Phase 2.1 — Final Audit Corrections Report

**Date:** 2026-12-03  
**Scope:** Targeted corrective pass on Phase 2 (no Phase 3 pages, no new dependencies, no Supabase/Mux/Admin/GSAP implementation).  
**Upstream Reference Repository:** `https://github.com/mehrabja/law-firm-platform`

---

## 1. Files Modified & Created

### Modified
- `src/components/navigation/SiteHeader.astro` — Full modal focus trap, background `inert`/`aria-hidden` isolation, focus restoration, and desktop resize recovery (`matchMedia('(min-width: 1280px)')`).
- `src/components/navigation/MobileNavigation.astro` — Added `data-mobile-nav-panel` focus container marker and `tabindex="-1"` fallback target.
- `src/styles/tokens.css` — Separated raw `:root` `--brand-*` variables from Tailwind CSS v4 `@theme inline` utility mappings (removed all self-referential aliases).
- `src/styles/global.css` — Updated base/utility custom property references to use raw `--brand-*` variables directly.
- `.env.example` — Removed obsolete AI Studio starter variables (`GEMINI_API_KEY`, `APP_URL`) and aligned documentation with Phase 2 static status.
- `docs/phase-02-report.md` — Corrected GitHub repository status vs. ephemeral AI Studio sandbox workspace; updated production font guidance.
- `docs/project-audit.md` — Updated open items to accurately distinguish upstream GitHub repository status from local sandbox workspace.
- `docs/design-system.md` — Documented `--brand-*` + `@theme inline` mapping and clearly designated self-hosted licensed `.woff2` fonts as the recommended production setup.
- `public/fonts/README.md` — Clarified development vs. recommended production self-hosted licensed `.woff2` font configuration.

### Created
- `src/lib/focusTrap.ts` — Pure modal focus-wrap calculation helper and focusable selector constant.
- `src/lib/focusTrap.test.ts` — Deterministic `node:test` unit tests for modal focus wrapping and out-of-bounds focus recovery.
- `docs/phase-02-1-corrections.md` — This corrections report.

---

## 2. Accessibility Improvements (Mobile Navigation Dialog)

Preserving `role="dialog"` and `aria-modal="true"` on `#mobile-navigation-drawer`, the drawer now implements full WAI-ARIA modal keyboard and interaction semantics:

- **Initial Focus on Open:** Moves focus immediately inside the dialog (`[data-mobile-nav-close]`, falling back to first focusable item or `[data-mobile-nav-panel]`).
- **Complete `Tab` / `Shift+Tab` Focus Trap:** Intercepts `Tab` on the last focusable item to wrap to the first, intercepts `Shift+Tab` on the first focusable item to wrap to the last, and enforces a `focusin` guard if focus is moved programmatically outside the drawer.
- **Background Isolation:** Marks `.skip-link`, `[data-site-header]`, `#main-content`, and `footer` with both `inert = true` and `aria-hidden="true"` while open, and cleanly removes both when closed.
- **Focus Restoration:** Records `lastTriggerElement` before opening and restores keyboard focus to the trigger when closed via Escape, close button, or backdrop click (skipping hidden targets on viewport resize).
- **Viewport Resize Recovery:** Listens to `window.matchMedia('(min-width: 1280px)')` (matching Tailwind's `xl:` breakpoint) so resizing from mobile to desktop while the drawer is open automatically closes the dialog, clears `document.body.style.overflow`, resets `aria-expanded="false"`, and removes background `inert`.

---

## 3. Environment Template Cleanup

- Removed obsolete starter placeholders `GEMINI_API_KEY` and `APP_URL` from `.env.example` after confirming zero codebase dependencies on them.
- Documented accurately that Phase 2 requires no runtime environment variables and noted which phase introduces each upcoming external service variable (without installing any Phase 4+ packages or adding fake credentials).

---

## 4. Documentation & Font Guidance Corrections

- **GitHub Status Correction:** Updated `docs/phase-02-report.md` and `docs/project-audit.md` to confirm that `https://github.com/mehrabja/law-firm-platform` is initialized and contains the Phase 2 commit, while explicitly distinguishing that the local AI Studio container does not contain a `.git` folder or verified local Git remote.
- **Production Font Strategy:** Retained Google Fonts (`Vazirmatn` OFL 1.1 + `Cormorant Garamond`) strictly for development preview and updated `docs/design-system.md`, `docs/phase-02-report.md`, and `public/fonts/README.md` to designate **self-hosted licensed `.woff2` files** in `public/fonts/` as the recommended production configuration (no unlicensed font files added).

---

## 5. CSS Token Decisions (Tailwind CSS v4 `@theme inline`)

- Eliminated all self-referential aliases (previously `--color-canvas: var(--color-canvas)` inside `@theme`).
- Separated raw brand design variables in `:root` (`--brand-canvas`, `--brand-surface`, `--brand-primary`, `--brand-accent-gold`, `--brand-font-sans`, `--brand-font-latin`, etc.) from Tailwind CSS v4 semantic utility tokens mapped via `@theme inline` (`--color-canvas: var(--brand-canvas)`, etc.).
- Verified in headless Chromium via `getComputedStyle()`:
  - `body` background: `rgb(248, 246, 241)` (`#F8F6F1`)
  - `body` ink: `rgb(27, 28, 26)` (`#1B1C1A`)
  - `body` font-family: `Vazirmatn, Vazir, "Segoe UI", Tahoma, system-ui, -apple-system, sans-serif`
  - Hero (`bg-surface-deep`): `rgb(20, 54, 43)` (`#14362B`)
  - Gold CTA (`bg-accent-gold`): `rgb(200, 170, 116)` (`#C8AA74`)
  - `.font-latin`: `"Cormorant Garamond", Georgia, "Times New Roman", serif`

---

## 6. Verification & Test Results

No new dependencies were installed. All checks ran after the final code modifications:

| Check | Command / Tool | Result | Details |
| :--- | :--- | :--- | :--- |
| Unit Tests | `npx tsx --test src/lib/formatters.test.ts src/lib/focusTrap.test.ts` | **PASS** | 10/10 tests passed (5 formatter tests + 5 focus-trap tests) |
| Astro + Strict TS Check | `npm run check` (`astro check`) | **PASS** | 37 files checked — `0 errors`, `0 warnings`, `0 hints` |
| Production Static Build | `npm run build` (`astro build`) | **PASS** | 12 static pages generated cleanly into `dist/` (908ms) |
| Browser Verification | `playwright-cli` against `http://localhost:3000` | **PASS** | Computed colors & fonts verified; mobile modal open focus, `Shift+Tab` wrap to last, `Tab` wrap to first, background `inert`/`aria-hidden`, `Escape` close + focus restore, and mobile-to-desktop (`1440×900`) auto-close + scroll unlock all verified with `0` console errors/warnings |

---

## 7. Remaining Limitations (Expected Before Phase 3+)

- Public subpages (`/about`, `/practice-areas`, `/lawyers`, `/articles`, `/blog`, `/videos`, `/contact`, `/consultation`, legal pages) remain Phase 2 route previews (`src/pages/[slug].astro`) until **Phase 3**.
- Self-hosted production `.woff2` font files are not bundled yet; Google Fonts remains active for development preview.
- Local Git remote syncing is handled outside the ephemeral AI Studio sandbox workspace.
- Backend services (Supabase, Netlify Functions, Mux, Turnstile) and GSAP animations remain unconfigured until their respective phases.
