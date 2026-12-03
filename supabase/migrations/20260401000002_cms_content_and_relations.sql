-- =============================================================================
-- Migration 002: CMS Content Tables, Relationship Join Tables & Operational Tables
-- Project: Persian Law Firm Platform (Phase 4 — Supabase Database & Security Foundation)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Table 9: public.categories
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  scope public.category_scope NOT NULL DEFAULT 'shared',
  sort_order integer NOT NULL DEFAULT 0,
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT categories_slug_format CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')
);

CREATE INDEX IF NOT EXISTS idx_categories_scope_sort
  ON public.categories (scope, sort_order ASC);

DROP TRIGGER IF EXISTS trg_categories_set_updated_at ON public.categories;
CREATE TRIGGER trg_categories_set_updated_at
  BEFORE UPDATE ON public.categories
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Table 10: public.tags
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT tags_slug_format CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')
);

DROP TRIGGER IF EXISTS trg_tags_set_updated_at ON public.tags;
CREATE TRIGGER trg_tags_set_updated_at
  BEFORE UPDATE ON public.tags
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Table 4: public.practice_areas
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.practice_areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  display_order integer NOT NULL DEFAULT 1,
  title text NOT NULL,
  english_subtitle text NOT NULL DEFAULT '',
  summary text NOT NULL DEFAULT '',
  intro text NOT NULL DEFAULT '',
  editorial_layout public.editorial_layout_type NOT NULL DEFAULT 'split',
  scope_of_services jsonb NOT NULL DEFAULT '[]'::jsonb,
  matters_handled jsonb NOT NULL DEFAULT '[]'::jsonb,
  firm_approach jsonb NOT NULL DEFAULT '[]'::jsonb,
  key_deliverables jsonb NOT NULL DEFAULT '[]'::jsonb,
  cover_media_id uuid REFERENCES public.media_metadata (id) ON DELETE SET NULL,
  status public.publication_status NOT NULL DEFAULT 'draft',
  featured boolean NOT NULL DEFAULT false,
  is_demo boolean NOT NULL DEFAULT false,
  seo_title text NOT NULL DEFAULT '',
  seo_description text NOT NULL DEFAULT '',
  published_at timestamptz,
  created_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  reviewed_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT practice_areas_slug_format CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  CONSTRAINT practice_areas_scope_array CHECK (jsonb_typeof(scope_of_services) = 'array'),
  CONSTRAINT practice_areas_matters_array CHECK (jsonb_typeof(matters_handled) = 'array'),
  CONSTRAINT practice_areas_approach_array CHECK (jsonb_typeof(firm_approach) = 'array'),
  CONSTRAINT practice_areas_deliverables_array CHECK (jsonb_typeof(key_deliverables) = 'array')
);

CREATE INDEX IF NOT EXISTS idx_practice_areas_status_order
  ON public.practice_areas (status, display_order ASC);
CREATE INDEX IF NOT EXISTS idx_practice_areas_featured
  ON public.practice_areas (featured, status);

DROP TRIGGER IF EXISTS trg_practice_areas_set_updated_at ON public.practice_areas;
CREATE TRIGGER trg_practice_areas_set_updated_at
  BEFORE UPDATE ON public.practice_areas
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Table 5: public.lawyers
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.lawyers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid UNIQUE REFERENCES public.profiles (id) ON DELETE SET NULL,
  slug text NOT NULL UNIQUE,
  full_name text NOT NULL,
  english_name text NOT NULL DEFAULT '',
  role_title text NOT NULL DEFAULT '',
  seniority_label text NOT NULL DEFAULT '',
  short_bio text NOT NULL DEFAULT '',
  full_bio jsonb NOT NULL DEFAULT '[]'::jsonb,
  focus_areas jsonb NOT NULL DEFAULT '[]'::jsonb,
  education jsonb NOT NULL DEFAULT '[]'::jsonb,
  experience jsonb NOT NULL DEFAULT '[]'::jsonb,
  memberships jsonb NOT NULL DEFAULT '[]'::jsonb,
  languages jsonb NOT NULL DEFAULT '[]'::jsonb,
  public_email text,
  public_phone text,
  portrait_media_id uuid REFERENCES public.media_metadata (id) ON DELETE SET NULL,
  verified_credentials boolean NOT NULL DEFAULT false,
  status public.publication_status NOT NULL DEFAULT 'draft',
  featured boolean NOT NULL DEFAULT false,
  is_demo boolean NOT NULL DEFAULT false,
  seo_title text NOT NULL DEFAULT '',
  seo_description text NOT NULL DEFAULT '',
  published_at timestamptz,
  created_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  reviewed_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT lawyers_slug_format CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  CONSTRAINT lawyers_full_bio_array CHECK (jsonb_typeof(full_bio) = 'array'),
  CONSTRAINT lawyers_focus_areas_array CHECK (jsonb_typeof(focus_areas) = 'array'),
  CONSTRAINT lawyers_education_array CHECK (jsonb_typeof(education) = 'array'),
  CONSTRAINT lawyers_experience_array CHECK (jsonb_typeof(experience) = 'array'),
  CONSTRAINT lawyers_memberships_array CHECK (jsonb_typeof(memberships) = 'array'),
  CONSTRAINT lawyers_languages_array CHECK (jsonb_typeof(languages) = 'array')
);

