-- Allow Persian/Arabic Unicode characters in CMS slugs.
-- Keep this constraint aligned with src/admin/cmsUtils.ts:isValidCmsSlug,
-- which accepts ASCII letters/digits and U+0600..U+06FF separated by hyphens.

ALTER TABLE public.pages
  DROP CONSTRAINT IF EXISTS pages_slug_format,
  ADD CONSTRAINT pages_slug_format
    CHECK (slug ~ U&'^[a-z0-9\0600-\06FF]+(?:-[a-z0-9\0600-\06FF]+)*$');

ALTER TABLE public.categories
  DROP CONSTRAINT IF EXISTS categories_slug_format,
  ADD CONSTRAINT categories_slug_format
    CHECK (slug ~ U&'^[a-z0-9\0600-\06FF]+(?:-[a-z0-9\0600-\06FF]+)*$');

ALTER TABLE public.tags
  DROP CONSTRAINT IF EXISTS tags_slug_format,
  ADD CONSTRAINT tags_slug_format
    CHECK (slug ~ U&'^[a-z0-9\0600-\06FF]+(?:-[a-z0-9\0600-\06FF]+)*$');

ALTER TABLE public.practice_areas
  DROP CONSTRAINT IF EXISTS practice_areas_slug_format,
  ADD CONSTRAINT practice_areas_slug_format
    CHECK (slug ~ U&'^[a-z0-9\0600-\06FF]+(?:-[a-z0-9\0600-\06FF]+)*$');

ALTER TABLE public.lawyers
  DROP CONSTRAINT IF EXISTS lawyers_slug_format,
  ADD CONSTRAINT lawyers_slug_format
    CHECK (slug ~ U&'^[a-z0-9\0600-\06FF]+(?:-[a-z0-9\0600-\06FF]+)*$');

ALTER TABLE public.legal_articles
  DROP CONSTRAINT IF EXISTS legal_articles_slug_format,
  ADD CONSTRAINT legal_articles_slug_format
    CHECK (slug ~ U&'^[a-z0-9\0600-\06FF]+(?:-[a-z0-9\0600-\06FF]+)*$');

ALTER TABLE public.blog_posts
  DROP CONSTRAINT IF EXISTS blog_posts_slug_format,
  ADD CONSTRAINT blog_posts_slug_format
    CHECK (slug ~ U&'^[a-z0-9\0600-\06FF]+(?:-[a-z0-9\0600-\06FF]+)*$');

ALTER TABLE public.educational_videos
  DROP CONSTRAINT IF EXISTS educational_videos_slug_format,
  ADD CONSTRAINT educational_videos_slug_format
    CHECK (slug ~ U&'^[a-z0-9\0600-\06FF]+(?:-[a-z0-9\0600-\06FF]+)*$');

ALTER TABLE public.case_studies
  DROP CONSTRAINT IF EXISTS case_studies_slug_format,
  ADD CONSTRAINT case_studies_slug_format
    CHECK (slug ~ U&'^[a-z0-9\0600-\06FF]+(?:-[a-z0-9\0600-\06FF]+)*$');

ALTER TABLE public.offices
  DROP CONSTRAINT IF EXISTS offices_slug_format,
  ADD CONSTRAINT offices_slug_format
    CHECK (slug ~ U&'^[a-z0-9\0600-\06FF]+(?:-[a-z0-9\0600-\06FF]+)*$');
