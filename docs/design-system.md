# Persian RTL Design System — Phase 2 Specification

This document defines the centralized visual foundation, design tokens, RTL rules, responsive breakpoints, and reusable Astro component catalog implemented in Phase 2.

---

## 1. Visual Direction & Color System

Inspired by institutional editorial law practices (referencing the calm authority and typography of Quastels and Sid Weber Law without copying layouts or branding), the palette adheres strictly to a **60-30-10** distribution. Raw brand tokens (`--brand-*`) are declared in `:root` inside `src/styles/tokens.css` and mapped to Tailwind CSS v4 semantic utilities via `@theme inline` (avoiding any self-referential custom property aliases):

| Role | Raw Brand Variable (`:root`) | Tailwind v4 `@theme inline` Token | Hex / Value | Usage |
| :--- | :--- | :--- | :--- | :--- |
| **Canvas (60%)** | `--brand-canvas` | `--color-canvas` (`bg-canvas`) | `#F8F6F1` | Primary archival warm ivory page canvas |
| **Surface** | `--brand-surface` | `--color-surface` (`bg-surface`) | `#FFFFFF` | Single-elevation editorial cards and MegaMenu surface |
| **Subtle Band** | `--brand-surface-subtle` | `--color-surface-subtle` | `#F1EDE5` | Warm limestone alternating page sections |
| **Primary (30%)** | `--brand-primary` / `--brand-surface-deep` | `--color-primary` / `--color-surface-deep` | `#14362B` | Deep forest green hero surface, primary buttons, CTA band |
| **Secondary** | `--brand-secondary` / `--brand-surface-navy` | `--color-secondary` / `--color-surface-navy` | `#132238` | Midnight navy institutional footer and dark media frames |
| **Accent (10%)** | `--brand-accent` | `--color-accent` | `#8C6A3D` | Muted bronze editorial kickers, active underlines, focus rings |
| **Restrained Gold** | `--brand-accent-gold` | `--color-accent-gold` | `#C8AA74` | Primary CTA on deep forest green & gold kickers on dark bands |
| **Primary Ink** | `--brand-ink` | `--color-ink` | `#1B1C1A` | Neutral charcoal headlines and body (>14:1 contrast on ivory) |
| **Secondary Ink** | `--brand-ink-secondary` | `--color-ink-secondary` | `#434640` | Comfortable long-form Persian reading copy (>7.5:1) |
| **Muted Ink** | `--brand-ink-muted` | `--color-ink-muted` | `#5D6059` | Unboxed metadata and captions (>5.2:1 WCAG AA) |
| **Hairline Border** | `--brand-border` | `--color-border` | `#DDD6C9` | Refined 1px institutional dividers |

### Visual Restraint Rules Enforced
- **Zero static pills** on categories, publication dates, reading times, or tags (metadata uses clean typographic `·` separators).
- **No thick side accent bars** (`border-l-4` / `border-r-4`) or decorative status dots.
- **Architectural radii** (`--radius-sm: 2px`, `--radius-md: 4px`, `--radius-lg: 6px`) instead of oversized SaaS card rounding.
- **Routine CSS transitions** settle within `150ms–200ms` (`cubic-bezier(0.16, 1, 0.3, 1)`) and honor `@media (prefers-reduced-motion: reduce)`.

---

## 2. Typography & Mixed Persian/English Handling

- **Development Preview Configuration:** Loads **Vazirmatn** (SIL Open Font License 1.1, weights `300, 400, 500, 600, 700`) and **Cormorant Garamond** (`--brand-font-latin` / `--font-latin`) via Google Fonts with an immediate system fallback stack (`'Vazirmatn', 'Vazir', 'Segoe UI', Tahoma, system-ui, sans-serif`).
- **Recommended Production Configuration (Self-Hosted Licensed WOFF2):** For production deployment—especially for reliable low-latency delivery in Iran, zero third-party font requests, and strict privacy compliance—replace the external Google Fonts `<link>` with **self-hosted licensed `.woff2` font files** inside `public/fonts/` paired with `@font-face` rules (`font-display: swap;`) and `<link rel="preload" as="font" type="font/woff2" crossorigin>`. Detailed migration steps are documented in `public/fonts/README.md`. Never commit unlicensed commercial font files to the repository.