CREATE INDEX IF NOT EXISTS idx_lawyers_status_featured
  ON public.lawyers (status, featured DESC, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_lawyers_profile_id
  ON public.lawyers (profile_id);

DROP TRIGGER IF EXISTS trg_lawyers_set_updated_at ON public.lawyers;
CREATE TRIGGER trg_lawyers_set_updated_at
  BEFORE UPDATE ON public.lawyers
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Helper function linking authenticated staff profile -> lawyer record without recursion
CREATE OR REPLACE FUNCTION private.current_lawyer_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT l.id
  FROM public.lawyers AS l
  INNER JOIN public.profiles AS p ON p.id = l.profile_id
  WHERE l.profile_id = (SELECT auth.uid())
    AND p.is_active = true
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION private.current_lawyer_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.current_lawyer_id() TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Table 6: public.legal_articles
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.legal_articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  subtitle text NOT NULL DEFAULT '',
  excerpt text NOT NULL DEFAULT '',
  body_json jsonb NOT NULL DEFAULT '{"type":"doc","content":[]}'::jsonb,
  key_takeaways jsonb NOT NULL DEFAULT '[]'::jsonb,
  legal_disclaimer text NOT NULL DEFAULT '',
  reading_minutes integer NOT NULL DEFAULT 5 CHECK (reading_minutes > 0 AND reading_minutes <= 180),
  author_lawyer_id uuid REFERENCES public.lawyers (id) ON DELETE SET NULL,
  primary_category_id uuid REFERENCES public.categories (id) ON DELETE SET NULL,
  cover_media_id uuid REFERENCES public.media_metadata (id) ON DELETE SET NULL,
  status public.publication_status NOT NULL DEFAULT 'draft',
  featured boolean NOT NULL DEFAULT false,
  is_demo boolean NOT NULL DEFAULT false,
  seo_title text NOT NULL DEFAULT '',
  seo_description text NOT NULL DEFAULT '',
  published_at timestamptz,
  created_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  reviewed_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT legal_articles_slug_format CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  CONSTRAINT legal_articles_body_json_valid CHECK (jsonb_typeof(body_json) IN ('object', 'array')),
  CONSTRAINT legal_articles_takeaways_array CHECK (jsonb_typeof(key_takeaways) = 'array')
);

CREATE INDEX IF NOT EXISTS idx_legal_articles_status_published
  ON public.legal_articles (status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_legal_articles_author
  ON public.legal_articles (author_lawyer_id);
CREATE INDEX IF NOT EXISTS idx_legal_articles_category
  ON public.legal_articles (primary_category_id);
CREATE INDEX IF NOT EXISTS idx_legal_articles_created_by
  ON public.legal_articles (created_by);

DROP TRIGGER IF EXISTS trg_legal_articles_set_updated_at ON public.legal_articles;
CREATE TRIGGER trg_legal_articles_set_updated_at
  BEFORE UPDATE ON public.legal_articles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Table 7: public.blog_posts
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.blog_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  excerpt text NOT NULL DEFAULT '',
  body_json jsonb NOT NULL DEFAULT '{"type":"doc","content":[]}'::jsonb,
  reading_minutes integer NOT NULL DEFAULT 4 CHECK (reading_minutes > 0 AND reading_minutes <= 120),
  author_lawyer_id uuid REFERENCES public.lawyers (id) ON DELETE SET NULL,
  primary_category_id uuid REFERENCES public.categories (id) ON DELETE SET NULL,
  cover_media_id uuid REFERENCES public.media_metadata (id) ON DELETE SET NULL,
  status public.publication_status NOT NULL DEFAULT 'draft',
  featured boolean NOT NULL DEFAULT false,
  is_demo boolean NOT NULL DEFAULT false,
  seo_title text NOT NULL DEFAULT '',
  seo_description text NOT NULL DEFAULT '',
  published_at timestamptz,
  created_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  reviewed_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT blog_posts_slug_format CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  CONSTRAINT blog_posts_body_json_valid CHECK (jsonb_typeof(body_json) IN ('object', 'array'))
);

