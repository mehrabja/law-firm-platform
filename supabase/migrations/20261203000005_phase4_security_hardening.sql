-- =============================================================================
-- Migration 005: Phase 4.1 Security Hardening & RLS Corrections (Forward-Only)
-- Project: Persian Law Firm Platform
--
-- Scope of corrections applied cleanly on top of Migrations 001..004:
--   1. Prevent publishing/archiving privilege escalation:
--      - Only active `admin` may publish, archive, delete, or edit published/archived rows.
--      - `editor` may INSERT and UPDATE ONLY `draft` and `in_review` records (and cannot
--        set `verified_credentials`, `is_approved`, or `verified_by_firm`).
--      - `lawyer` may INSERT and UPDATE ONLY their own eligible `draft`/`in_review` rows.
--      - `reviewer` has read-only access to review-eligible (`in_review` / `published`)
--        content with ZERO direct INSERT/UPDATE/DELETE privileges. Future reviewer
--        approval workflows must use a narrowly scoped server-side endpoint or RPC.
--   2. Enforce `status = 'published' AND is_demo = false` across ALL public RLS policies,
--      ALL public M:N join tables (validating BOTH parent sides), and ALL `public_*` views.
--   3. Apply least-privilege `anon` column-level grants on every public table so direct
--      PostgREST queries cannot read internal editorial metadata (`created_by`,
--      `reviewed_by`, `reviewed_at`, `author_profile_id`, `profile_id`, `approved_by`,
--      `approved_at`, `uploaded_by`, `updated_by`, `last_publish_triggered_at`,
--      `author_email`, `mux_upload_id`, `mux_asset_id`, `last_mux_event_id`) while all
--      `WITH (security_invoker = true)` views continue to operate cleanly under `anon`.
-- =============================================================================

-- =============================================================================
-- PART 1: Harden Publishing & Moderation RLS Policies Across All Content Tables
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1.1 public.pages
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "pages_select_published_anon" ON public.pages;
DROP POLICY IF EXISTS "pages_select_staff" ON public.pages;
DROP POLICY IF EXISTS "pages_insert_admin_editor" ON public.pages;
DROP POLICY IF EXISTS "pages_update_admin_editor_reviewer" ON public.pages;
DROP POLICY IF EXISTS "pages_update_admin_editor" ON public.pages;

CREATE POLICY "pages_select_published_anon"
  ON public.pages
  FOR SELECT
  TO anon
  USING (status = 'published' AND is_demo = false);

CREATE POLICY "pages_select_staff"
  ON public.pages
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_any_role(ARRAY['admin', 'editor', 'lawyer']::public.app_role[]))
    OR (
      (SELECT private.has_any_role(ARRAY['reviewer']::public.app_role[]))
      AND status IN ('in_review', 'published')
    )
  );

CREATE POLICY "pages_insert_admin_editor"
  ON public.pages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND status IN ('draft', 'in_review')
    )
  );

CREATE POLICY "pages_update_admin_editor"
  ON public.pages
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND status IN ('draft', 'in_review')
    )
  )
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND status IN ('draft', 'in_review')
    )
  );

-- -----------------------------------------------------------------------------
-- 1.2 public.practice_areas
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "practice_areas_select_published_anon" ON public.practice_areas;
DROP POLICY IF EXISTS "practice_areas_select_staff" ON public.practice_areas;
DROP POLICY IF EXISTS "practice_areas_insert_admin_editor" ON public.practice_areas;
DROP POLICY IF EXISTS "practice_areas_update_admin_editor_reviewer" ON public.practice_areas;
DROP POLICY IF EXISTS "practice_areas_update_admin_editor" ON public.practice_areas;

CREATE POLICY "practice_areas_select_published_anon"
  ON public.practice_areas
  FOR SELECT
  TO anon
  USING (status = 'published' AND is_demo = false);

CREATE POLICY "practice_areas_select_staff"
  ON public.practice_areas
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_any_role(ARRAY['admin', 'editor', 'lawyer']::public.app_role[]))
    OR (
      (SELECT private.has_any_role(ARRAY['reviewer']::public.app_role[]))
      AND status IN ('in_review', 'published')
    )
  );

CREATE POLICY "practice_areas_insert_admin_editor"
  ON public.practice_areas
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND status IN ('draft', 'in_review')
    )
  );

CREATE POLICY "practice_areas_update_admin_editor"
  ON public.practice_areas
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND status IN ('draft', 'in_review')
    )
  )
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND status IN ('draft', 'in_review')
    )
  );

-- -----------------------------------------------------------------------------
-- 1.3 public.lawyers
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "lawyers_select_published_anon" ON public.lawyers;
DROP POLICY IF EXISTS "lawyers_select_staff" ON public.lawyers;
DROP POLICY IF EXISTS "lawyers_insert_admin_editor" ON public.lawyers;
DROP POLICY IF EXISTS "lawyers_update_admin_editor_or_own_lawyer" ON public.lawyers;

CREATE POLICY "lawyers_select_published_anon"
  ON public.lawyers
  FOR SELECT
  TO anon
  USING (status = 'published' AND is_demo = false);

CREATE POLICY "lawyers_select_staff"
  ON public.lawyers
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_any_role(ARRAY['admin', 'editor', 'lawyer']::public.app_role[]))
    OR (
      (SELECT private.has_any_role(ARRAY['reviewer']::public.app_role[]))
      AND status IN ('in_review', 'published')
    )
  );

