# Database Schema — Persian Law Firm Platform (Phases 4, 4.1, 4.1.1 & 7 remediation)

All database schema definitions live as ordered, forward-only SQL migrations under `supabase/migrations/`:

1. `20260401000001_extensions_enums_and_core_rbac.sql` — `pgcrypto`, `private` RBAC schema, domain enums, `profiles`, non-recursive role helpers, privilege-escalation trigger, `site_settings`, `media_metadata`, `pages`.
2. `20260401000002_cms_content_and_relations.sql` — Core CMS content tables, taxonomy & M:N join tables, operational tables (`consultation_requests`, `comments`, `activity_logs`), `private.current_lawyer_id()`, indexes, and `updated_at` triggers.
3. `20260401000003_rls_policies_and_public_views.sql` — Baseline RLS enablement on all 26 tables, baseline policies, and initial public views.
4. `20260401000004_storage_buckets_and_policies.sql` — `public-media` and `private-documents` storage buckets with MIME/size caps and baseline `storage.objects` RLS policies.
5. `20261203000005_phase4_security_hardening.sql` — **Phase 4.1 forward-only security hardening**: admin-only publishing/archiving, read-only reviewer scope, `status = 'published' AND is_demo = false` across all public content tables/joins/views, and least-privilege `anon` column-level grants.
6. `20261203000006_phase4_storage_owner_id_fix.sql` — **Phase 4.1.1 forward-only Storage ownership fix**: replaces deprecated `storage.objects.owner` with `owner_id = (SELECT auth.uid()::text)` on `private-documents` `SELECT` and `INSERT` policies.
7. `20261212000007_public_rate_limit_windows.sql` — **Atomic public endpoint rate limiting**: adds a private-by-privilege sliding-window bucket table that stores only salted IP fingerprints, and a `SECURITY DEFINER` RPC with row locking; `EXECUTE` is granted only to `service_role`.
8. `20261212000008_mux_webhook_digest_idempotency.sql` — **Mux webhook replay protection**: adds a separate internal `last_mux_event_digest` for signed events without a Mux event ID; it remains excluded from the anonymous column grants and public video view.
9. `20261212000009_profiles_privilege_guard_invoker.sql` — **Profile privilege-escalation guard hardening**: switches `private.prevent_profile_privilege_escalation()` to `SECURITY INVOKER` so the trigger evaluates the invoking role.
10. `20261213000010_educational_videos_digest_column_privileges.sql` — **Mux internal digest column privilege guard**: keeps the internal replay digest inaccessible to authenticated editors while preserving safe column reads.
11. `20261225022023_allow_persian_cms_slugs.sql` — aligns the database slug checks with the CMS Persian/Arabic Unicode validator for ten CMS tables.
12. `20261225024027_supabase_audit_hardening.sql` — adds supporting indexes for 26 foreign keys, splits six redundant `FOR ALL` relation policies into command-specific write policies, and adds a service-role-only atomic rebuild cooldown independent of `site_settings`.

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
| 1 | `public.profiles` | `uuid` (FK `auth.users.id`) | Authoritative RBAC (`role`, `is_active`). Defaults to inactive `reviewer`. Anti-escalation trigger blocks self-promotion and admin self-demotion/self-deactivation. |
| 2 | `public.site_settings` | `text` (`id = 'default'`) | Enforced singleton row for firm identity, contact placeholders, `prelaunch_mode`, `comments_enabled`, and publish debounce timestamp (`updated_by` and `last_publish_triggered_at` hidden from `anon`). |
| 3 | `public.pages` | `uuid` | Editable CMS pages (`slug` unique regex-checked, `hero_section jsonb`, `sections jsonb`, SEO metadata, `is_demo`). |
| 4 | `public.practice_areas` | `uuid` | Ordered legal specialties with structured JSONB arrays (`scope_of_services`, `matters_handled`, `firm_approach`, `key_deliverables`). |
| 5 | `public.lawyers` | `uuid` | Public counsel profiles with optional unique `profile_id` link (hidden from `anon`) and `verified_credentials` flag (admin-controlled). |
| 6 | `public.legal_articles` | `uuid` | Long-form legal publications storing structured ProseMirror/Tiptap JSONB in `body_json` (never unsanitized HTML). |
| 7 | `public.blog_posts` | `uuid` | Shorter firm commentary and legal updates storing structured JSONB in `body_json`. |
| 8 | `public.educational_videos` | `uuid` | Mux-ready streaming records (`mux_upload_id`, `mux_asset_id`, `last_mux_event_id`, `last_mux_event_digest` hidden from `anon`; `mux_playback_id` public when published & non-demo). |
| 9 | `public.categories` | `uuid` | Scoped Persian categories with unique slugs, `sort_order`, and `is_demo`. |
| 10 | `public.tags` | `uuid` | Reusable Persian tags with unique slugs and `is_demo`. |
| 11 | `public.article_tags` | `(article_id, tag_id)` | M:N relationship between `legal_articles` and `tags` (public only when both sides are published/non-demo). |
| 12 | `public.blog_tags` | `(blog_post_id, tag_id)` | M:N relationship between `blog_posts` and `tags` (public only when both sides are published/non-demo). |
| 13 | `public.faqs` | `uuid` | Grouped Q&A items optionally linked to `practice_areas`. |
| 14 | `public.testimonials` | `uuid` | Client quotes requiring `status = 'published' AND is_approved = true AND has_consent = true AND is_demo = false` for public read. |
| 15 | `public.case_studies` | `uuid` | Anonymized legal outcomes requiring `status = 'published' AND verified_by_firm = true AND is_demo = false` for public read. |
| 16 | `public.offices` | `uuid` | Firm offices with structured `services_available jsonb` and appointment guidance. |
| 17 | `public.consultation_requests` | `uuid` | **Strictly private** client intake (`privacy_consent = true` check, `assigned_lawyer_id`, `internal_notes`, `ip_hash`). Zero `anon` access. |
| 18 | `public.comments` | `uuid` | Optional moderated visitor comments (disabled by default). Public read requires `status = 'approved'` AND a published non-demo target entity; `author_email` revoked from `anon`. |
| 19 | `public.activity_logs` | `uuid` | Append-only staff audit log (`actor_profile_id`, `action`, `entity_type`, `entity_id`, `metadata jsonb`). Immutable via RLS. |
| 20 | `public.media_metadata` | `uuid` | Tracks all uploaded Supabase Storage files (`public-media` vs. `private-documents`); `uploaded_by` hidden from `anon`; public read requires `is_demo = false`. |