### Type Scale (`src/styles/tokens.css`)

| Element | CSS Variable | Value | Leading |
| :--- | :--- | :--- | :--- |
| Hero Headline (`h1`) | `--text-hero` | `clamp(2rem, 3.15vw, 3rem)` | `1.44` (`text-wrap: balance`) |
| Page Title | `--text-page-title` | `clamp(1.75rem, 2.8vw, 2.5rem)` | `1.44` |
| Section Heading (`h2`) | `--text-section` | `clamp(1.5rem, 2.3vw, 2.125rem)` | `1.48` |
| Card Heading (`h3`) | `--text-card` | `clamp(1.125rem, 1.25vw, 1.25rem)` | `1.48` |
| Body Copy | `--text-body` | `0.96875rem` (~15.5px) | `1.85` (max measure `68ch`) |
| Caption / Metadata | `--text-caption` | `0.8125rem` (13px) | `1.6` |
| Navigation & Buttons | `--text-nav` / `--text-button` | `0.875rem` (14px) | Single-line `whitespace-nowrap` |

---

## 3. Persian RTL & Responsive Breakpoints

- Root HTML declares `<html lang="fa" dir="rtl">` in `src/layouts/BaseLayout.astro`.
- Components use **CSS logical properties** (`ps-*`, `pe-*`, `start-*`, `end-*`, `border-s`, `border-e`, `margin-inline`, `padding-inline`)—zero negative-margin RTL hacks.
- Embedded phone numbers, emails, and English legal terms use `.bidi-ltr` (`direction: ltr; unicode-bidi: isolate; font-variant-numeric: tabular-nums;`).
- Persian UI numerals are formatted via pure helper `src/lib/formatters.ts` (`toPersianDigits`, `formatEditorialIndexFa`, `formatReadingTimeFa`).

### Responsive Breakpoints
- **Small Mobile:** `360px–639px` (verified at `390×844` — single-column stack, 44px touch targets, slide-over RTL drawer from inline-start, zero horizontal overflow, sticky header `72px` = `8.5%` of viewport height).
- **Large Mobile / Phablet (`sm`):** `>= 640px` (`40rem`) — header consultation CTA becomes visible alongside drawer trigger; 2-column lawyer split cards.
- **Tablet (`md`):** `>= 768px` (`48rem`, verified at `768×1024`) — 2-column grids for practice areas, articles, videos; 3-column typographic blog row.
- **Laptop (`lg`):** `>= 1024px` (`64rem`) — 12-column editorial splits (`HeroSection`, `FirmIntroSection`, `FaqPreviewSection`, featured lead `ArticleCard`).
- **Desktop (`xl` / `2xl`):** `>= 1280px` / `>= 1440px` (verified at `1440×900`) — full single-row 8-link Persian `DesktopNavigation` + `MegaMenu`.

---

## 4. Reusable Astro Component Catalog (17 Components)

All public components are pure `.astro` files shipping zero React runtime to public pages.

### Navigation (`src/components/navigation/`)
1. **`SiteHeader.astro`** — Sticky 3-zone top bar (`brandName`, `DesktopNavigation`, consultation CTA + mobile trigger), coordinates `MegaMenu` and `MobileNavigation` via lightweight vanilla script.
2. **`DesktopNavigation.astro`** — Single-row 8-item Persian menu (`صفحه اصلی`, `درباره ما`, `حوزه‌های تخصصی`, `وکلا`, `مقالات`, `وبلاگ`, `ویدئوهای آموزشی`, `تماس با ما`) with active route underline.
3. **`MegaMenu.astro`** — Accessible 2-column practice areas panel with consultation sidebar, Escape-to-close, and click-outside dismissal.
4. **`MobileNavigation.astro`** — Accessible RTL slide-over drawer (`role="dialog"`, `aria-modal="true"`), keyboard Escape support, focus restoration, and 44px+ touch targets.