CREATE POLICY "lawyers_insert_admin_editor"
  ON public.lawyers
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND status IN ('draft', 'in_review')
      AND verified_credentials = false
    )
  );

CREATE POLICY "lawyers_update_admin_editor_or_own_lawyer"
  ON public.lawyers
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND status IN ('draft', 'in_review')
    )
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND profile_id = (SELECT auth.uid())
      AND status IN ('draft', 'in_review')
    )
  )
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND status IN ('draft', 'in_review')
      AND verified_credentials = false
    )
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND profile_id = (SELECT auth.uid())
      AND status IN ('draft', 'in_review')
      AND verified_credentials = false
    )
  );

-- -----------------------------------------------------------------------------
-- 1.4 public.legal_articles
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "legal_articles_select_published_anon" ON public.legal_articles;
DROP POLICY IF EXISTS "legal_articles_select_staff" ON public.legal_articles;
DROP POLICY IF EXISTS "legal_articles_insert_staff" ON public.legal_articles;
DROP POLICY IF EXISTS "legal_articles_update_staff" ON public.legal_articles;

CREATE POLICY "legal_articles_select_published_anon"
  ON public.legal_articles
  FOR SELECT
  TO anon
  USING (status = 'published' AND is_demo = false);

CREATE POLICY "legal_articles_select_staff"
  ON public.legal_articles
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_any_role(ARRAY['admin', 'editor', 'lawyer']::public.app_role[]))
    OR (
      (SELECT private.has_any_role(ARRAY['reviewer']::public.app_role[]))
      AND status IN ('in_review', 'published')
    )
  );

CREATE POLICY "legal_articles_insert_staff"
  ON public.legal_articles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND status IN ('draft', 'in_review')
    )
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND created_by = (SELECT auth.uid())
      AND (author_lawyer_id IS NULL OR author_lawyer_id = (SELECT private.current_lawyer_id()))
      AND status IN ('draft', 'in_review')
    )
  );

CREATE POLICY "legal_articles_update_staff"
  ON public.legal_articles
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND status IN ('draft', 'in_review')
    )
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND (created_by = (SELECT auth.uid()) OR author_lawyer_id = (SELECT private.current_lawyer_id()))
      AND status IN ('draft', 'in_review')
    )
  )
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND status IN ('draft', 'in_review')
    )
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND (created_by = (SELECT auth.uid()) OR author_lawyer_id = (SELECT private.current_lawyer_id()))
      AND status IN ('draft', 'in_review')
    )
  );

-- -----------------------------------------------------------------------------
-- 1.5 public.blog_posts
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "blog_posts_select_published_anon" ON public.blog_posts;
DROP POLICY IF EXISTS "blog_posts_select_staff" ON public.blog_posts;
DROP POLICY IF EXISTS "blog_posts_insert_staff" ON public.blog_posts;
DROP POLICY IF EXISTS "blog_posts_update_staff" ON public.blog_posts;

CREATE POLICY "blog_posts_select_published_anon"
  ON public.blog_posts
  FOR SELECT
  TO anon
  USING (status = 'published' AND is_demo = false);

CREATE POLICY "blog_posts_select_staff"
  ON public.blog_posts
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_any_role(ARRAY['admin', 'editor', 'lawyer']::public.app_role[]))
    OR (
      (SELECT private.has_any_role(ARRAY['reviewer']::public.app_role[]))
      AND status IN ('in_review', 'published')
    )
  );

CREATE POLICY "blog_posts_insert_staff"
  ON public.blog_posts
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND status IN ('draft', 'in_review')
    )
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND created_by = (SELECT auth.uid())
      AND (author_lawyer_id IS NULL OR author_lawyer_id = (SELECT private.current_lawyer_id()))
      AND status IN ('draft', 'in_review')
    )
  );

CREATE POLICY "blog_posts_update_staff"
  ON public.blog_posts
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND status IN ('draft', 'in_review')
    )
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND (created_by = (SELECT auth.uid()) OR author_lawyer_id = (SELECT private.current_lawyer_id()))
      AND status IN ('draft', 'in_review')
    )
  )
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND status IN ('draft', 'in_review')
    )
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND (created_by = (SELECT auth.uid()) OR author_lawyer_id = (SELECT private.current_lawyer_id()))
      AND status IN ('draft', 'in_review')
    )
  );

-- -----------------------------------------------------------------------------
-- 1.6 public.educational_videos
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "educational_videos_select_published_anon" ON public.educational_videos;
DROP POLICY IF EXISTS "educational_videos_select_staff" ON public.educational_videos;
DROP POLICY IF EXISTS "educational_videos_insert_staff" ON public.educational_videos;
DROP POLICY IF EXISTS "educational_videos_update_staff" ON public.educational_videos;

CREATE POLICY "educational_videos_select_published_anon"
  ON public.educational_videos
  FOR SELECT
  TO anon
  USING (status = 'published' AND is_demo = false);

CREATE POLICY "educational_videos_select_staff"
  ON public.educational_videos
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_any_role(ARRAY['admin', 'editor', 'lawyer']::public.app_role[]))
    OR (
      (SELECT private.has_any_role(ARRAY['reviewer']::public.app_role[]))
      AND status IN ('in_review', 'published')
    )
  );

