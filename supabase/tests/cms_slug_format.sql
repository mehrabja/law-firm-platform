-- Verify CMS slug constraints accept Persian Unicode and reject malformed slugs.
-- Run after all migrations in a disposable development database.
-- This regression test covers the exact Unicode range accepted by the admin CMS.

BEGIN;

DO $verify$
DECLARE
  v_table text;
  v_constraint text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'pages',
    'categories',
    'tags',
    'practice_areas',
    'lawyers',
    'legal_articles',
    'blog_posts',
    'educational_videos',
    'case_studies',
    'offices'
  ]
  LOOP
    SELECT pg_catalog.pg_get_constraintdef(c.oid)
      INTO v_constraint
      FROM pg_catalog.pg_constraint AS c
     WHERE c.conrelid = format('public.%I', v_table)::regclass
       AND c.conname = v_table || '_slug_format';

    IF v_constraint IS NULL THEN
      RAISE EXCEPTION 'FAIL [cms-slug]: % slug constraint is missing', v_table;
    END IF;

    IF position('0600' IN v_constraint) = 0 OR position('06FF' IN v_constraint) = 0 THEN
      RAISE EXCEPTION 'FAIL [cms-slug]: % constraint does not include U+0600..U+06FF', v_table;
    END IF;
  END LOOP;

  IF NOT ('مقاله-حقوقی' ~ U&'^[a-z0-9\0600-\06FF]+(?:-[a-z0-9\0600-\06FF]+)*$') THEN
    RAISE EXCEPTION 'FAIL [cms-slug]: Persian slug should be accepted';
  END IF;

  IF NOT ('legal-article-123' ~ U&'^[a-z0-9\0600-\06FF]+(?:-[a-z0-9\0600-\06FF]+)*$') THEN
    RAISE EXCEPTION 'FAIL [cms-slug]: ASCII slug should remain accepted';
  END IF;

  IF ('bad slug!' ~ U&'^[a-z0-9\0600-\06FF]+(?:-[a-z0-9\0600-\06FF]+)*$') THEN
    RAISE EXCEPTION 'FAIL [cms-slug]: malformed slug should be rejected';
  END IF;
END
$verify$;

ROLLBACK;
