# Public Site Information Architecture (Phase 3)

## Overview

The public website for **موسسه حقوقی میزان (Mizan Legal Partners — Preview)** is implemented as a static-first Persian RTL (`lang="fa" dir="rtl"`) Astro 7 site. All routes are generated statically at build time (`42` total HTML pages in `dist/`), with zero React hydration on ordinary public pages.

## Route Map & Page Roles

### Primary Institutional & Conversion Pages
| Route | Page Title (Persian) | Primary Role | Layout Pattern |
|---|---|---|---|
| `/` | صفحه اصلی | Complete 16-section editorial showcase | Full-bleed dark forest hero + alternating ivory/limestone/navy rhythms |
| `/about` | درباره ما | Institutional narrative, philosophy, demo milestones, process & team | Dark editorial hero + asymmetric storytelling + 4-column portrait team |
| `/faqs` | پرسش‌های متداول | Grouped general legal & consultation Q&As | Sticky topic index + 4 accessible accordions |
| `/contact` | تماس با ما | Clearly labeled placeholder contact info & appointment etiquette | Dark hero + structured `<dl>` details + architectural room visual |
| `/consultation` | درخواست مشاوره | Preview-only consultation form with client-side Persian validation | Midnight navy hero + 7-field form + process expectations sidebar |
| `/offices` | دفاتر موسسه | Placeholder office directory + remote/online advisory notice | Alternating split office cards (`OfficeCard`) |

### Practice Areas Directory & Dynamic Detail Pages
- `/practice-areas` — Featured marquee practice spotlight + numbered directory + 4-step process timeline.
- `/practice-areas/[slug]` (6 static pages via `getStaticPaths()`):
  1. `/practice-areas/corporate-law` (`editorialLayout: 'split'`)
  2. `/practice-areas/commercial-contracts` (`editorialLayout: 'monograph'`)
  3. `/practice-areas/commercial-arbitration` (`editorialLayout: 'band'` dark hero)
  4. `/practice-areas/civil-commercial-litigation` (`editorialLayout: 'split'`)
  5. `/practice-areas/real-estate-construction` (`editorialLayout: 'monograph'`)
  6. `/practice-areas/ip-technology-law` (`editorialLayout: 'band'` dark hero)

### Lawyers Directory & Dynamic Profile Pages (Demo Profiles)
- `/lawyers` — Horizontal editorial portrait directory with explicit demo disclosure.
- `/lawyers/[slug]` (4 static pages via `getStaticPaths()`):
  1. `/lawyers/kaveh-shafiei-demo`
  2. `/lawyers/neda-rahimi-demo`
  3. `/lawyers/farhad-kamali-demo`
  4. `/lawyers/sara-ghasemi-demo`

### Legal Articles Archive & Reading Pages
- `/articles` — Editorial publication archive with featured lead article, progressive client-side search, category buttons, tag buttons, and load-more pagination.
- `/articles/[slug]` (6 static pages via `getStaticPaths()`):
  - Long-form Persian reading layout featuring sticky Table of Contents (`ArticleTableOfContents`), key takeaways box, structured `RichTextBody`, legal disclaimer, `AuthorProfileBox`, and related articles.

### Editorial Blog Archive & Detail Pages
- `/blog` — Magazine-style blog archive visually distinct from legal articles (large featured story banner + 3-column magazine grid + search/category filter + load-more).
- `/blog/[slug]` (6 static pages via `getStaticPaths()`):
  - Centered magazine reading layout with ordinary non-tracking share links (LinkedIn & mailto) and related posts.

### Educational Videos Library & Detail Pages (Mux-Ready Placeholders)
- `/videos` — Dark cinema-style featured video showcase + searchable/filterable 3-column video archive.
- `/videos/[slug]` (5 static pages via `getStaticPaths()`):
  - Cinema stage featuring `VideoPlayerPlaceholder` (replaceable in Phase 8 with Mux streaming), structured key takeaways, presenter box, related articles, and related videos.

### Legal & System Pages
- `/privacy-policy` — Placeholder privacy policy marked for firm legal review before launch.
- `/legal-disclaimer` — Placeholder legal disclaimer marked for firm legal review before launch.
- `/terms` — Placeholder terms of use marked for firm legal review before launch.
- `/404` — Institutional Persian 404 recovery page (`noIndex: true`).

## Prelaunch Search Indexing Safety

- `PRELAUNCH_MODE = true` in `src/lib/config.ts` automatically causes `BaseLayout.astro` to emit `<meta name="robots" content="noindex, nofollow" />` on every generated route.
- `public/robots.txt` disallows all crawlers (`Disallow: /`) during prelaunch.
- No page hardcodes `noindex` independently (except `/404` which always remains non-indexed).
