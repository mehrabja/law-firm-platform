# Database Schema — Persian Law Firm Platform (Phase 4)

All database schema definitions live as ordered, idempotent SQL migrations under `supabase/migrations/`:

1. `20260401000001_extensions_enums_and_core_rbac.sql` — `pgcrypto`, `private` RBAC schema, domain enums, `profiles`, non-recursive role helpers, privilege-escalation trigger, `site_settings`, `media_metadata`, `pages`.
2. `20260401000002_cms_content_and_relations.sql` — Core CMS content tables, taxonomy & M:N join tables, operational tables (`consultation_requests`, `comments`, `activity_logs`), `private.current_lawyer_id()`, indexes, and `updated_at` triggers.
3. `20260401000003_rls_policies_and_public_views.sql` — Mandatory RLS on all 26 tables, granular RBAC policies, `anon` column restrictions, and 10 `WITH (security_invoker = true)` public views.
4. `20260401000004_storage_buckets_and_policies.sql` — `public-media` and `private-documents` storage buckets with MIME/size caps and `storage.objects` RLS policies.

---

## 1. Domain Enums

| Enum | Allowed Values | Purpose |
| :--- | :--- | :--- |
| `public.app_role` | `admin`, `editor`, `lawyer`, `reviewer` | Staff RBAC roles stored in `public.profiles` |
| `public.publication_status` | `draft`, `in_review`, `published`, `archived` | Editorial publishing lifecycle |
| `public.consultation_status` | `new`, `reviewing`, `contacted`, `completed`, `archived` | Private intake triage workflow |
| `public.comment_status` | `pending`, `approved`, `rejected`, `spam` | Visitor comment moderation (never auto-published) |
| `public.comment_target_type` | `article`, `blog`, `video` | Polymorphic moderated comment target |
| `public.video_processing_status` | `draft`, `uploading`, `processing`, `ready`, `errored` | Mux video pipeline state (Phase 8) |
| `public.category_scope` | `article`, `blog`, `video`, `shared` | Content taxonomy scoping |
| `public.media_visibility` | `public`, `private` | Storage bucket visibility parity check |
| `public.editorial_layout_type` | `split`, `monograph`, `band` | Practice area editorial presentation layout |

---

## 2. Core 20 Tables

| # | Table | Primary Key | Key Constraints & Design Notes |
| :---: | :--- | :--- | :--- |
| 1 | `public.profiles` | `uuid` (FK `auth.users.id`) | Authoritative RBAC (`role`, `is_active`). Defaults to inactive `reviewer`. Anti-escalation trigger blocks self-promotion. |
| 2 | `public.site_settings` | `text` (`id = 'default'`) | Enforced singleton row for firm identity, contact placeholders, `prelaunch_mode`, `comments_enabled`, and publish debounce timestamp. |
| 3 | `public.pages` | `uuid` | Editable CMS pages (`slug` unique regex-checked, `hero_section jsonb`, `sections jsonb`, SEO metadata, `is_demo`). |
| 4 | `public.practice_areas` | `uuid` | Ordered legal specialties with structured JSONB arrays (`scope_of_services`, `matters_handled`, `firm_approach`, `key_deliverables`). |
| 5 | `public.lawyers` | `uuid` | Public counsel profiles with optional unique `profile_id` link to `profiles` and `verified_credentials` flag. |
| 6 | `public.legal_articles` | `uuid` | Long-form legal publications storing structured ProseMirror/Tiptap JSONB in `body_json` (never unsanitized HTML). |
| 7 | `public.blog_posts` | `uuid` | Shorter firm commentary and legal updates storing structured JSONB in `body_json`. |
| 8 | `public.educational_videos` | `uuid` | Mux-ready streaming records (`mux_upload_id`, `mux_asset_id`, `mux_playback_id`, `processing_status`, `last_mux_event_id`). |
| 9 | `public.categories` | `uuid` | Scoped Persian categories with unique slugs and `sort_order`. |
| 10 | `public.tags` | `uuid` | Reusable Persian tags with unique slugs. |
| 11 | `public.article_tags` | `(article_id, tag_id)` | M:N relationship between `legal_articles` and `tags`. |
| 12 | `public.blog_tags` | `(blog_post_id, tag_id)` | M:N relationship between `blog_posts` and `tags`. |
| 13 | `public.faqs` | `uuid` | Grouped Q&A items optionally linked to `practice_areas`. |
| 14 | `public.testimonials` | `uuid` | Client quotes requiring `status = 'published' AND is_approved = true AND has_consent = true` for public read. |
| 15 | `public.case_studies` | `uuid` | Anonymized legal outcomes requiring `status = 'published' AND verified_by_firm = true` for public read. |
| 16 | `public.offices` | `uuid` | Firm offices with structured `services_available jsonb` and appointment guidance. |
| 17 | `public.consultation_requests` | `uuid` | **Strictly private** client intake (`privacy_consent = true` check, `assigned_lawyer_id`, `internal_notes`, `ip_hash`). Zero `anon` access. |
| 18 | `public.comments` | `uuid` | Optional moderated visitor comments (disabled by default via `site_settings.comments_enabled`). `author_email` revoked from `anon`. |
| 19 | `public.activity_logs` | `uuid` | Append-only staff audit log (`actor_profile_id`, `action`, `entity_type`, `entity_id`, `metadata jsonb`). Immutable via RLS. |
| 20 | `public.media_metadata` | `uuid` | Tracks all uploaded Supabase Storage files (`public-media` vs. `private-documents`) with bucket/visibility parity constraint. |

---

## 3. Supporting Relationship Join Tables (6 Tables)

To cleanly model the editorial cross-links used across the Astro public site:

- `public.article_categories` (`article_id`, `category_id`)
- `public.blog_categories` (`blog_post_id`, `category_id`)
- `public.lawyer_practice_areas` (`lawyer_id`, `practice_area_id`)
- `public.article_practice_areas` (`article_id`, `practice_area_id`)
- `public.video_practice_areas` (`video_id`, `practice_area_id`)
- `public.video_related_articles` (`video_id`, `article_id`)

---

## 4. Safe Public Read Views (`WITH (security_invoker = true)`)

All 10 views project strictly non-sensitive public columns and run with `security_invoker = true` so PostgreSQL evaluates underlying table RLS using the caller's role:

- `public.public_site_settings`
- `public.public_practice_areas`
- `public.public_lawyers`
- `public.public_legal_articles`
- `public.public_blog_posts`
- `public.public_educational_videos`
- `public.public_testimonials`
- `public.public_case_studies`
- `public.public_comments` (strips `author_email` and moderation metadata)
- `public.public_offices`

---

## 5. `is_demo` Production Isolation Convention

Every publishable content table includes `is_demo boolean NOT NULL DEFAULT false`.
- Development/staging fixtures in `supabase/seed.sql` set `is_demo = true`.
- Production Astro SSG queries in Phase 7 will filter `WHERE is_demo = false` so demo placeholders can never appear on the live law firm site.
