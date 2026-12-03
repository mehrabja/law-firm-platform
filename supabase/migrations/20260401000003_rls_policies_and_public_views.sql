-- =============================================================================
-- Migration 003: Mandatory Row Level Security (RLS), Granular RBAC Policies,
--                Column-Level Protections & Safe Public Views (security_invoker)
-- Project: Persian Law Firm Platform (Phase 4 — Supabase Database & Security Foundation)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Enable Row Level Security on EVERY Table (All 20 Core + 6 Join Tables)
-- -----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.practice_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lawyers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blog_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.educational_videos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.article_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blog_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faqs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.testimonials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_studies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consultation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_metadata ENABLE ROW LEVEL SECURITY;

-- Supporting M:N relationship join tables
ALTER TABLE public.article_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blog_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lawyer_practice_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.article_practice_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_practice_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_related_articles ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 2. Defense-in-Depth: Restrict Sensitive Columns & Tables from `anon`
-- -----------------------------------------------------------------------------
REVOKE ALL ON public.profiles FROM anon;
REVOKE ALL ON public.consultation_requests FROM anon;
REVOKE ALL ON public.activity_logs FROM anon;

-- Protect commenter email addresses and moderation fields from direct anon reads
REVOKE ALL ON public.comments FROM anon;
GRANT SELECT (id, target_type, target_id, author_name, body, status, created_at)
  ON public.comments TO anon;

-- Protect internal Mux upload/event IDs from direct anon reads
REVOKE ALL ON public.educational_videos FROM anon;
GRANT SELECT (
  id, slug, title, summary, description, key_takeaways, primary_category_id,
  presenter_lawyer_id, cover_media_id, duration_display, duration_seconds,
  mux_playback_id, processing_status, status, featured, is_demo,
  seo_title, seo_description, published_at, created_at, updated_at
) ON public.educational_videos TO anon;

-- -----------------------------------------------------------------------------
-- 3. Table 1: public.profiles Policies
--    Zero anon access. Staff can view/update own non-privileged profile fields.
--    Admins manage all profiles. Privilege escalation is additionally blocked by trigger.
-- -----------------------------------------------------------------------------
CREATE POLICY "profiles_select_self_or_admin"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (SELECT private.is_admin())
  );

CREATE POLICY "profiles_insert_admin_only"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_admin()));

CREATE POLICY "profiles_update_self_or_admin"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (SELECT private.is_admin())
  )
  WITH CHECK (
    id = (SELECT auth.uid())
    OR (SELECT private.is_admin())
  );

CREATE POLICY "profiles_delete_admin_only"
  ON public.profiles
  FOR DELETE
  TO authenticated
  USING (
    (SELECT private.is_admin())
    AND id <> (SELECT auth.uid())
  );

-- -----------------------------------------------------------------------------
-- 4. Table 2: public.site_settings Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "site_settings_select_public"
  ON public.site_settings
  FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "site_settings_select_staff"
  ON public.site_settings
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_active_staff()));

CREATE POLICY "site_settings_insert_admin"
  ON public.site_settings
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_admin()));

CREATE POLICY "site_settings_update_admin"
  ON public.site_settings
  FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

-- -----------------------------------------------------------------------------
-- 5. Table 3: public.pages Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "pages_select_published_anon"
  ON public.pages
  FOR SELECT
  TO anon
  USING (status = 'published');

CREATE POLICY "pages_select_staff"
  ON public.pages
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_active_staff()));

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

CREATE POLICY "pages_update_admin_editor_reviewer"
  ON public.pages
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[]))
    OR (
      (SELECT private.has_any_role(ARRAY['reviewer']::public.app_role[]))
      AND status = 'in_review'
    )
  )
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND status IN ('draft', 'in_review', 'published')
    )
    OR (
      (SELECT private.has_any_role(ARRAY['reviewer']::public.app_role[]))
      AND status IN ('draft', 'in_review', 'published')
    )
  );

CREATE POLICY "pages_delete_admin_only"
  ON public.pages
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_admin()));

-- -----------------------------------------------------------------------------
-- 6. Table 4: public.practice_areas Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "practice_areas_select_published_anon"
  ON public.practice_areas
  FOR SELECT
  TO anon
  USING (status = 'published');