### Common (`src/components/common/`)
5. **`Container.astro`** — Responsive editorial container (`default` 7xl, `narrow` 4xl, `wide` 90rem) with logical inline padding.
6. **`SectionHeading.astro`** — Optional bronze/gold kicker, balanced `h1`/`h2`/`h3`, and optional intro copy (`light` / `dark` tone).
7. **`PrimaryButton.astro`** — Polymorphic `<a>` or `<button>` (`forest`, `gold`, `navy` variants; `sm`, `md`, `lg` sizes).
8. **`SecondaryButton.astro`** — Hairline bordered secondary link/button (`light` / `dark` tone).
9. **`Breadcrumbs.astro`** — Semantic `<nav aria-label="مسیر صفحه"><ol>` with `aria-current="page"`.
10. **`CTASection.astro`** — Deep forest green conversion band with restrained gold primary action and dark secondary action.
11. **`FAQAccordion.astro`** — Accessible accordion using native `<button aria-expanded aria-controls>` and semantic regions with Persian editorial numbering.
12. **`SiteFooter.astro`** — Midnight navy institutional footer with firm introduction, quick links, practice areas, placeholder contact details, social links, legal disclaimer, privacy links, and copyright.

### Cards (`src/components/cards/`)
13. **`PracticeAreaCard.astro`** — Hairline bordered card with Persian editorial index (`۰۱`–`۰۶`) and subtle bilingual legal subtitle.
14. **`LawyerCard.astro`** — Editorial portrait + biography card with unboxed practice focus metadata and clear demo labels.
15. **`ArticleCard.astro`** — Supports both full-width 12-column featured lead layout (`featured={true}`) and standard 4:3 editorial grid layout.
16. **`BlogCard.astro`** — Typographic hairline-divided note card preventing repetitive boxed-card fatigue.
17. **`VideoCard.astro`** — 16:9 poster card with measured contrast scrim, centered play affordance, category/duration bar, and Mux-ready placeholder structure.

---

## 5. Phase 3 Extended Editorial, Content, Media & Conversion Catalog

In Phase 3, the component system expanded while preserving zero React hydration on public pages:

- **Page Composition & Sections:** `PageHero.astro`, `ProcessTimeline.astro`, `CredentialsPlaceholderBand.astro`, `PracticeFeatureSpotlight.astro`, `TrustPrinciplesSection.astro`.
- **Content & Reading (`src/components/content/`):** `RichTextBody.astro` (safe structured block renderer), `ArticleTableOfContents.astro` (sticky Persian TOC), `AuthorProfileBox.astro`, `ArchiveFilterBar.astro` (progressively enhanced live search, category/tag filter controls, load-more).
- **Media & Placeholders (`src/components/media/`):** `MediaFrame.astro` (`astro:assets` `<Image />` optimizer with `EditorialPlate` fallback), `EditorialPlate.astro` (restrained institutional architectural plates), `VideoPlayerPlaceholder.astro` (Mux Phase 8 replaceable preview frame).
- **Conversion (`src/components/conversion/`):** `ConsultationFormPreview.astro` (7-field accessible Persian validation preview, zero transmission/fake success), `OfficeCard.astro`.

### Motion-Ready Attributes (Phase 10 GSAP Preparation)
Key editorial elements expose semantic `data-reveal`, `data-stagger`, `data-parallax`, `data-image-reveal`, and `data-hero-title` hooks. No animation library is installed in Phase 3, and all elements render visibly without JavaScript or under `prefers-reduced-motion: reduce`.