CREATE POLICY "educational_videos_insert_staff"
  ON public.educational_videos
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND status IN ('draft', 'in_review')
    )
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND created_by = (SELECT auth.uid())
      AND (presenter_lawyer_id IS NULL OR presenter_lawyer_id = (SELECT private.current_lawyer_id()))
      AND status IN ('draft', 'in_review')
    )
  );

CREATE POLICY "educational_videos_update_staff"
  ON public.educational_videos
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND status IN ('draft', 'in_review')
    )
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND (created_by = (SELECT auth.uid()) OR presenter_lawyer_id = (SELECT private.current_lawyer_id()))
      AND status IN ('draft', 'in_review')
    )
  )
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND status IN ('draft', 'in_review')
    )
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND (created_by = (SELECT auth.uid()) OR presenter_lawyer_id = (SELECT private.current_lawyer_id()))
      AND status IN ('draft', 'in_review')
    )
  );

-- -----------------------------------------------------------------------------
-- 1.7 public.faqs
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "faqs_select_published_anon" ON public.faqs;
DROP POLICY IF EXISTS "faqs_select_staff" ON public.faqs;
DROP POLICY IF EXISTS "faqs_insert_admin_editor" ON public.faqs;
DROP POLICY IF EXISTS "faqs_update_admin_editor_reviewer" ON public.faqs;
DROP POLICY IF EXISTS "faqs_update_admin_editor" ON public.faqs;

CREATE POLICY "faqs_select_published_anon"
  ON public.faqs
  FOR SELECT
  TO anon
  USING (status = 'published' AND is_demo = false);

CREATE POLICY "faqs_select_staff"
  ON public.faqs
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_any_role(ARRAY['admin', 'editor', 'lawyer']::public.app_role[]))
    OR (
      (SELECT private.has_any_role(ARRAY['reviewer']::public.app_role[]))
      AND status IN ('in_review', 'published')
    )
  );

CREATE POLICY "faqs_insert_admin_editor"
  ON public.faqs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND status IN ('draft', 'in_review')
    )
  );

CREATE POLICY "faqs_update_admin_editor"
  ON public.faqs
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND status IN ('draft', 'in_review')
    )
  )
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND status IN ('draft', 'in_review')
    )
  );

-- -----------------------------------------------------------------------------
-- 1.8 public.testimonials
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "testimonials_select_approved_anon" ON public.testimonials;
DROP POLICY IF EXISTS "testimonials_select_staff" ON public.testimonials;
DROP POLICY IF EXISTS "testimonials_insert_admin_editor" ON public.testimonials;
DROP POLICY IF EXISTS "testimonials_update_admin_reviewer" ON public.testimonials;
DROP POLICY IF EXISTS "testimonials_update_admin_editor" ON public.testimonials;

CREATE POLICY "testimonials_select_approved_anon"
  ON public.testimonials
  FOR SELECT
  TO anon
  USING (
    status = 'published'
    AND is_approved = true
    AND has_consent = true
    AND is_demo = false
  );

CREATE POLICY "testimonials_select_staff"
  ON public.testimonials
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_any_role(ARRAY['admin', 'editor', 'lawyer']::public.app_role[]))
    OR (
      (SELECT private.has_any_role(ARRAY['reviewer']::public.app_role[]))
      AND status IN ('in_review', 'published')
    )
  );

CREATE POLICY "testimonials_insert_admin_editor"
  ON public.testimonials
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND is_approved = false
      AND status IN ('draft', 'in_review')
    )
  );

CREATE POLICY "testimonials_update_admin_editor"
  ON public.testimonials
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND is_approved = false
      AND status IN ('draft', 'in_review')
    )
  )
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND is_approved = false
      AND status IN ('draft', 'in_review')
    )
  );

-- -----------------------------------------------------------------------------
-- 1.9 public.case_studies
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "case_studies_select_verified_anon" ON public.case_studies;
DROP POLICY IF EXISTS "case_studies_select_staff" ON public.case_studies;
DROP POLICY IF EXISTS "case_studies_insert_admin_editor" ON public.case_studies;
DROP POLICY IF EXISTS "case_studies_update_admin_editor_reviewer" ON public.case_studies;
DROP POLICY IF EXISTS "case_studies_update_admin_editor" ON public.case_studies;

CREATE POLICY "case_studies_select_verified_anon"
  ON public.case_studies
  FOR SELECT
  TO anon
  USING (
    status = 'published'
    AND verified_by_firm = true
    AND is_demo = false
  );

CREATE POLICY "case_studies_select_staff"
  ON public.case_studies
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_any_role(ARRAY['admin', 'editor', 'lawyer']::public.app_role[]))
    OR (
      (SELECT private.has_any_role(ARRAY['reviewer']::public.app_role[]))
      AND status IN ('in_review', 'published')
    )
  );

CREATE POLICY "case_studies_insert_admin_editor"
  ON public.case_studies
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND verified_by_firm = false
      AND status IN ('draft', 'in_review')
    )
  );

CREATE POLICY "case_studies_update_admin_editor"
  ON public.case_studies
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND verified_by_firm = false
      AND status IN ('draft', 'in_review')
    )
  )
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND verified_by_firm = false
      AND status IN ('draft', 'in_review')
    )
  );

-- -----------------------------------------------------------------------------
-- 1.10 public.offices
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "offices_select_published_anon" ON public.offices;
DROP POLICY IF EXISTS "offices_select_staff" ON public.offices;
DROP POLICY IF EXISTS "offices_insert_admin_editor" ON public.offices;
DROP POLICY IF EXISTS "offices_update_admin_editor" ON public.offices;