CREATE POLICY "practice_areas_select_staff"
  ON public.practice_areas
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_active_staff()));

CREATE POLICY "practice_areas_insert_admin_editor"
  ON public.practice_areas
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[])));

CREATE POLICY "practice_areas_update_admin_editor_reviewer"
  ON public.practice_areas
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[]))
    OR (
      (SELECT private.has_any_role(ARRAY['reviewer']::public.app_role[]))
      AND status = 'in_review'
    )
  )
  WITH CHECK (
    (SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[]))
    OR (
      (SELECT private.has_any_role(ARRAY['reviewer']::public.app_role[]))
      AND status IN ('draft', 'in_review', 'published')
    )
  );

CREATE POLICY "practice_areas_delete_admin_only"
  ON public.practice_areas
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_admin()));

-- -----------------------------------------------------------------------------
-- 7. Table 5: public.lawyers Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "lawyers_select_published_anon"
  ON public.lawyers
  FOR SELECT
  TO anon
  USING (status = 'published');

CREATE POLICY "lawyers_select_staff"
  ON public.lawyers
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_active_staff()));

CREATE POLICY "lawyers_insert_admin_editor"
  ON public.lawyers
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[])));

CREATE POLICY "lawyers_update_admin_editor_or_own_lawyer"
  ON public.lawyers
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[]))
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND profile_id = (SELECT auth.uid())
    )
    OR (
      (SELECT private.has_any_role(ARRAY['reviewer']::public.app_role[]))
      AND status = 'in_review'
    )
  )
  WITH CHECK (
    (SELECT private.is_admin())
    OR (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND profile_id = (SELECT auth.uid())
      AND status IN ('draft', 'in_review')
    )
    OR (
      (SELECT private.has_any_role(ARRAY['reviewer']::public.app_role[]))
      AND status IN ('draft', 'in_review', 'published')
    )
  );

CREATE POLICY "lawyers_delete_admin_only"
  ON public.lawyers
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_admin()));

-- -----------------------------------------------------------------------------
-- 8. Table 6: public.legal_articles Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "legal_articles_select_published_anon"
  ON public.legal_articles
  FOR SELECT
  TO anon
  USING (status = 'published');

CREATE POLICY "legal_articles_select_staff"
  ON public.legal_articles
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_active_staff()));

CREATE POLICY "legal_articles_insert_staff"
  ON public.legal_articles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[]))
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
    (SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[]))
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND (created_by = (SELECT auth.uid()) OR author_lawyer_id = (SELECT private.current_lawyer_id()))
      AND status IN ('draft', 'in_review')
    )
    OR (
      (SELECT private.has_any_role(ARRAY['reviewer']::public.app_role[]))
      AND status = 'in_review'
    )
  )
  WITH CHECK (
    (SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[]))
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND (created_by = (SELECT auth.uid()) OR author_lawyer_id = (SELECT private.current_lawyer_id()))
      AND status IN ('draft', 'in_review')
    )
    OR (
      (SELECT private.has_any_role(ARRAY['reviewer']::public.app_role[]))
      AND status IN ('draft', 'in_review', 'published')
    )
  );

CREATE POLICY "legal_articles_delete_admin_only"
  ON public.legal_articles
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_admin()));

-- -----------------------------------------------------------------------------
-- 9. Table 7: public.blog_posts Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "blog_posts_select_published_anon"
  ON public.blog_posts
  FOR SELECT
  TO anon
  USING (status = 'published');

CREATE POLICY "blog_posts_select_staff"
  ON public.blog_posts
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_active_staff()));

CREATE POLICY "blog_posts_insert_staff"
  ON public.blog_posts
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[]))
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
    (SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[]))
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND (created_by = (SELECT auth.uid()) OR author_lawyer_id = (SELECT private.current_lawyer_id()))
      AND status IN ('draft', 'in_review')
    )
    OR (
      (SELECT private.has_any_role(ARRAY['reviewer']::public.app_role[]))
      AND status = 'in_review'
    )
  )
  WITH CHECK (
    (SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[]))
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND (created_by = (SELECT auth.uid()) OR author_lawyer_id = (SELECT private.current_lawyer_id()))
      AND status IN ('draft', 'in_review')
    )
    OR (
      (SELECT private.has_any_role(ARRAY['reviewer']::public.app_role[]))
      AND status IN ('draft', 'in_review', 'published')
    )
  );

