# Content & CMS-Ready Data Model (Phase 3 → Phase 5 Supabase)

## Design Goal

All public content in Phase 3 is stored in centralized, strictly typed TypeScript modules under `src/types/` and `src/data/` and queried exclusively through `src/lib/content.ts`. Pages never duplicate entity copy inline. This structure mirrors the planned PostgreSQL / Supabase tables in Phases 4–5 so that migrating from static local files to Supabase requires swapping only the data access functions in `src/lib/content.ts`.

## Shared Publication Contract (`src/types/content.ts`)

Every publishable entity extends `PublishableEntity`:

- `id: string` — Stable entity identifier (future UUID primary key)
- `slug: string` — URL-safe unique slug
- `status: 'draft' | 'in_review' | 'published' | 'archived'` — Enforced via `getPublishedItems()`
- `publishedAt: string` — Persian formatted display date
- `publishedIso: string` — ISO 8601 date for `<time datetime>` and sorting
- `updatedAt?: string` — Optional update date
- `seoTitle: string` & `seoDescription: string` — Per-page SEO metadata
- `isDemo: boolean` — Explicit flag tracking prelaunch placeholder records

## Structured Rich Text (`RichTextBlock`)

Long-form legal articles and blog posts use typed JSON-compatible blocks (`heading`, `paragraph`, `quote`, `list`, `callout`) rendered safely by `src/components/content/RichTextBody.astro`.

- Eliminates raw HTML injection (`set:html`) risks.
- Maps directly to future Tiptap JSONB storage in Phase 6–7.
- Enables deterministic Table of Contents extraction via `extractArticleToc()`.

## Entity Modules (`src/data/`)

| Module | Entity Type | Records (Phase 3) | Relational Links |
|---|---|---|---|
| `src/data/taxonomies.ts` | `Category`, `Tag` | 7 categories, 10 tags | Referenced by articles, blog posts, videos |
| `src/data/practiceAreas.ts` | `PracticeArea` | 6 published | `lawyerIds`, `relatedArticleIds`, `relatedVideoIds` |
| `src/data/lawyers.ts` | `Lawyer` | 4 published (demo) | `practiceAreaIds`, reverse-linked from articles & videos |
| `src/data/articles.ts` | `LegalArticle` | 6 published (demo) | `authorId`, `categoryId`, `tagIds`, `practiceAreaIds` |
| `src/data/blogPosts.ts` | `BlogPost` | 6 published (demo) | `authorId`, `categoryId`, `tagIds` |
| `src/data/videos.ts` | `EducationalVideo` | 5 published (demo) | `categoryId`, `presenterId`, `practiceAreaIds`, `relatedArticleIds`, `mux` placeholder |
| `src/data/faqs.ts` | `FaqGroup`, `FaqItem` | 4 groups / 11 items | Optional `practiceAreaSlug` |
| `src/data/offices.ts` | `OfficeLocation` | 2 published (demo) | Standalone office profiles |
| `src/data/testimonials.ts` | `Testimonial`, `CaseStudy` | 0 records (honest prelaunch) | Typed interfaces ready; zero fabricated reviews/outcomes |
| `src/data/homepage.ts` | Editorial section data | Structured copy | Powers Home & About sections |
| `src/data/site.ts` | `SiteConfig`, navigation | Single source of truth | Powers Header, MegaMenu, Footer, Layouts |

## Media & Placeholder Abstraction (`MediaAsset`)

`MediaAsset` supports both local `astro:assets` optimized photography (`image?: ImageMetadata`) and restrained institutional architectural plates (`plateVariant?: EditorialPlateVariant`) via `MediaFrame.astro`. This guarantees zero broken images and smooth transition to Supabase Storage / CDN assets in future phases.

## Pure Utility Separation (`src/lib/contentUtils.ts`)

Asset-free pure functions (`getPublishedItems`, `extractArticleToc`, `filterContentItems`, `paginateItems`, `validateConsultationForm`) are isolated from Vite image imports so they run directly under Node's built-in test runner (`npx tsx --test`).