CREATE POLICY "offices_select_published_anon"
  ON public.offices
  FOR SELECT
  TO anon
  USING (status = 'published' AND is_demo = false);

CREATE POLICY "offices_select_staff"
  ON public.offices
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_any_role(ARRAY['admin', 'editor', 'lawyer']::public.app_role[]))
    OR (
      (SELECT private.has_any_role(ARRAY['reviewer']::public.app_role[]))
      AND status IN ('in_review', 'published')
    )
  );

CREATE POLICY "offices_insert_admin_editor"
  ON public.offices
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND status IN ('draft', 'in_review')
    )
  );

CREATE POLICY "offices_update_admin_editor"
  ON public.offices
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND status IN ('draft', 'in_review')
    )
  )
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND status IN ('draft', 'in_review')
    )
  );

-- -----------------------------------------------------------------------------
-- 1.11 public.comments (Remove direct reviewer UPDATE shortcut; verify non-demo parent)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "comments_select_approved_anon" ON public.comments;
DROP POLICY IF EXISTS "comments_update_admin_reviewer" ON public.comments;
DROP POLICY IF EXISTS "comments_update_admin_only" ON public.comments;

CREATE POLICY "comments_select_approved_anon"
  ON public.comments
  FOR SELECT
  TO anon
  USING (
    status = 'approved'
    AND (
      (
        target_type = 'article'
        AND EXISTS (
          SELECT 1 FROM public.legal_articles AS a
          WHERE a.id = target_id AND a.status = 'published' AND a.is_demo = false
        )
      )
      OR (
        target_type = 'blog'
        AND EXISTS (
          SELECT 1 FROM public.blog_posts AS b
          WHERE b.id = target_id AND b.status = 'published' AND b.is_demo = false
        )
      )
      OR (
        target_type = 'video'
        AND EXISTS (
          SELECT 1 FROM public.educational_videos AS v
          WHERE v.id = target_id AND v.status = 'published' AND v.is_demo = false
        )
      )
    )
  );

-- Direct comment status mutations are admin-only; future reviewer moderation
-- must run through a narrowly scoped server-side endpoint or validated RPC.
CREATE POLICY "comments_update_admin_only"
  ON public.comments
  FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

-- =============================================================================
-- PART 2: Prevent Demo Content From Appearing Publicly (Taxonomies, Media & Joins)
-- =============================================================================

-- categories
DROP POLICY IF EXISTS "categories_select_public" ON public.categories;
CREATE POLICY "categories_select_public"
  ON public.categories
  FOR SELECT
  TO anon
  USING (is_demo = false);

-- tags
DROP POLICY IF EXISTS "tags_select_public" ON public.tags;
CREATE POLICY "tags_select_public"
  ON public.tags
  FOR SELECT
  TO anon
  USING (is_demo = false);

-- media_metadata
DROP POLICY IF EXISTS "media_metadata_select_public_anon" ON public.media_metadata;
CREATE POLICY "media_metadata_select_public_anon"
  ON public.media_metadata
  FOR SELECT
  TO anon
  USING (
    bucket_id = 'public-media'
    AND visibility = 'public'
    AND is_demo = false
  );

-- article_tags (validate BOTH legal_articles and tags)
DROP POLICY IF EXISTS "article_tags_select_published_anon" ON public.article_tags;
DROP POLICY IF EXISTS "article_tags_insert_staff" ON public.article_tags;
DROP POLICY IF EXISTS "article_tags_delete_staff" ON public.article_tags;

CREATE POLICY "article_tags_select_published_anon"
  ON public.article_tags
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.legal_articles AS a
      WHERE a.id = article_id AND a.status = 'published' AND a.is_demo = false
    )
    AND EXISTS (
      SELECT 1 FROM public.tags AS t
      WHERE t.id = tag_id AND t.is_demo = false
    )
  );

CREATE POLICY "article_tags_insert_staff"
  ON public.article_tags
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND EXISTS (
        SELECT 1 FROM public.legal_articles AS a
        WHERE a.id = article_id AND a.status IN ('draft', 'in_review')
      )
    )
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND EXISTS (
        SELECT 1 FROM public.legal_articles AS a
        WHERE a.id = article_id
          AND (a.created_by = (SELECT auth.uid()) OR a.author_lawyer_id = (SELECT private.current_lawyer_id()))
          AND a.status IN ('draft', 'in_review')
      )
    )
  );

CREATE POLICY "article_tags_delete_staff"
  ON public.article_tags
  FOR DELETE
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND EXISTS (
        SELECT 1 FROM public.legal_articles AS a
        WHERE a.id = article_id AND a.status IN ('draft', 'in_review')
      )
    )
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND EXISTS (
        SELECT 1 FROM public.legal_articles AS a
        WHERE a.id = article_id
          AND (a.created_by = (SELECT auth.uid()) OR a.author_lawyer_id = (SELECT private.current_lawyer_id()))
          AND a.status IN ('draft', 'in_review')
      )
    )
  );

-- blog_tags (validate BOTH blog_posts and tags)
DROP POLICY IF EXISTS "blog_tags_select_published_anon" ON public.blog_tags;
DROP POLICY IF EXISTS "blog_tags_insert_staff" ON public.blog_tags;
DROP POLICY IF EXISTS "blog_tags_delete_staff" ON public.blog_tags;