CREATE POLICY "blog_posts_delete_admin_only"
  ON public.blog_posts
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_admin()));

-- -----------------------------------------------------------------------------
-- 10. Table 8: public.educational_videos Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "educational_videos_select_published_anon"
  ON public.educational_videos
  FOR SELECT
  TO anon
  USING (status = 'published');

CREATE POLICY "educational_videos_select_staff"
  ON public.educational_videos
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_active_staff()));

CREATE POLICY "educational_videos_insert_staff"
  ON public.educational_videos
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[]))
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
    (SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[]))
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND (created_by = (SELECT auth.uid()) OR presenter_lawyer_id = (SELECT private.current_lawyer_id()))
      AND status IN ('draft', 'in_review')
    )
    OR (
      (SELECT private.has_any_role(ARRAY['reviewer']::public.app_role[]))
      AND status = 'in_review'
    )
  )
  WITH CHECK (
    (SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[]))
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND (created_by = (SELECT auth.uid()) OR presenter_lawyer_id = (SELECT private.current_lawyer_id()))
      AND status IN ('draft', 'in_review')
    )
    OR (
      (SELECT private.has_any_role(ARRAY['reviewer']::public.app_role[]))
      AND status IN ('draft', 'in_review', 'published')
    )
  );

CREATE POLICY "educational_videos_delete_admin_only"
  ON public.educational_videos
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_admin()));

-- -----------------------------------------------------------------------------
-- 11. Tables 9 & 10: public.categories and public.tags Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "categories_select_public"
  ON public.categories
  FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "categories_select_staff"
  ON public.categories
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_active_staff()));

CREATE POLICY "categories_write_admin_editor"
  ON public.categories
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[])));

CREATE POLICY "categories_update_admin_editor"
  ON public.categories
  FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[])))
  WITH CHECK ((SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[])));

CREATE POLICY "categories_delete_admin_only"
  ON public.categories
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_admin()));

CREATE POLICY "tags_select_public"
  ON public.tags
  FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "tags_select_staff"
  ON public.tags
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_active_staff()));

CREATE POLICY "tags_insert_admin_editor"
  ON public.tags
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[])));

CREATE POLICY "tags_update_admin_editor"
  ON public.tags
  FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[])))
  WITH CHECK ((SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[])));

CREATE POLICY "tags_delete_admin_only"
  ON public.tags
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_admin()));

-- -----------------------------------------------------------------------------
-- 12. Tables 11 & 12 + Supporting M:N Join Table Policies
--     Anon sees relations ONLY when the parent entity is published.
-- -----------------------------------------------------------------------------
CREATE POLICY "article_tags_select_published_anon"
  ON public.article_tags
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.legal_articles AS a
      WHERE a.id = article_id AND a.status = 'published'
    )
  );

CREATE POLICY "article_tags_select_staff"
  ON public.article_tags
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_active_staff()));

CREATE POLICY "article_tags_insert_staff"
  ON public.article_tags
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[]))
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
    (SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[]))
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

CREATE POLICY "blog_tags_select_published_anon"
  ON public.blog_tags
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.blog_posts AS b
      WHERE b.id = blog_post_id AND b.status = 'published'
    )
  );

CREATE POLICY "blog_tags_select_staff"
  ON public.blog_tags
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_active_staff()));

CREATE POLICY "blog_tags_insert_staff"
  ON public.blog_tags
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[]))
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
    (SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[]))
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

-- article_categories
CREATE POLICY "article_categories_select_published_anon"
  ON public.article_categories
  FOR SELECT
  TO anon
  USING (
    EXISTS (SELECT 1 FROM public.legal_articles AS a WHERE a.id = article_id AND a.status = 'published')
  );

CREATE POLICY "article_categories_select_staff"
  ON public.article_categories
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_active_staff()));

CREATE POLICY "article_categories_manage_staff"
  ON public.article_categories
  FOR ALL
  TO authenticated
  USING ((SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[])))
  WITH CHECK ((SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[])));

-- blog_categories
CREATE POLICY "blog_categories_select_published_anon"
  ON public.blog_categories
  FOR SELECT
  TO anon
  USING (
    EXISTS (SELECT 1 FROM public.blog_posts AS b WHERE b.id = blog_post_id AND b.status = 'published')
  );

