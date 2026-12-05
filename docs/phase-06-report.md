# Phase 6 Report — Complete Custom CMS and Content Editors

**Date:** 2026-12-05  
**Scope:** Full Supabase-backed Persian RTL Custom CMS inside `/admin` (no changes to public Astro pages, SQL migrations, or RLS policies; Phase 7/8/9 Netlify Functions & Mux deferred per roadmap).

---

## 1. Delivered Modules & Capabilities

### A. Reusable Persian RTL CMS CRUD Kit (`src/admin/components/cms/`)
- `CmsPrimitives.tsx`: Reusable `CmsDataTable`, `CmsToolbar` (search + filter selects + primary action), `CmsPagination` (Persian digits), `StatusIndicator` (`draft`, `in_review`, `published`, `archived`), `ConfirmDialog` (accessible in-app modal replacing `window.confirm`), `CmsFormSection`, and unified warm-archival Tailwind v4 form classes.
- `ToastRegion.tsx`: Accessible `aria-live="polite"` toast notification stack (`success`, `error`, `info`) with `useToasts()` hook.
- `cmsUtils.ts`: Persian/Latin `slugifyText` & `isValidCmsSlug`, Migration 004 `validateMediaUploadFile` (5 MB `public-media` images; 10 MB `private-documents` images/PDF), `buildStorageObjectPath`, `formatFileSizeFa`, Migration 005 RBAC parity helpers (`getAllowedTargetStatuses`, `canProfileCreateEntity`, `canProfileEditEntity`, `canProfileDeleteEntity`, `canProfilePublishOrArchive`), JSONB helpers, and non-blocking `logAdminActivity` writer (`public.activity_logs`).

### B. Persian RTL Rich-Text Editor (Tiptap v3 + Structured JSON)
- `src/lib/richText.ts`: Strict whitelisted ProseMirror/Tiptap JSON sanitizer (`normalizeTiptapDoc`, `tiptapDocToJson`, `isSafeHref`, `isSafeImageSrc`, `extractPlainTextFromTiptap`, `estimateReadingMinutesFromTiptap`). Rejects `javascript:`, `data:`, `vbscript:`, unknown nodes, and unknown marks.
- `src/admin/components/cms/PersianRichTextEditor.tsx`: Tiptap v3 (`@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extension-link`, `@tiptap/extension-image`, `@tiptap/extension-text-align`, `@tiptap/extension-placeholder`, `@tiptap/extension-table`) configured for `dir="rtl"` with H2/H3, paragraph, bold, italic, underline, bullet/ordered lists, blockquote, text alignment, inline safe link panel, inline image insertion + `MediaPickerModal`, 3×3 table builder + row/column controls, undo/redo, and live Persian reading-time calculation.
- `src/admin/components/cms/RichTextPreview.tsx`: Safe React preview renderer (zero `dangerouslySetInnerHTML`) used inside Article & Blog preview modals.
- `src/components/content/TiptapJsonRenderer.astro`: Safe whitelisted Astro JSON renderer (zero `set:html`) prepared for Phase 7 public pages.

### C. Supabase-Backed CMS Managers (All Wired into `src/admin/AdminApp.tsx`)
1. **Legal Articles (`ArticlesManager.tsx`)**: Full CRUD on `legal_articles`, `article_tags`, `article_practice_areas`; search, status/category filters, pagination, cover picker, author/category/tags/practice-areas assignment, key takeaways, legal disclaimer, SEO, safe preview modal, draft/submit-for-review, and admin-only publish/archive/delete.
2. **Blog Posts (`BlogManager.tsx`)**: Full CRUD on `blog_posts` & `blog_tags`; categories, tags, authors, cover image, excerpt, publication date, SEO, safe preview modal, role-gated workflow.
3. **Categories & Tags (`TaxonomyManager.tsx`)**: Full CRUD on `categories` (`article`, `blog`, `video`, `shared`) and `tags` with sort order, descriptions, and admin-only delete.
4. **Practice Areas (`PracticeAreasManager.tsx`)**: Full CRUD on `practice_areas`, `lawyer_practice_areas`, and `article_practice_areas`, structured service/matter/approach/deliverable lists, editorial layout selection, cover image, linked FAQs overview, SEO, and role-gated workflow.
5. **Lawyers (`LawyersManager.tsx`)**: Full CRUD on `lawyers` & `lawyer_practice_areas` with portrait picker, rich-text biography (`full_bio` JSONB), education/experience/focus/memberships/languages, public contact fields, **admin-only `verified_credentials` toggle** (forced `false` for non-admins per Migration 005), and lawyer self-scoping (`profile_id = auth.uid()`).
6. **Pages, FAQs & Testimonials (`PagesAndBlocksManager.tsx`)**: Preserves the 14 canonical sidebar sections by organizing static pages (`pages`), FAQs (`faqs` with `sort_order` up/down reordering & practice-area linking), and Testimonial moderation (`testimonials` with `has_consent` + **admin-only `is_approved`** gate before publication) into clean Persian tabs inside «صفحات سایت».
7. **Site Settings (`SiteSettingsManager.tsx`)**: Admin-only singleton manager on `site_settings` covering Persian/English firm branding, logo picker, tagline, legal disclaimer, primary contact info, office hours, header & footer navigation link editors, social media URLs, SEO defaults, `comments_enabled`, and `prelaunch_mode`.
8. **Media Manager (`MediaManager.tsx` & `MediaPickerModal.tsx`)**: Supabase Storage manager for `public-media` (public preview + copy URL) and `private-documents` (admin/lawyer scoped, short-lived 60s `createSignedUrl`), MIME/size validation, progress feedback, inline Alt/Caption editing, and admin-only deletion removing both the Storage object and `media_metadata` row.

---

## 2. Security & Architectural Compliance

- **Zero Public Page Regressions:** All 42 public static Astro pages remain untouched with zero React hydration.
- **Zero Raw HTML Injection:** Verified zero uses of `dangerouslySetInnerHTML` across `src/admin/**` and zero uses of `set:html` in `TiptapJsonRenderer.astro`.
- **Zero Server Secret Exposure:** Verified zero references to `SUPABASE_SECRET_KEY`, `service_role`, or `src/lib/supabase/server.ts` inside `src/admin/**` and compiled `dist/`.
- **Migration 005 RLS Parity:** UI workflows mirror PostgreSQL RLS (only `admin` may publish/archive/delete, edit already published/archived rows, verify lawyer credentials, or approve testimonials; `reviewer` is read-only; `lawyer` is scoped to own records and own private documents). Database RLS remains the final authority.

---

## 3. Scope Boundaries & Live Testing Note

- Sections scheduled for later phases (`videos` → Phase 8 Mux pipeline, `comments` & `consultations` → Phase 9 Netlify Functions, `users`) intentionally remain on `SectionShellView`.
- Unit, security, TypeScript (`astro check`), static build (`npm run build`), and browser checks were executed locally without live Supabase credentials. End-to-end live database CRUD and Storage uploads require configuring `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env` against a Supabase project with Migrations `001`–`006` applied.