CREATE POLICY "blog_tags_select_published_anon"
  ON public.blog_tags
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.blog_posts AS b
      WHERE b.id = blog_post_id AND b.status = 'published' AND b.is_demo = false
    )
    AND EXISTS (
      SELECT 1 FROM public.tags AS t
      WHERE t.id = tag_id AND t.is_demo = false
    )
  );

CREATE POLICY "blog_tags_insert_staff"
  ON public.blog_tags
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND EXISTS (
        SELECT 1 FROM public.blog_posts AS b
        WHERE b.id = blog_post_id AND b.status IN ('draft', 'in_review')
      )
    )
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND EXISTS (
        SELECT 1 FROM public.blog_posts AS b
        WHERE b.id = blog_post_id
          AND (b.created_by = (SELECT auth.uid()) OR b.author_lawyer_id = (SELECT private.current_lawyer_id()))
          AND b.status IN ('draft', 'in_review')
      )
    )
  );

CREATE POLICY "blog_tags_delete_staff"
  ON public.blog_tags
  FOR DELETE
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND EXISTS (
        SELECT 1 FROM public.blog_posts AS b
        WHERE b.id = blog_post_id AND b.status IN ('draft', 'in_review')
      )
    )
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND EXISTS (
        SELECT 1 FROM public.blog_posts AS b
        WHERE b.id = blog_post_id
          AND (b.created_by = (SELECT auth.uid()) OR b.author_lawyer_id = (SELECT private.current_lawyer_id()))
          AND b.status IN ('draft', 'in_review')
      )
    )
  );

-- article_categories (validate BOTH legal_articles and categories)
DROP POLICY IF EXISTS "article_categories_select_published_anon" ON public.article_categories;
DROP POLICY IF EXISTS "article_categories_manage_staff" ON public.article_categories;

CREATE POLICY "article_categories_select_published_anon"
  ON public.article_categories
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.legal_articles AS a
      WHERE a.id = article_id AND a.status = 'published' AND a.is_demo = false
    )
    AND EXISTS (
      SELECT 1 FROM public.categories AS c
      WHERE c.id = category_id AND c.is_demo = false
    )
  );

CREATE POLICY "article_categories_manage_staff"
  ON public.article_categories
  FOR ALL
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND EXISTS (
        SELECT 1 FROM public.legal_articles AS a
        WHERE a.id = article_id AND a.status IN ('draft', 'in_review')
      )
    )
  )
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND EXISTS (
        SELECT 1 FROM public.legal_articles AS a
        WHERE a.id = article_id AND a.status IN ('draft', 'in_review')
      )
    )
  );

-- blog_categories (validate BOTH blog_posts and categories)
DROP POLICY IF EXISTS "blog_categories_select_published_anon" ON public.blog_categories;
DROP POLICY IF EXISTS "blog_categories_manage_staff" ON public.blog_categories;

CREATE POLICY "blog_categories_select_published_anon"
  ON public.blog_categories
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.blog_posts AS b
      WHERE b.id = blog_post_id AND b.status = 'published' AND b.is_demo = false
    )
    AND EXISTS (
      SELECT 1 FROM public.categories AS c
      WHERE c.id = category_id AND c.is_demo = false
    )
  );

CREATE POLICY "blog_categories_manage_staff"
  ON public.blog_categories
  FOR ALL
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND EXISTS (
        SELECT 1 FROM public.blog_posts AS b
        WHERE b.id = blog_post_id AND b.status IN ('draft', 'in_review')
      )
    )
  )
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND EXISTS (
        SELECT 1 FROM public.blog_posts AS b
        WHERE b.id = blog_post_id AND b.status IN ('draft', 'in_review')
      )
    )
  );

-- lawyer_practice_areas (validate BOTH lawyers and practice_areas)
DROP POLICY IF EXISTS "lawyer_practice_areas_select_published_anon" ON public.lawyer_practice_areas;
DROP POLICY IF EXISTS "lawyer_practice_areas_manage_staff" ON public.lawyer_practice_areas;

CREATE POLICY "lawyer_practice_areas_select_published_anon"
  ON public.lawyer_practice_areas
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.lawyers AS l
      WHERE l.id = lawyer_id AND l.status = 'published' AND l.is_demo = false
    )
    AND EXISTS (
      SELECT 1 FROM public.practice_areas AS pa
      WHERE pa.id = practice_area_id AND pa.status = 'published' AND pa.is_demo = false
    )
  );

CREATE POLICY "lawyer_practice_areas_manage_staff"
  ON public.lawyer_practice_areas
  FOR ALL
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND EXISTS (
        SELECT 1 FROM public.lawyers AS l
        WHERE l.id = lawyer_id AND l.status IN ('draft', 'in_review')
      )
    )
  )
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND EXISTS (
        SELECT 1 FROM public.lawyers AS l
        WHERE l.id = lawyer_id AND l.status IN ('draft', 'in_review')
      )
    )
  );

-- article_practice_areas (validate BOTH legal_articles and practice_areas)
DROP POLICY IF EXISTS "article_practice_areas_select_published_anon" ON public.article_practice_areas;
DROP POLICY IF EXISTS "article_practice_areas_manage_staff" ON public.article_practice_areas;

CREATE POLICY "article_practice_areas_select_published_anon"
  ON public.article_practice_areas
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.legal_articles AS a
      WHERE a.id = article_id AND a.status = 'published' AND a.is_demo = false
    )
    AND EXISTS (
      SELECT 1 FROM public.practice_areas AS pa
      WHERE pa.id = practice_area_id AND pa.status = 'published' AND pa.is_demo = false
    )
  );