CREATE POLICY "blog_categories_select_staff"
  ON public.blog_categories
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_active_staff()));

CREATE POLICY "blog_categories_manage_staff"
  ON public.blog_categories
  FOR ALL
  TO authenticated
  USING ((SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[])))
  WITH CHECK ((SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[])));

-- lawyer_practice_areas
CREATE POLICY "lawyer_practice_areas_select_published_anon"
  ON public.lawyer_practice_areas
  FOR SELECT
  TO anon
  USING (
    EXISTS (SELECT 1 FROM public.lawyers AS l WHERE l.id = lawyer_id AND l.status = 'published')
    AND EXISTS (SELECT 1 FROM public.practice_areas AS pa WHERE pa.id = practice_area_id AND pa.status = 'published')
  );

CREATE POLICY "lawyer_practice_areas_select_staff"
  ON public.lawyer_practice_areas
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_active_staff()));

CREATE POLICY "lawyer_practice_areas_manage_staff"
  ON public.lawyer_practice_areas
  FOR ALL
  TO authenticated
  USING ((SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[])))
  WITH CHECK ((SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[])));

-- article_practice_areas
CREATE POLICY "article_practice_areas_select_published_anon"
  ON public.article_practice_areas
  FOR SELECT
  TO anon
  USING (
    EXISTS (SELECT 1 FROM public.legal_articles AS a WHERE a.id = article_id AND a.status = 'published')
    AND EXISTS (SELECT 1 FROM public.practice_areas AS pa WHERE pa.id = practice_area_id AND pa.status = 'published')
  );

CREATE POLICY "article_practice_areas_select_staff"
  ON public.article_practice_areas
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_active_staff()));

CREATE POLICY "article_practice_areas_manage_staff"
  ON public.article_practice_areas
  FOR ALL
  TO authenticated
  USING ((SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[])))
  WITH CHECK ((SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[])));

-- video_practice_areas
CREATE POLICY "video_practice_areas_select_published_anon"
  ON public.video_practice_areas
  FOR SELECT
  TO anon
  USING (
    EXISTS (SELECT 1 FROM public.educational_videos AS v WHERE v.id = video_id AND v.status = 'published')
    AND EXISTS (SELECT 1 FROM public.practice_areas AS pa WHERE pa.id = practice_area_id AND pa.status = 'published')
  );

CREATE POLICY "video_practice_areas_select_staff"
  ON public.video_practice_areas
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_active_staff()));

CREATE POLICY "video_practice_areas_manage_staff"
  ON public.video_practice_areas
  FOR ALL
  TO authenticated
  USING ((SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[])))
  WITH CHECK ((SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[])));

-- video_related_articles
CREATE POLICY "video_related_articles_select_published_anon"
  ON public.video_related_articles
  FOR SELECT
  TO anon
  USING (
    EXISTS (SELECT 1 FROM public.educational_videos AS v WHERE v.id = video_id AND v.status = 'published')
    AND EXISTS (SELECT 1 FROM public.legal_articles AS a WHERE a.id = article_id AND a.status = 'published')
  );

CREATE POLICY "video_related_articles_select_staff"
  ON public.video_related_articles
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_active_staff()));

CREATE POLICY "video_related_articles_manage_staff"
  ON public.video_related_articles
  FOR ALL
  TO authenticated
  USING ((SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[])))
  WITH CHECK ((SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[])));

-- -----------------------------------------------------------------------------
-- 13. Table 13: public.faqs Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "faqs_select_published_anon"
  ON public.faqs
  FOR SELECT
  TO anon
  USING (status = 'published');

CREATE POLICY "faqs_select_staff"
  ON public.faqs
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_active_staff()));

CREATE POLICY "faqs_insert_admin_editor"
  ON public.faqs
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[])));

CREATE POLICY "faqs_update_admin_editor_reviewer"
  ON public.faqs
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[]))
    OR (
      (SELECT private.has_any_role(ARRAY['reviewer']::public.app_role[]))
      AND status = 'in_review'
    )
  )
  WITH CHECK (
    (SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[]))
    OR (
      (SELECT private.has_any_role(ARRAY['reviewer']::public.app_role[]))
      AND status IN ('draft', 'in_review', 'published')
    )
  );

