
-- Production audit hardening:
-- 1) Index every previously-unindexed foreign key.
-- 2) Split redundant permissive FOR ALL policies on the six relation tables into
--    INSERT/UPDATE/DELETE policies, preserving their exact predicates.
-- 3) Make deployment cooldown atomic and independent of public.site_settings rows.

-- ---------------------------------------------------------------------------
-- 1. Supporting indexes for foreign keys (26)
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_blog_posts_cover_media_id ON public.blog_posts (cover_media_id);
CREATE INDEX IF NOT EXISTS idx_blog_posts_reviewed_by ON public.blog_posts (reviewed_by);
CREATE INDEX IF NOT EXISTS idx_case_studies_created_by ON public.case_studies (created_by);
CREATE INDEX IF NOT EXISTS idx_case_studies_practice_area_id ON public.case_studies (practice_area_id);
CREATE INDEX IF NOT EXISTS idx_case_studies_reviewed_by ON public.case_studies (reviewed_by);
CREATE INDEX IF NOT EXISTS idx_comments_moderated_by ON public.comments (moderated_by);
CREATE INDEX IF NOT EXISTS idx_educational_videos_cover_media_id ON public.educational_videos (cover_media_id);
CREATE INDEX IF NOT EXISTS idx_educational_videos_created_by ON public.educational_videos (created_by);
CREATE INDEX IF NOT EXISTS idx_educational_videos_primary_category_id ON public.educational_videos (primary_category_id);
CREATE INDEX IF NOT EXISTS idx_educational_videos_reviewed_by ON public.educational_videos (reviewed_by);
CREATE INDEX IF NOT EXISTS idx_faqs_created_by ON public.faqs (created_by);
CREATE INDEX IF NOT EXISTS idx_lawyers_created_by ON public.lawyers (created_by);
CREATE INDEX IF NOT EXISTS idx_lawyers_portrait_media_id ON public.lawyers (portrait_media_id);
CREATE INDEX IF NOT EXISTS idx_lawyers_reviewed_by ON public.lawyers (reviewed_by);
CREATE INDEX IF NOT EXISTS idx_legal_articles_cover_media_id ON public.legal_articles (cover_media_id);
CREATE INDEX IF NOT EXISTS idx_legal_articles_reviewed_by ON public.legal_articles (reviewed_by);
CREATE INDEX IF NOT EXISTS idx_offices_cover_media_id ON public.offices (cover_media_id);
CREATE INDEX IF NOT EXISTS idx_pages_author_profile_id ON public.pages (author_profile_id);
CREATE INDEX IF NOT EXISTS idx_pages_reviewed_by ON public.pages (reviewed_by);
CREATE INDEX IF NOT EXISTS idx_practice_areas_cover_media_id ON public.practice_areas (cover_media_id);
CREATE INDEX IF NOT EXISTS idx_practice_areas_created_by ON public.practice_areas (created_by);
CREATE INDEX IF NOT EXISTS idx_practice_areas_reviewed_by ON public.practice_areas (reviewed_by);
CREATE INDEX IF NOT EXISTS idx_site_settings_updated_by ON public.site_settings (updated_by);
CREATE INDEX IF NOT EXISTS idx_testimonials_approved_by ON public.testimonials (approved_by);
CREATE INDEX IF NOT EXISTS idx_testimonials_created_by ON public.testimonials (created_by);
CREATE INDEX IF NOT EXISTS idx_testimonials_practice_area_id ON public.testimonials (practice_area_id);

-- ---------------------------------------------------------------------------
-- 2. Split redundant FOR ALL policies on relation tables.
-- The active-staff SELECT policies remain unchanged. The write predicates below
-- are copied exactly from the previous FOR ALL policies.
-- ---------------------------------------------------------------------------

-- article_categories
DROP POLICY IF EXISTS "article_categories_manage_staff" ON public.article_categories;
CREATE POLICY "article_categories_insert_staff"
  ON public.article_categories FOR INSERT TO authenticated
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
CREATE POLICY "article_categories_update_staff"
  ON public.article_categories FOR UPDATE TO authenticated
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
CREATE POLICY "article_categories_delete_staff"
  ON public.article_categories FOR DELETE TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND EXISTS (
        SELECT 1 FROM public.legal_articles AS a
        WHERE a.id = article_id AND a.status IN ('draft', 'in_review')
      )
    )
  );

-- article_practice_areas
DROP POLICY IF EXISTS "article_practice_areas_manage_staff" ON public.article_practice_areas;
CREATE POLICY "article_practice_areas_insert_staff"
  ON public.article_practice_areas FOR INSERT TO authenticated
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
CREATE POLICY "article_practice_areas_update_staff"
  ON public.article_practice_areas FOR UPDATE TO authenticated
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
CREATE POLICY "article_practice_areas_delete_staff"
  ON public.article_practice_areas FOR DELETE TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND EXISTS (
        SELECT 1 FROM public.legal_articles AS a
        WHERE a.id = article_id AND a.status IN ('draft', 'in_review')
      )
    )
  );

-- blog_categories
DROP POLICY IF EXISTS "blog_categories_manage_staff" ON public.blog_categories;
CREATE POLICY "blog_categories_insert_staff"
  ON public.blog_categories FOR INSERT TO authenticated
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
CREATE POLICY "blog_categories_update_staff"
  ON public.blog_categories FOR UPDATE TO authenticated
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
CREATE POLICY "blog_categories_delete_staff"
  ON public.blog_categories FOR DELETE TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND EXISTS (
        SELECT 1 FROM public.blog_posts AS b
        WHERE b.id = blog_post_id AND b.status IN ('draft', 'in_review')
      )
    )
  );