CREATE POLICY "article_practice_areas_manage_staff"
  ON public.article_practice_areas
  FOR ALL
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND EXISTS (
        SELECT 1 FROM public.legal_articles AS a
        WHERE a.id = article_id AND a.status IN ('draft', 'in_review')
      )
    )
  )
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND EXISTS (
        SELECT 1 FROM public.legal_articles AS a
        WHERE a.id = article_id AND a.status IN ('draft', 'in_review')
      )
    )
  );

-- video_practice_areas (validate BOTH educational_videos and practice_areas)
DROP POLICY IF EXISTS "video_practice_areas_select_published_anon" ON public.video_practice_areas;
DROP POLICY IF EXISTS "video_practice_areas_manage_staff" ON public.video_practice_areas;

CREATE POLICY "video_practice_areas_select_published_anon"
  ON public.video_practice_areas
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.educational_videos AS v
      WHERE v.id = video_id AND v.status = 'published' AND v.is_demo = false
    )
    AND EXISTS (
      SELECT 1 FROM public.practice_areas AS pa
      WHERE pa.id = practice_area_id AND pa.status = 'published' AND pa.is_demo = false
    )
  );

CREATE POLICY "video_practice_areas_manage_staff"
  ON public.video_practice_areas
  FOR ALL
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND EXISTS (
        SELECT 1 FROM public.educational_videos AS v
        WHERE v.id = video_id AND v.status IN ('draft', 'in_review')
      )
    )
  )
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND EXISTS (
        SELECT 1 FROM public.educational_videos AS v
        WHERE v.id = video_id AND v.status IN ('draft', 'in_review')
      )
    )
  );

-- video_related_articles (validate BOTH educational_videos and legal_articles)
DROP POLICY IF EXISTS "video_related_articles_select_published_anon" ON public.video_related_articles;
DROP POLICY IF EXISTS "video_related_articles_manage_staff" ON public.video_related_articles;

CREATE POLICY "video_related_articles_select_published_anon"
  ON public.video_related_articles
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.educational_videos AS v
      WHERE v.id = video_id AND v.status = 'published' AND v.is_demo = false
    )
    AND EXISTS (
      SELECT 1 FROM public.legal_articles AS a
      WHERE a.id = article_id AND a.status = 'published' AND a.is_demo = false
    )
  );

CREATE POLICY "video_related_articles_manage_staff"
  ON public.video_related_articles
  FOR ALL
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND EXISTS (
        SELECT 1 FROM public.educational_videos AS v
        WHERE v.id = video_id AND v.status IN ('draft', 'in_review')
      )
    )
  )
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND EXISTS (
        SELECT 1 FROM public.educational_videos AS v
        WHERE v.id = video_id AND v.status IN ('draft', 'in_review')
      )
    )
  );

-- =============================================================================
-- PART 3: Least-Privilege Column-Level `anon` Grants Across All 26 Tables
--   Revokes broad table privileges from `anon` and grants SELECT ONLY on exact
--   public columns + columns required by RLS predicates and security_invoker views.
--   Internal columns (created_by, reviewed_by, reviewed_at, author_profile_id,
--   profile_id, approved_by, approved_at, uploaded_by, updated_by,
--   last_publish_triggered_at, author_email, moderated_by, moderated_at,
--   mux_upload_id, mux_asset_id, last_mux_event_id) are never readable by `anon`.
-- =============================================================================

-- Private tables: zero anon privileges
REVOKE ALL ON public.profiles FROM anon;
REVOKE ALL ON public.consultation_requests FROM anon;
REVOKE ALL ON public.activity_logs FROM anon;

-- site_settings (excludes updated_by, last_publish_triggered_at, created_at)
REVOKE ALL ON public.site_settings FROM anon;
GRANT SELECT (
  id, brand_name_fa, brand_name_en, tagline_fa, legal_disclaimer_fa,
  primary_phone, primary_email, primary_address, office_hours,
  social_links, navigation_config, seo_defaults, prelaunch_mode,
  comments_enabled, updated_at
) ON public.site_settings TO anon;

-- pages (excludes author_profile_id, reviewed_by, reviewed_at, created_at)
REVOKE ALL ON public.pages FROM anon;
GRANT SELECT (
  id, slug, title, subtitle, hero_section, sections,
  status, is_demo, seo_title, seo_description, published_at, updated_at
) ON public.pages TO anon;

-- practice_areas (excludes created_by, reviewed_by, reviewed_at, created_at)
REVOKE ALL ON public.practice_areas FROM anon;
GRANT SELECT (
  id, slug, display_order, title, english_subtitle, summary, intro,
  editorial_layout, scope_of_services, matters_handled, firm_approach,
  key_deliverables, cover_media_id, status, featured, is_demo,
  seo_title, seo_description, published_at, updated_at
) ON public.practice_areas TO anon;

-- lawyers (excludes profile_id, created_by, reviewed_by, reviewed_at, created_at)
REVOKE ALL ON public.lawyers FROM anon;
GRANT SELECT (
  id, slug, full_name, english_name, role_title, seniority_label,
  short_bio, full_bio, focus_areas, education, experience, memberships,
  languages, public_email, public_phone, portrait_media_id,
  verified_credentials, status, featured, is_demo,
  seo_title, seo_description, published_at, updated_at
) ON public.lawyers TO anon;