CREATE POLICY "faqs_delete_admin_only"
  ON public.faqs
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_admin()));

-- -----------------------------------------------------------------------------
-- 14. Table 14: public.testimonials Policies
--     Public read ONLY when published, approved, and consented.
-- -----------------------------------------------------------------------------
CREATE POLICY "testimonials_select_approved_anon"
  ON public.testimonials
  FOR SELECT
  TO anon
  USING (
    status = 'published'
    AND is_approved = true
    AND has_consent = true
  );

CREATE POLICY "testimonials_select_staff"
  ON public.testimonials
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_active_staff()));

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

CREATE POLICY "testimonials_update_admin_reviewer"
  ON public.testimonials
  FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_any_role(ARRAY['admin', 'reviewer']::public.app_role[])))
  WITH CHECK ((SELECT private.has_any_role(ARRAY['admin', 'reviewer']::public.app_role[])));

CREATE POLICY "testimonials_delete_admin_only"
  ON public.testimonials
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_admin()));

-- -----------------------------------------------------------------------------
-- 15. Table 15: public.case_studies Policies
--     Public read ONLY when published AND firm-verified.
-- -----------------------------------------------------------------------------
CREATE POLICY "case_studies_select_verified_anon"
  ON public.case_studies
  FOR SELECT
  TO anon
  USING (
    status = 'published'
    AND verified_by_firm = true
  );

CREATE POLICY "case_studies_select_staff"
  ON public.case_studies
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_active_staff()));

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

CREATE POLICY "case_studies_update_admin_editor_reviewer"
  ON public.case_studies
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[]))
    OR (
      (SELECT private.has_any_role(ARRAY['reviewer']::public.app_role[]))
      AND status = 'in_review'
    )
  )
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND verified_by_firm = false
      AND status IN ('draft', 'in_review')
    )
    OR (
      (SELECT private.has_any_role(ARRAY['reviewer']::public.app_role[]))
      AND status IN ('draft', 'in_review', 'published')
    )
  );

CREATE POLICY "case_studies_delete_admin_only"
  ON public.case_studies
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_admin()));

-- -----------------------------------------------------------------------------
-- 16. Table 16: public.offices Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "offices_select_published_anon"
  ON public.offices
  FOR SELECT
  TO anon
  USING (status = 'published');

CREATE POLICY "offices_select_staff"
  ON public.offices
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_active_staff()));

CREATE POLICY "offices_insert_admin_editor"
  ON public.offices
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[])));

CREATE POLICY "offices_update_admin_editor"
  ON public.offices
  FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[])))
  WITH CHECK ((SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[])));

CREATE POLICY "offices_delete_admin_only"
  ON public.offices
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_admin()));

-- -----------------------------------------------------------------------------
-- 17. Table 17: public.consultation_requests Policies (Strictly Private)
--     Zero anon access. Public inserts happen strictly via Phase 9 Netlify Function
--     using server-only SUPABASE_SECRET_KEY after validation + Turnstile + rate limit.
-- -----------------------------------------------------------------------------
CREATE POLICY "consultation_requests_select_admin_or_assigned_lawyer"
  ON public.consultation_requests
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND assigned_lawyer_id = (SELECT private.current_lawyer_id())
    )
  );

CREATE POLICY "consultation_requests_insert_admin_only"
  ON public.consultation_requests
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_admin()));

CREATE POLICY "consultation_requests_update_admin_or_assigned_lawyer"
  ON public.consultation_requests
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND assigned_lawyer_id = (SELECT private.current_lawyer_id())
    )
  )
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND assigned_lawyer_id = (SELECT private.current_lawyer_id())
    )
  );

CREATE POLICY "consultation_requests_delete_admin_only"
  ON public.consultation_requests
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_admin()));

-- -----------------------------------------------------------------------------
-- 18. Table 18: public.comments Policies (Moderated Only; Off by Default)
--     Anon sees ONLY approved comments (and author_email column is revoked from anon).
--     Public inserts happen strictly via server-side function when comments_enabled = true.
-- -----------------------------------------------------------------------------
CREATE POLICY "comments_select_approved_anon"
  ON public.comments
  FOR SELECT
  TO anon
  USING (status = 'approved');