CREATE INDEX IF NOT EXISTS idx_blog_posts_status_published
  ON public.blog_posts (status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_blog_posts_author
  ON public.blog_posts (author_lawyer_id);
CREATE INDEX IF NOT EXISTS idx_blog_posts_category
  ON public.blog_posts (primary_category_id);
CREATE INDEX IF NOT EXISTS idx_blog_posts_created_by
  ON public.blog_posts (created_by);

DROP TRIGGER IF EXISTS trg_blog_posts_set_updated_at ON public.blog_posts;
CREATE TRIGGER trg_blog_posts_set_updated_at
  BEFORE UPDATE ON public.blog_posts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Table 8: public.educational_videos (Mux-ready streaming metadata)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.educational_videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  summary text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  key_takeaways jsonb NOT NULL DEFAULT '[]'::jsonb,
  primary_category_id uuid REFERENCES public.categories (id) ON DELETE SET NULL,
  presenter_lawyer_id uuid REFERENCES public.lawyers (id) ON DELETE SET NULL,
  cover_media_id uuid REFERENCES public.media_metadata (id) ON DELETE SET NULL,
  duration_display text NOT NULL DEFAULT '',
  duration_seconds integer CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  mux_upload_id text UNIQUE,
  mux_asset_id text UNIQUE,
  mux_playback_id text UNIQUE,
  processing_status public.video_processing_status NOT NULL DEFAULT 'draft',
  last_mux_event_id text,
  status public.publication_status NOT NULL DEFAULT 'draft',
  featured boolean NOT NULL DEFAULT false,
  is_demo boolean NOT NULL DEFAULT false,
  seo_title text NOT NULL DEFAULT '',
  seo_description text NOT NULL DEFAULT '',
  published_at timestamptz,
  created_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  reviewed_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT educational_videos_slug_format CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  CONSTRAINT educational_videos_takeaways_array CHECK (jsonb_typeof(key_takeaways) = 'array')
);