---

## 3. Supporting Relationship Join Tables (6 Tables)

All 6 supporting join tables validate **both** parent records (`status = 'published' AND is_demo = false`, or `is_demo = false` for `categories`/`tags`) before exposing rows to `anon`:

- `public.article_categories` (`article_id`, `category_id`)
- `public.blog_categories` (`blog_post_id`, `category_id`)
- `public.lawyer_practice_areas` (`lawyer_id`, `practice_area_id`)
- `public.article_practice_areas` (`article_id`, `practice_area_id`)
- `public.video_practice_areas` (`video_id`, `practice_area_id`)
- `public.video_related_articles` (`video_id`, `article_id`)

---

## 4. Safe Public Read Views (`WITH (security_invoker = true)`)

There are **11 public content views** (each running with `security_invoker = true` and enforcing publication and non-demo filters, plus approval/verification/target checks where applicable) plus **1 singleton configuration view** (`public_site_settings`, also `WITH (security_invoker = true)`, which has no publication or demo columns):

### Public Configuration View (1)
- `public.public_site_settings`

### Public Content Views with Publication/Demo Filters (11)
- `public.public_pages`
- `public.public_practice_areas`
- `public.public_lawyers`
- `public.public_legal_articles`
- `public.public_blog_posts`
- `public.public_educational_videos`
- `public.public_faqs`
- `public.public_testimonials`
- `public.public_case_studies`
- `public.public_comments` (strips `author_email` and moderation metadata; validates published non-demo target)
- `public.public_offices`

---

## 5. Public Non-Demo Enforcement (`is_demo = false`)

- Every publishable content, taxonomy, and media table carries `is_demo boolean NOT NULL DEFAULT false`.
- Development/staging fixtures in `supabase/seed.sql` set `is_demo = true`.
- As of Migration 005 (`20261203000005_phase4_security_hardening.sql`), PostgreSQL RLS and all `public_*` views enforce `is_demo = false` directly at the database layer — demo fixtures can **never** appear publicly even if marked `status = 'published'`.


## 6. Public Endpoint Rate Limiting (Migration 007)

Migration `20261212000007_public_rate_limit_windows.sql` adds:

- `public.public_rate_limit_windows`: stores a scope (`consultation` or `comment`), a 32-character HMAC fingerprint of the visitor IP, timestamps for the current rolling window, and the last update time. Raw IP addresses are never stored.
- `public.consume_public_rate_limit(...)`: a `SECURITY DEFINER` PostgreSQL function with an empty `search_path`. It locks the scope/fingerprint row using `FOR UPDATE`, filters timestamps outside the configured window, and atomically decides whether to consume a request.
- Table access is revoked from `PUBLIC`, `anon`, `authenticated`, and `service_role`; the function's `EXECUTE` privilege is granted only to `service_role`. The function performs the table operation as its owner.
- Old fingerprint buckets are opportunistically removed in bounded batches after 30 days. The function accepts a maximum of 1–50 requests and a window from 1–7200 seconds.

The consultation endpoint uses `CONSULTATION_RATE_LIMIT_MAX` and `CONSULTATION_RATE_LIMIT_WINDOW_MINUTES` (defaults: 5 and 15). The optional comments endpoint uses 5 requests per 15 minutes. A database/RPC failure is fail-closed (HTTP 503); exhausted windows return HTTP 429.


## 7. Mux Webhook Deduplication (Migration 008)

Migration `20261212000008_mux_webhook_digest_idempotency.sql` separates replay markers for Mux webhooks:

- `last_mux_event_id` stores the actual Mux event ID when present.
- `last_mux_event_digest` stores the SHA-256 digest of the exact signed request body only when the event ID is absent.
- An ID-less delivery no longer overwrites a previously stored real event ID; both replay markers can be checked independently.
- The digest column is excluded from `public_educational_videos` and anonymous SELECT privileges. Apply and verify this migration on Development/Staging before enabling the webhook against that database.