-- legal_articles (excludes created_by, reviewed_by, reviewed_at, created_at)
REVOKE ALL ON public.legal_articles FROM anon;
GRANT SELECT (
  id, slug, title, subtitle, excerpt, body_json, key_takeaways,
  legal_disclaimer, reading_minutes, author_lawyer_id, primary_category_id,
  cover_media_id, status, featured, is_demo,
  seo_title, seo_description, published_at, updated_at
) ON public.legal_articles TO anon;

-- blog_posts (excludes created_by, reviewed_by, reviewed_at, created_at)
REVOKE ALL ON public.blog_posts FROM anon;
GRANT SELECT (
  id, slug, title, excerpt, body_json, reading_minutes,
  author_lawyer_id, primary_category_id, cover_media_id,
  status, featured, is_demo, seo_title, seo_description, published_at, updated_at
) ON public.blog_posts TO anon;

-- educational_videos (excludes mux_upload_id, mux_asset_id, last_mux_event_id,
--                     created_by, reviewed_by, reviewed_at, created_at)
REVOKE ALL ON public.educational_videos FROM anon;
GRANT SELECT (
  id, slug, title, summary, description, key_takeaways, primary_category_id,
  presenter_lawyer_id, cover_media_id, duration_display, duration_seconds,
  mux_playback_id, processing_status, status, featured, is_demo,
  seo_title, seo_description, published_at, updated_at
) ON public.educational_videos TO anon;

-- categories (excludes created_at, updated_at)
REVOKE ALL ON public.categories FROM anon;
GRANT SELECT (
  id, slug, name, description, scope, sort_order, is_demo
) ON public.categories TO anon;

-- tags (excludes created_at, updated_at)
REVOKE ALL ON public.tags FROM anon;
GRANT SELECT (
  id, slug, name, is_demo
) ON public.tags TO anon;

-- faqs (excludes created_by, created_at)
REVOKE ALL ON public.faqs FROM anon;
GRANT SELECT (
  id, group_slug, group_title, question, answer,
  practice_area_id, sort_order, status, is_demo, updated_at
) ON public.faqs TO anon;

-- testimonials (excludes approved_by, approved_at, created_by, updated_at)
REVOKE ALL ON public.testimonials FROM anon;
GRANT SELECT (
  id, client_label, client_role, quote, practice_area_id,
  has_consent, is_approved, status, is_demo, created_at
) ON public.testimonials TO anon;

-- case_studies (excludes created_by, reviewed_by, reviewed_at, created_at)
REVOKE ALL ON public.case_studies FROM anon;
GRANT SELECT (
  id, slug, title, practice_area_id, summary, anonymized_outcome,
  body_json, verified_by_firm, status, is_demo,
  seo_title, seo_description, published_at, updated_at
) ON public.case_studies TO anon;

-- offices (excludes created_at)
REVOKE ALL ON public.offices FROM anon;
GRANT SELECT (
  id, slug, name, city, role_label, address, postal_note,
  phone_display, phone_href, email, hours, appointment_note,
  services_available, cover_media_id, sort_order,
  status, is_demo, seo_title, seo_description, published_at, updated_at
) ON public.offices TO anon;

-- comments (excludes author_email, moderated_by, moderated_at, updated_at)
REVOKE ALL ON public.comments FROM anon;
GRANT SELECT (
  id, target_type, target_id, author_name, body, status, created_at
) ON public.comments TO anon;

-- media_metadata (excludes uploaded_by, created_at)
REVOKE ALL ON public.media_metadata FROM anon;
GRANT SELECT (
  id, bucket_id, storage_path, file_name, mime_type, size_bytes,
  width, height, alt_text, caption, visibility, is_demo, updated_at
) ON public.media_metadata TO anon;

-- Relation join tables (SELECT only on key columns)
REVOKE ALL ON public.article_tags FROM anon;
GRANT SELECT (article_id, tag_id) ON public.article_tags TO anon;

REVOKE ALL ON public.blog_tags FROM anon;
GRANT SELECT (blog_post_id, tag_id) ON public.blog_tags TO anon;

REVOKE ALL ON public.article_categories FROM anon;
GRANT SELECT (article_id, category_id) ON public.article_categories TO anon;

REVOKE ALL ON public.blog_categories FROM anon;
GRANT SELECT (blog_post_id, category_id) ON public.blog_categories TO anon;

REVOKE ALL ON public.lawyer_practice_areas FROM anon;
GRANT SELECT (lawyer_id, practice_area_id) ON public.lawyer_practice_areas TO anon;

REVOKE ALL ON public.article_practice_areas FROM anon;
GRANT SELECT (article_id, practice_area_id) ON public.article_practice_areas TO anon;

REVOKE ALL ON public.video_practice_areas FROM anon;
GRANT SELECT (video_id, practice_area_id) ON public.video_practice_areas TO anon;

REVOKE ALL ON public.video_related_articles FROM anon;
GRANT SELECT (video_id, article_id) ON public.video_related_articles TO anon;

-- =============================================================================
-- PART 4: Update All Public Views (security_invoker = true + is_demo = false)
-- =============================================================================

CREATE OR REPLACE VIEW public.public_pages
WITH (security_invoker = true)
AS
SELECT
  id,
  slug,
  title,
  subtitle,
  hero_section,
  sections,
  is_demo,
  seo_title,
  seo_description,
  published_at,
  updated_at
FROM public.pages
WHERE status = 'published'
  AND is_demo = false;