CREATE INDEX IF NOT EXISTS idx_educational_videos_status_published
  ON public.educational_videos (status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_educational_videos_presenter
  ON public.educational_videos (presenter_lawyer_id);
CREATE INDEX IF NOT EXISTS idx_educational_videos_processing
  ON public.educational_videos (processing_status);

DROP TRIGGER IF EXISTS trg_educational_videos_set_updated_at ON public.educational_videos;
CREATE TRIGGER trg_educational_videos_set_updated_at
  BEFORE UPDATE ON public.educational_videos
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Table 11: public.article_tags (M:N)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.article_tags (
  article_id uuid NOT NULL REFERENCES public.legal_articles (id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES public.tags (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  PRIMARY KEY (article_id, tag_id)
);

CREATE INDEX IF NOT EXISTS idx_article_tags_tag_id ON public.article_tags (tag_id);

-- -----------------------------------------------------------------------------
-- Table 12: public.blog_tags (M:N)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.blog_tags (
  blog_post_id uuid NOT NULL REFERENCES public.blog_posts (id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES public.tags (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  PRIMARY KEY (blog_post_id, tag_id)
);

CREATE INDEX IF NOT EXISTS idx_blog_tags_tag_id ON public.blog_tags (tag_id);

-- -----------------------------------------------------------------------------
-- Supporting Many-to-Many Relationship Join Tables
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.article_categories (
  article_id uuid NOT NULL REFERENCES public.legal_articles (id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.categories (id) ON DELETE CASCADE,
  PRIMARY KEY (article_id, category_id)
);
CREATE INDEX IF NOT EXISTS idx_article_categories_category_id ON public.article_categories (category_id);

CREATE TABLE IF NOT EXISTS public.blog_categories (
  blog_post_id uuid NOT NULL REFERENCES public.blog_posts (id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.categories (id) ON DELETE CASCADE,
  PRIMARY KEY (blog_post_id, category_id)
);
CREATE INDEX IF NOT EXISTS idx_blog_categories_category_id ON public.blog_categories (category_id);

CREATE TABLE IF NOT EXISTS public.lawyer_practice_areas (
  lawyer_id uuid NOT NULL REFERENCES public.lawyers (id) ON DELETE CASCADE,
  practice_area_id uuid NOT NULL REFERENCES public.practice_areas (id) ON DELETE CASCADE,
  PRIMARY KEY (lawyer_id, practice_area_id)
);
CREATE INDEX IF NOT EXISTS idx_lawyer_practice_areas_pa_id ON public.lawyer_practice_areas (practice_area_id);

CREATE TABLE IF NOT EXISTS public.article_practice_areas (
  article_id uuid NOT NULL REFERENCES public.legal_articles (id) ON DELETE CASCADE,
  practice_area_id uuid NOT NULL REFERENCES public.practice_areas (id) ON DELETE CASCADE,
  PRIMARY KEY (article_id, practice_area_id)
);
CREATE INDEX IF NOT EXISTS idx_article_practice_areas_pa_id ON public.article_practice_areas (practice_area_id);

CREATE TABLE IF NOT EXISTS public.video_practice_areas (
  video_id uuid NOT NULL REFERENCES public.educational_videos (id) ON DELETE CASCADE,
  practice_area_id uuid NOT NULL REFERENCES public.practice_areas (id) ON DELETE CASCADE,
  PRIMARY KEY (video_id, practice_area_id)
);
CREATE INDEX IF NOT EXISTS idx_video_practice_areas_pa_id ON public.video_practice_areas (practice_area_id);

CREATE TABLE IF NOT EXISTS public.video_related_articles (
  video_id uuid NOT NULL REFERENCES public.educational_videos (id) ON DELETE CASCADE,
  article_id uuid NOT NULL REFERENCES public.legal_articles (id) ON DELETE CASCADE,
  PRIMARY KEY (video_id, article_id)
);
CREATE INDEX IF NOT EXISTS idx_video_related_articles_article_id ON public.video_related_articles (article_id);

-- -----------------------------------------------------------------------------
-- Table 13: public.faqs
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.faqs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_slug text NOT NULL DEFAULT 'general',
  group_title text NOT NULL DEFAULT '',
  question text NOT NULL,
  answer text NOT NULL,
  practice_area_id uuid REFERENCES public.practice_areas (id) ON DELETE SET NULL,
  sort_order integer NOT NULL DEFAULT 0,
  status public.publication_status NOT NULL DEFAULT 'draft',
  is_demo boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_faqs_status_group_sort
  ON public.faqs (status, group_slug, sort_order ASC);
CREATE INDEX IF NOT EXISTS idx_faqs_practice_area
  ON public.faqs (practice_area_id);

DROP TRIGGER IF EXISTS trg_faqs_set_updated_at ON public.faqs;
CREATE TRIGGER trg_faqs_set_updated_at
  BEFORE UPDATE ON public.faqs
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Table 14: public.testimonials (Strict consent + moderation before public read)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.testimonials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_label text NOT NULL,
  client_role text NOT NULL DEFAULT '',
  quote text NOT NULL,
  practice_area_id uuid REFERENCES public.practice_areas (id) ON DELETE SET NULL,
  has_consent boolean NOT NULL DEFAULT false,
  is_approved boolean NOT NULL DEFAULT false,
  approved_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  approved_at timestamptz,
  status public.publication_status NOT NULL DEFAULT 'draft',
  is_demo boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_testimonials_public_visibility
  ON public.testimonials (status, is_approved, has_consent);

DROP TRIGGER IF EXISTS trg_testimonials_set_updated_at ON public.testimonials;
CREATE TRIGGER trg_testimonials_set_updated_at
  BEFORE UPDATE ON public.testimonials
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Table 15: public.case_studies (Anonymized & firm-verified legal matters)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.case_studies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  practice_area_id uuid REFERENCES public.practice_areas (id) ON DELETE SET NULL,
  summary text NOT NULL DEFAULT '',
  anonymized_outcome text NOT NULL DEFAULT '',
  body_json jsonb NOT NULL DEFAULT '{"type":"doc","content":[]}'::jsonb,
  verified_by_firm boolean NOT NULL DEFAULT false,
  status public.publication_status NOT NULL DEFAULT 'draft',
  is_demo boolean NOT NULL DEFAULT false,
  seo_title text NOT NULL DEFAULT '',
  seo_description text NOT NULL DEFAULT '',
  published_at timestamptz,
  created_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  reviewed_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT case_studies_slug_format CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  CONSTRAINT case_studies_body_json_valid CHECK (jsonb_typeof(body_json) IN ('object', 'array'))
);

CREATE INDEX IF NOT EXISTS idx_case_studies_status_verified
  ON public.case_studies (status, verified_by_firm, published_at DESC);

DROP TRIGGER IF EXISTS trg_case_studies_set_updated_at ON public.case_studies;
CREATE TRIGGER trg_case_studies_set_updated_at
  BEFORE UPDATE ON public.case_studies
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Table 16: public.offices
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.offices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  city text NOT NULL,
  role_label text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  postal_note text NOT NULL DEFAULT '',
  phone_display text NOT NULL DEFAULT '',
  phone_href text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  hours text NOT NULL DEFAULT '',
  appointment_note text NOT NULL DEFAULT '',
  services_available jsonb NOT NULL DEFAULT '[]'::jsonb,
  cover_media_id uuid REFERENCES public.media_metadata (id) ON DELETE SET NULL,
  sort_order integer NOT NULL DEFAULT 0,
  status public.publication_status NOT NULL DEFAULT 'draft',
  is_demo boolean NOT NULL DEFAULT false,
  seo_title text NOT NULL DEFAULT '',
  seo_description text NOT NULL DEFAULT '',
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT offices_slug_format CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  CONSTRAINT offices_services_array CHECK (jsonb_typeof(services_available) = 'array')
);

CREATE INDEX IF NOT EXISTS idx_offices_status_sort
  ON public.offices (status, sort_order ASC);

DROP TRIGGER IF EXISTS trg_offices_set_updated_at ON public.offices;
CREATE TRIGGER trg_offices_set_updated_at
  BEFORE UPDATE ON public.offices
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Table 17: public.consultation_requests (Strictly Private Client Intake)
--    Zero anon read/write via PostgREST; Phase 9 Netlify Function inserts via
--    SUPABASE_SECRET_KEY after Zod validation, Turnstile check & rate limiting.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.consultation_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  phone text NOT NULL,
  normalized_phone text NOT NULL DEFAULT '',
  email text,
  practice_area_slug text,
  preferred_contact_method text NOT NULL DEFAULT 'phone'
    CHECK (preferred_contact_method IN ('phone', 'email', 'in_person', 'video')),
  summary text NOT NULL,
  privacy_consent boolean NOT NULL CHECK (privacy_consent = true),
  status public.consultation_status NOT NULL DEFAULT 'new',
  assigned_lawyer_id uuid REFERENCES public.lawyers (id) ON DELETE SET NULL,
  internal_notes text NOT NULL DEFAULT '',
  ip_hash text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT consultation_full_name_len CHECK (char_length(trim(full_name)) >= 2),
  CONSTRAINT consultation_summary_len CHECK (char_length(trim(summary)) >= 10)
);

CREATE INDEX IF NOT EXISTS idx_consultation_requests_status_created
  ON public.consultation_requests (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_consultation_requests_assigned_lawyer
  ON public.consultation_requests (assigned_lawyer_id);

DROP TRIGGER IF EXISTS trg_consultation_requests_set_updated_at ON public.consultation_requests;
CREATE TRIGGER trg_consultation_requests_set_updated_at
  BEFORE UPDATE ON public.consultation_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Table 18: public.comments (Optional Moderated Visitor Comments — Off by Default)
--    Always defaults to 'pending'. Never auto-published. author_email stays private.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type public.comment_target_type NOT NULL,
  target_id uuid NOT NULL,
  author_name text NOT NULL,
  author_email text NOT NULL,
  body text NOT NULL,
  status public.comment_status NOT NULL DEFAULT 'pending',
  moderated_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  moderated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT comments_author_name_len CHECK (char_length(trim(author_name)) >= 2),
  CONSTRAINT comments_body_len CHECK (char_length(trim(body)) >= 5 AND char_length(body) <= 2000)
);

CREATE INDEX IF NOT EXISTS idx_comments_target_status
  ON public.comments (target_type, target_id, status, created_at DESC);

DROP TRIGGER IF EXISTS trg_comments_set_updated_at ON public.comments;
CREATE TRIGGER trg_comments_set_updated_at
  BEFORE UPDATE ON public.comments
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Table 19: public.activity_logs (Append-Only Staff Audit Trail)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_profile_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT activity_logs_metadata_object CHECK (jsonb_typeof(metadata) = 'object')
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_created_desc
  ON public.activity_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_actor
  ON public.activity_logs (actor_profile_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_entity
  ON public.activity_logs (entity_type, entity_id);