CREATE POLICY "comments_select_staff"
  ON public.comments
  FOR SELECT
  TO authenticated
  USING ((SELECT private.has_any_role(ARRAY['admin', 'reviewer', 'editor']::public.app_role[])));

CREATE POLICY "comments_update_admin_reviewer"
  ON public.comments
  FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_any_role(ARRAY['admin', 'reviewer']::public.app_role[])))
  WITH CHECK ((SELECT private.has_any_role(ARRAY['admin', 'reviewer']::public.app_role[])));

CREATE POLICY "comments_delete_admin_only"
  ON public.comments
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_admin()));

-- -----------------------------------------------------------------------------
-- 19. Table 19: public.activity_logs Policies (Append-Only Audit Trail)
--     Zero anon access. Only admins read. Active staff append with own actor_profile_id.
--     Zero UPDATE or DELETE policies for authenticated/anon users.
-- -----------------------------------------------------------------------------
CREATE POLICY "activity_logs_select_admin_only"
  ON public.activity_logs
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));

CREATE POLICY "activity_logs_insert_active_staff"
  ON public.activity_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.is_active_staff())
    AND actor_profile_id = (SELECT auth.uid())
  );

-- -----------------------------------------------------------------------------
-- 20. Table 20: public.media_metadata Policies
--     Anon reads ONLY public-media metadata. Zero anon access to private-documents.
-- -----------------------------------------------------------------------------
CREATE POLICY "media_metadata_select_public_anon"
  ON public.media_metadata
  FOR SELECT
  TO anon
  USING (
    bucket_id = 'public-media'
    AND visibility = 'public'
  );

CREATE POLICY "media_metadata_select_staff"
  ON public.media_metadata
  FOR SELECT
  TO authenticated
  USING (
    (
      (SELECT private.is_active_staff())
      AND bucket_id = 'public-media'
      AND visibility = 'public'
    )
    OR (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND bucket_id = 'private-documents'
      AND uploaded_by = (SELECT auth.uid())
    )
  );

CREATE POLICY "media_metadata_insert_staff"
  ON public.media_metadata
  FOR INSERT
  TO authenticated
  WITH CHECK (
    uploaded_by = (SELECT auth.uid())
    AND (
      (SELECT private.is_admin())
      OR (
        (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
        AND bucket_id = 'public-media'
        AND visibility = 'public'
      )
      OR (
        (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
        AND bucket_id IN ('public-media', 'private-documents')
      )
    )
  );

CREATE POLICY "media_metadata_update_staff"
  ON public.media_metadata
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND bucket_id = 'public-media'
      AND visibility = 'public'
    )
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND uploaded_by = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND bucket_id = 'public-media'
      AND visibility = 'public'
    )
    OR (
      (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
      AND uploaded_by = (SELECT auth.uid())
    )
  );

CREATE POLICY "media_metadata_delete_admin_only"
  ON public.media_metadata
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_admin()));

-- -----------------------------------------------------------------------------
-- 21. Safe Public Read Views (security_invoker = true)
--     Expose ONLY verified public columns; never expose internal notes, emails,
--     staff IDs, or private upload tokens. Base table RLS remains fully enforced.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.public_site_settings
WITH (security_invoker = true)
AS
SELECT
  id,
  brand_name_fa,
  brand_name_en,
  tagline_fa,
  legal_disclaimer_fa,
  primary_phone,
  primary_email,
  primary_address,
  office_hours,
  social_links,
  navigation_config,
  seo_defaults,
  prelaunch_mode,
  comments_enabled,
  updated_at
FROM public.site_settings;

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
WHERE status = 'published';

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
WHERE status = 'published';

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
WHERE status = 'published';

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
WHERE status = 'published';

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
WHERE status = 'published';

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
  AND has_consent = true;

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
  AND verified_by_firm = true;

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
WHERE status = 'approved';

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
WHERE status = 'published';

GRANT SELECT ON
  public.public_site_settings,
  public.public_practice_areas,
  public.public_lawyers,
  public.public_legal_articles,
  public.public_blog_posts,
  public.public_educational_videos,
  public.public_testimonials,
  public.public_case_studies,
  public.public_comments,
  public.public_offices
TO anon, authenticated;