CREATE OR REPLACE VIEW public.public_practice_areas
WITH (security_invoker = true)
AS
SELECT
  id,
  slug,
  display_order,
  title,
  english_subtitle,
  summary,
  intro,
  editorial_layout,
  scope_of_services,
  matters_handled,
  firm_approach,
  key_deliverables,
  cover_media_id,
  featured,
  is_demo,
  seo_title,
  seo_description,
  published_at,
  updated_at
FROM public.practice_areas
WHERE status = 'published'
  AND is_demo = false;

CREATE OR REPLACE VIEW public.public_lawyers
WITH (security_invoker = true)
AS
SELECT
  id,
  slug,
  full_name,
  english_name,
  role_title,
  seniority_label,
  short_bio,
  full_bio,
  focus_areas,
  education,
  experience,
  memberships,
  languages,
  public_email,
  public_phone,
  portrait_media_id,
  verified_credentials,
  featured,
  is_demo,
  seo_title,
  seo_description,
  published_at,
  updated_at
FROM public.lawyers
WHERE status = 'published'
  AND is_demo = false;

CREATE OR REPLACE VIEW public.public_legal_articles
WITH (security_invoker = true)
AS
SELECT
  id,
  slug,
  title,
  subtitle,
  excerpt,
  body_json,
  key_takeaways,
  legal_disclaimer,
  reading_minutes,
  author_lawyer_id,
  primary_category_id,
  cover_media_id,
  featured,
  is_demo,
  seo_title,
  seo_description,
  published_at,
  updated_at
FROM public.legal_articles
WHERE status = 'published'
  AND is_demo = false;

CREATE OR REPLACE VIEW public.public_blog_posts
WITH (security_invoker = true)
AS
SELECT
  id,
  slug,
  title,
  excerpt,
  body_json,
  reading_minutes,
  author_lawyer_id,
  primary_category_id,
  cover_media_id,
  featured,
  is_demo,
  seo_title,
  seo_description,
  published_at,
  updated_at
FROM public.blog_posts
WHERE status = 'published'
  AND is_demo = false;

CREATE OR REPLACE VIEW public.public_educational_videos
WITH (security_invoker = true)
AS
SELECT
  id,
  slug,
  title,
  summary,
  description,
  key_takeaways,
  primary_category_id,
  presenter_lawyer_id,
  cover_media_id,
  duration_display,
  duration_seconds,
  mux_playback_id,
  processing_status,
  featured,
  is_demo,
  seo_title,
  seo_description,
  published_at,
  updated_at
FROM public.educational_videos
WHERE status = 'published'
  AND is_demo = false;

CREATE OR REPLACE VIEW public.public_faqs
WITH (security_invoker = true)
AS
SELECT
  id,
  group_slug,
  group_title,
  question,
  answer,
  practice_area_id,
  sort_order,
  is_demo,
  updated_at
FROM public.faqs
WHERE status = 'published'
  AND is_demo = false;

CREATE OR REPLACE VIEW public.public_testimonials
WITH (security_invoker = true)
AS
SELECT
  id,
  client_label,
  client_role,
  quote,
  practice_area_id,
  is_demo,
  created_at
FROM public.testimonials
WHERE status = 'published'
  AND is_approved = true
  AND has_consent = true
  AND is_demo = false;

CREATE OR REPLACE VIEW public.public_case_studies
WITH (security_invoker = true)
AS
SELECT
  id,
  slug,
  title,
  practice_area_id,
  summary,
  anonymized_outcome,
  body_json,
  is_demo,
  seo_title,
  seo_description,
  published_at,
  updated_at
FROM public.case_studies
WHERE status = 'published'
  AND verified_by_firm = true
  AND is_demo = false;

CREATE OR REPLACE VIEW public.public_comments
WITH (security_invoker = true)
AS
SELECT
  id,
  target_type,
  target_id,
  author_name,
  body,
  created_at
FROM public.comments
WHERE status = 'approved'
  AND (
    (
      target_type = 'article'
      AND EXISTS (
        SELECT 1 FROM public.legal_articles AS a
        WHERE a.id = target_id AND a.status = 'published' AND a.is_demo = false
      )
    )
    OR (
      target_type = 'blog'
      AND EXISTS (
        SELECT 1 FROM public.blog_posts AS b
        WHERE b.id = target_id AND b.status = 'published' AND b.is_demo = false
      )
    )
    OR (
      target_type = 'video'
      AND EXISTS (
        SELECT 1 FROM public.educational_videos AS v
        WHERE v.id = target_id AND v.status = 'published' AND v.is_demo = false
      )
    )
  );

CREATE OR REPLACE VIEW public.public_offices
WITH (security_invoker = true)
AS
SELECT
  id,
  slug,
  name,
  city,
  role_label,
  address,
  postal_note,
  phone_display,
  phone_href,
  email,
  hours,
  appointment_note,
  services_available,
  cover_media_id,
  sort_order,
  is_demo,
  seo_title,
  seo_description,
  published_at,
  updated_at
FROM public.offices
WHERE status = 'published'
  AND is_demo = false;

GRANT SELECT ON
  public.public_site_settings,
  public.public_pages,
  public.public_practice_areas,
  public.public_lawyers,
  public.public_legal_articles,
  public.public_blog_posts,
  public.public_educational_videos,
  public.public_faqs,
  public.public_testimonials,
  public.public_case_studies,
  public.public_comments,
  public.public_offices
TO anon, authenticated;