-- lawyer_practice_areas
DROP POLICY IF EXISTS "lawyer_practice_areas_manage_staff" ON public.lawyer_practice_areas;
CREATE POLICY "lawyer_practice_areas_insert_staff"
  ON public.lawyer_practice_areas FOR INSERT TO authenticated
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
CREATE POLICY "lawyer_practice_areas_update_staff"
  ON public.lawyer_practice_areas FOR UPDATE TO authenticated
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
CREATE POLICY "lawyer_practice_areas_delete_staff"
  ON public.lawyer_practice_areas FOR DELETE TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND EXISTS (
        SELECT 1 FROM public.lawyers AS l
        WHERE l.id = lawyer_id AND l.status IN ('draft', 'in_review')
      )
    )
  );

-- video_practice_areas
DROP POLICY IF EXISTS "video_practice_areas_manage_staff" ON public.video_practice_areas;
CREATE POLICY "video_practice_areas_insert_staff"
  ON public.video_practice_areas FOR INSERT TO authenticated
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
CREATE POLICY "video_practice_areas_update_staff"
  ON public.video_practice_areas FOR UPDATE TO authenticated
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
CREATE POLICY "video_practice_areas_delete_staff"
  ON public.video_practice_areas FOR DELETE TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND EXISTS (
        SELECT 1 FROM public.educational_videos AS v
        WHERE v.id = video_id AND v.status IN ('draft', 'in_review')
      )
    )
  );

-- video_related_articles
DROP POLICY IF EXISTS "video_related_articles_manage_staff" ON public.video_related_articles;
CREATE POLICY "video_related_articles_insert_staff"
  ON public.video_related_articles FOR INSERT TO authenticated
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
CREATE POLICY "video_related_articles_update_staff"
  ON public.video_related_articles FOR UPDATE TO authenticated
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
CREATE POLICY "video_related_articles_delete_staff"
  ON public.video_related_articles FOR DELETE TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_any_role(ARRAY['editor']::public.app_role[]))
      AND EXISTS (
        SELECT 1 FROM public.educational_videos AS v
        WHERE v.id = video_id AND v.status IN ('draft', 'in_review')
      )
    )
  );

-- ---------------------------------------------------------------------------
-- 3. Persistent, atomic deploy-hook cooldown independent of site_settings.
-- Only service_role can invoke the RPCs; the backing row is inaccessible via
-- Data API table grants and protected by RLS.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS private.publish_rebuild_state (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton = true),
  last_triggered_at timestamptz,
  lock_token uuid,
  lock_expires_at timestamptz
);

ALTER TABLE private.publish_rebuild_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.publish_rebuild_state FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.publish_rebuild_state FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.claim_publish_rebuild(
  p_claim_token uuid,
  p_cooldown_seconds integer,
  p_lock_seconds integer
)
RETURNS TABLE(allowed boolean, retry_after_seconds integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_last_triggered_at timestamptz;
  v_lock_expires_at timestamptz;
  v_retry integer;
BEGIN
  IF p_claim_token IS NULL
     OR p_cooldown_seconds IS NULL OR p_cooldown_seconds NOT BETWEEN 5 AND 3600
     OR p_lock_seconds IS NULL OR p_lock_seconds NOT BETWEEN 5 AND 3600 THEN
    RAISE EXCEPTION 'Invalid publish cooldown arguments' USING ERRCODE = '22023';
  END IF;

  INSERT INTO private.publish_rebuild_state(singleton)
  VALUES (true)
  ON CONFLICT (singleton) DO NOTHING;

  SELECT s.last_triggered_at, s.lock_expires_at
    INTO v_last_triggered_at, v_lock_expires_at
    FROM private.publish_rebuild_state AS s
   WHERE s.singleton = true
   FOR UPDATE;

  IF v_lock_expires_at IS NOT NULL AND v_lock_expires_at > v_now THEN
    v_retry := GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_lock_expires_at - v_now)))::integer);
    RETURN QUERY SELECT false, v_retry;
    RETURN;
  END IF;

  IF v_last_triggered_at IS NOT NULL
     AND v_last_triggered_at > v_now - pg_catalog.make_interval(secs => p_cooldown_seconds) THEN
    v_retry := GREATEST(
      1,
      CEIL(EXTRACT(EPOCH FROM (
        v_last_triggered_at + pg_catalog.make_interval(secs => p_cooldown_seconds) - v_now
      )))::integer
    );
    RETURN QUERY SELECT false, v_retry;
    RETURN;
  END IF;

  UPDATE private.publish_rebuild_state
     SET lock_token = p_claim_token,
         lock_expires_at = v_now + pg_catalog.make_interval(secs => p_lock_seconds)
   WHERE singleton = true;

  RETURN QUERY SELECT true, 0;
END;
$function$;

CREATE OR REPLACE FUNCTION public.complete_publish_rebuild(
  p_claim_token uuid,
  p_succeeded boolean
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_rows integer;
BEGIN
  IF p_claim_token IS NULL OR p_succeeded IS NULL THEN
    RAISE EXCEPTION 'Invalid publish cooldown completion arguments' USING ERRCODE = '22023';
  END IF;

  UPDATE private.publish_rebuild_state
     SET last_triggered_at = CASE
           WHEN p_succeeded THEN pg_catalog.clock_timestamp()
           ELSE last_triggered_at
         END,
         lock_token = NULL,
         lock_expires_at = NULL
   WHERE singleton = true
     AND lock_token = p_claim_token;

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows = 1;
END;
$function$;

REVOKE ALL ON FUNCTION public.claim_publish_rebuild(uuid, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_publish_rebuild(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_publish_rebuild(uuid, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_publish_rebuild(uuid, boolean) TO service_role;
