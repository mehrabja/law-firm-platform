-- =============================================================================
-- Automated PostgreSQL / Supabase RLS Security Verification Suite (Phase 4.1)
-- Project: Persian Law Firm Platform
--
-- How to run against a DEVELOPMENT Supabase PostgreSQL database (NEVER production):
--   psql "$DEV_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_security.sql
--
-- Prerequisites:
--   Migrations 001 through 010 must already be applied to the target dev database.
--
-- Every test runs inside a single transaction ending with ROLLBACK so zero
-- synthetic test fixtures remain in the database.
-- =============================================================================

BEGIN;

-- Migration 009 verification: the profile privilege guard must run as INVOKER.
DO $verify$
DECLARE
  v_security_definer boolean;
BEGIN
  SELECT p.prosecdef
    INTO v_security_definer
    FROM pg_catalog.pg_proc AS p
    JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
   WHERE n.nspname = 'private'
     AND p.proname = 'prevent_profile_privilege_escalation'
     AND pg_catalog.pg_get_function_identity_arguments(p.oid) = '';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'FAIL [profiles]: privilege-escalation trigger function is missing';
  END IF;

  IF v_security_definer IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'FAIL [profiles]: privilege-escalation trigger function must use SECURITY INVOKER';
  END IF;
END
$verify$;

-- Atomic sliding-window limiter verification (synthetic fingerprint; transaction rolls back).
DO $$
DECLARE
  v_first record;
  v_second record;
  v_blocked record;
  v_other_scope record;
BEGIN
  SELECT * INTO v_first
    FROM public.consume_public_rate_limit('consultation', repeat('a', 32), 2, 60);
  IF v_first.allowed IS DISTINCT FROM true OR v_first.request_count <> 1 THEN
    RAISE EXCEPTION 'FAIL [rate-limit]: First request should be allowed';
  END IF;

  SELECT * INTO v_second
    FROM public.consume_public_rate_limit('consultation', repeat('a', 32), 2, 60);
  IF v_second.allowed IS DISTINCT FROM true OR v_second.request_count <> 2 THEN
    RAISE EXCEPTION 'FAIL [rate-limit]: Second request should be allowed';
  END IF;

  SELECT * INTO v_blocked
    FROM public.consume_public_rate_limit('consultation', repeat('a', 32), 2, 60);
  IF v_blocked.allowed IS DISTINCT FROM false OR v_blocked.retry_after_seconds < 1 THEN
    RAISE EXCEPTION 'FAIL [rate-limit]: Third request should be blocked with a retry delay';
  END IF;

  SELECT * INTO v_other_scope
    FROM public.consume_public_rate_limit('comment', repeat('a', 32), 2, 60);
  IF v_other_scope.allowed IS DISTINCT FROM true OR v_other_scope.request_count <> 1 THEN
    RAISE EXCEPTION 'FAIL [rate-limit]: Scopes must be isolated';
  END IF;
END
$$;

-- Verify Migration 008's operational digest stays outside the public video view.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'educational_videos'
       AND column_name = 'last_mux_event_digest'
  ) THEN
    RAISE EXCEPTION 'FAIL [mux-digest]: Migration 008 column is missing';
  END IF;

  IF has_column_privilege('anon', 'public.educational_videos', 'last_mux_event_digest', 'SELECT') THEN
    RAISE EXCEPTION 'FAIL [mux-digest]: anon can read the operational digest column';
  END IF;

  IF has_column_privilege('authenticated', 'public.educational_videos', 'last_mux_event_digest', 'SELECT') THEN
    RAISE EXCEPTION 'FAIL [mux-digest]: authenticated can read the operational digest column';
  END IF;

  IF has_table_privilege('authenticated', 'public.educational_videos', 'SELECT') THEN
    RAISE EXCEPTION 'FAIL [mux-digest]: authenticated retains table-wide SELECT';
  END IF;

  IF NOT has_column_privilege('authenticated', 'public.educational_videos', 'title', 'SELECT') THEN
    RAISE EXCEPTION 'FAIL [mux-digest]: authenticated lost SELECT on safe content columns';
  END IF;

  IF NOT has_table_privilege('service_role', 'public.educational_videos', 'SELECT') THEN
    RAISE EXCEPTION 'FAIL [mux-digest]: service_role lost table-wide SELECT';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'public_educational_videos'
       AND column_name = 'last_mux_event_digest'
  ) THEN
    RAISE EXCEPTION 'FAIL [mux-digest]: operational digest leaked into public video view';
  END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- Setup Synthetic Test Identities, Content Fixtures (Non-Demo vs Demo, Draft vs
-- In-Review vs Published vs Archived), Join Rows & Storage Objects
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_admin_id uuid       := 'aaaa0000-0000-4000-8000-000000000001';
  v_editor_id uuid      := 'aaaa0000-0000-4000-8000-000000000002';
  v_lawyer_id uuid      := 'aaaa0000-0000-4000-8000-000000000003';
  v_lawyer2_id uuid     := 'aaaa0000-0000-4000-8000-000000000006';
  v_reviewer_id uuid    := 'aaaa0000-0000-4000-8000-000000000004';
  v_inactive_id uuid    := 'aaaa0000-0000-4000-8000-000000000005';

  v_lawyer1_row uuid    := 'bbbb0000-0000-4000-8000-000000000001';
  v_lawyer2_row uuid    := 'bbbb0000-0000-4000-8000-000000000002';
  v_lawyer_demo uuid    := 'bbbb0000-0000-4000-8000-000000000003';

  v_cat_real uuid       := '11110000-0000-4000-8000-000000000001';
  v_cat_demo uuid       := '11110000-0000-4000-8000-000000000002';
  v_tag_real uuid       := '22220000-0000-4000-8000-000000000001';
  v_tag_demo uuid       := '22220000-0000-4000-8000-000000000002';

  v_art_pub_real uuid   := 'cccc0000-0000-4000-8000-000000000001';
  v_art_pub_demo uuid   := 'cccc0000-0000-4000-8000-000000000002';
  v_art_draft_real uuid := 'cccc0000-0000-4000-8000-000000000003';
  v_art_review uuid     := 'cccc0000-0000-4000-8000-000000000004';
  v_art_archived uuid   := 'cccc0000-0000-4000-8000-000000000005';
  v_art_lawyer2 uuid    := 'cccc0000-0000-4000-8000-000000000006';
BEGIN
  -- 1. Auth Users & Profiles
  INSERT INTO auth.users (id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  VALUES
    (v_admin_id, 'authenticated', 'authenticated', 'rls-admin@test.local', '{"full_name":"RLS Admin"}'::jsonb, now(), now()),
    (v_editor_id, 'authenticated', 'authenticated', 'rls-editor@test.local', '{"full_name":"RLS Editor"}'::jsonb, now(), now()),
    (v_lawyer_id, 'authenticated', 'authenticated', 'rls-lawyer@test.local', '{"full_name":"RLS Lawyer 1"}'::jsonb, now(), now()),
    (v_lawyer2_id, 'authenticated', 'authenticated', 'rls-lawyer2@test.local', '{"full_name":"RLS Lawyer 2"}'::jsonb, now(), now()),
    (v_reviewer_id, 'authenticated', 'authenticated', 'rls-reviewer@test.local', '{"full_name":"RLS Reviewer"}'::jsonb, now(), now()),
    (v_inactive_id, 'authenticated', 'authenticated', 'rls-inactive@test.local', '{"full_name":"RLS Inactive"}'::jsonb, now(), now());

  IF (SELECT count(*) FROM public.profiles WHERE id IN (v_admin_id, v_editor_id, v_lawyer_id, v_lawyer2_id, v_reviewer_id, v_inactive_id) AND role = 'reviewer' AND is_active = false) <> 6 THEN
    RAISE EXCEPTION 'FAIL: handle_new_user trigger did not create inactive reviewer profiles by default';
  END IF;

  UPDATE public.profiles SET role = 'admin', is_active = true WHERE id = v_admin_id;
  UPDATE public.profiles SET role = 'editor', is_active = true WHERE id = v_editor_id;
  UPDATE public.profiles SET role = 'lawyer', is_active = true WHERE id = v_lawyer_id;
  UPDATE public.profiles SET role = 'lawyer', is_active = true WHERE id = v_lawyer2_id;
  UPDATE public.profiles SET role = 'reviewer', is_active = true WHERE id = v_reviewer_id;
  -- v_inactive_id intentionally stays is_active = false

  -- 2. Taxonomies (Real vs Demo)
  INSERT INTO public.categories (id, slug, name, scope, is_demo)
  VALUES
    (v_cat_real, 'rls-cat-real', 'دسته واقعی تست', 'article', false),
    (v_cat_demo, 'rls-cat-demo', 'دسته نمایشی تست', 'article', true);

  INSERT INTO public.tags (id, slug, name, is_demo)
  VALUES
    (v_tag_real, 'rls-tag-real', 'برچسب واقعی', false),
    (v_tag_demo, 'rls-tag-demo', 'برچسب نمایشی', true);

  -- 3. Lawyers (Published Non-Demo, Draft Non-Demo, Published Demo)
  INSERT INTO public.lawyers (id, profile_id, slug, full_name, status, is_demo, created_by)
  VALUES
    (v_lawyer1_row, v_lawyer_id, 'rls-lawyer-1', 'وکیل واقعی ۱', 'draft', false, v_admin_id),
    (v_lawyer2_row, v_lawyer2_id, 'rls-lawyer-2', 'وکیل واقعی ۲', 'published', false, v_admin_id),
    (v_lawyer_demo, NULL, 'rls-lawyer-demo', 'وکیل نمایشی', 'published', true, v_admin_id);

  -- 4. Legal Articles covering all lifecycle states + demo separation
  INSERT INTO public.legal_articles (id, slug, title, status, author_lawyer_id, primary_category_id, created_by, is_demo)
  VALUES
    (v_art_pub_real,   'rls-art-pub-real',   'مقاله منتشرشده واقعی',       'published', v_lawyer2_row, v_cat_real, v_admin_id, false),
    (v_art_pub_demo,   'rls-art-pub-demo',   'مقاله منتشرشده نمایشی',      'published', v_lawyer_demo, v_cat_demo, v_admin_id, true),
    (v_art_draft_real, 'rls-art-draft-real', 'پیش‌نویس وکیل ۱',             'draft',     v_lawyer1_row, v_cat_real, v_lawyer_id, false),
    (v_art_review,     'rls-art-review',     'مقاله در انتظار بررسی',       'in_review', v_lawyer1_row, v_cat_real, v_editor_id, false),
    (v_art_archived,   'rls-art-archived',   'مقاله آرشیوشده واقعی',        'archived',  v_lawyer2_row, v_cat_real, v_admin_id, false),
    (v_art_lawyer2,    'rls-art-lawyer2',    'پیش‌نویس وکیل ۲',             'draft',     v_lawyer2_row, v_cat_real, v_lawyer2_id, false);

  -- 5. Join rows (Real+Real vs Real+Demo vs Demo+Real)
  INSERT INTO public.article_tags (article_id, tag_id)
  VALUES
    (v_art_pub_real, v_tag_real), -- MUST be visible to anon
    (v_art_pub_real, v_tag_demo), -- MUST be hidden from anon (demo tag)
    (v_art_pub_demo, v_tag_real); -- MUST be hidden from anon (demo article)

  INSERT INTO public.article_categories (article_id, category_id)
  VALUES
    (v_art_pub_real, v_cat_real), -- MUST be visible to anon
    (v_art_pub_real, v_cat_demo), -- MUST be hidden from anon (demo category)
    (v_art_pub_demo, v_cat_real); -- MUST be hidden from anon (demo article)

  -- 6. Pages & FAQs (Published Non-Demo vs Published Demo vs Draft)
  INSERT INTO public.pages (id, slug, title, status, is_demo, author_profile_id)
  VALUES
    ('33330000-0000-4000-8000-000000000001', 'rls-page-pub-real', 'صفحه واقعی', 'published', false, v_admin_id),
    ('33330000-0000-4000-8000-000000000002', 'rls-page-pub-demo', 'صفحه نمایشی', 'published', true, v_admin_id),
    ('33330000-0000-4000-8000-000000000003', 'rls-page-draft',    'صفحه پیش‌نویس', 'draft', false, v_editor_id);

  INSERT INTO public.faqs (id, group_slug, question, answer, status, is_demo, created_by)
  VALUES
    ('44440000-0000-4000-8000-000000000001', 'rls', 'سوال واقعی', 'پاسخ واقعی', 'published', false, v_admin_id),
    ('44440000-0000-4000-8000-000000000002', 'rls', 'سوال نمایشی', 'پاسخ نمایشی', 'published', true, v_admin_id);

  -- 7. Consultation Requests (Assigned to Lawyer 1 vs Lawyer 2)
  INSERT INTO public.consultation_requests (id, full_name, phone, summary, privacy_consent, assigned_lawyer_id, internal_notes)
  VALUES
    ('dddd0000-0000-4000-8000-000000000001', 'موکل تست ۱', '09120000001', 'شرح موضوع حقوقی محرمانه شماره یک برای تست RLS', true, v_lawyer1_row, 'یادداشت محرمانه داخلی ۱'),
    ('dddd0000-0000-4000-8000-000000000002', 'موکل تست ۲', '09120000002', 'شرح موضوع حقوقی محرمانه شماره دو برای تست RLS', true, v_lawyer2_row, 'یادداشت محرمانه داخلی ۲');

  -- 8. Comments (Approved on Real vs Pending on Real vs Approved on Demo)
  INSERT INTO public.comments (id, target_type, target_id, author_name, author_email, body, status)
  VALUES
    ('eeee0000-0000-4000-8000-000000000001', 'article', v_art_pub_real, 'کاربر تاییدشده', 'hidden1@example.com', 'دیدگاه تاییدشده روی مقاله واقعی.', 'approved'),
    ('eeee0000-0000-4000-8000-000000000002', 'article', v_art_pub_real, 'کاربر در انتظار', 'hidden2@example.com', 'دیدگاه در انتظار تایید.', 'pending'),
    ('eeee0000-0000-4000-8000-000000000003', 'article', v_art_pub_demo, 'کاربر روی دمو', 'hidden3@example.com', 'دیدگاه روی مقاله نمایشی نباید دیده شود.', 'approved');

  -- 9. Testimonials (Approved+Consented Real vs Demo vs Unconsented)
  INSERT INTO public.testimonials (id, client_label, quote, has_consent, is_approved, status, is_demo, approved_by)
  VALUES
    ('ffff0000-0000-4000-8000-000000000001', 'موکل تاییدشده واقعی', 'بازخورد تاییدشده با رضایت کتبی.', true, true, 'published', false, v_admin_id),
    ('ffff0000-0000-4000-8000-000000000002', 'موکل نمایشی', 'بازخورد نمایشی نباید عمومی شود.', true, true, 'published', true, v_admin_id),
    ('ffff0000-0000-4000-8000-000000000003', 'موکل بدون رضایت', 'بازخورد بدون رضایت.', false, true, 'published', false, v_admin_id);

  -- 10. Audit Log
  INSERT INTO public.activity_logs (id, actor_profile_id, action, entity_type, metadata)
  VALUES ('99990000-0000-4000-8000-000000000001', v_admin_id, 'rls.test.seed', 'system', '{}'::jsonb);

  -- 11. Storage Objects (Isolated dev-test setup ONLY; real application uploads
  --     must always use the Supabase Storage API rather than direct table inserts)
  INSERT INTO storage.objects (id, bucket_id, name, owner_id, metadata)
  VALUES
    ('88880000-0000-4000-8000-000000000001', 'public-media',      'rls-test/public-cover.webp',   v_admin_id::text,   '{"mimetype":"image/webp"}'::jsonb),
    ('88880000-0000-4000-8000-000000000002', 'private-documents', 'rls-test/lawyer1-brief.pdf',   v_lawyer_id::text,  '{"mimetype":"application/pdf"}'::jsonb),
    ('88880000-0000-4000-8000-000000000003', 'private-documents', 'rls-test/lawyer2-brief.pdf',   v_lawyer2_id::text, '{"mimetype":"application/pdf"}'::jsonb);
END
$$;

-- =============================================================================
-- TEST 1: ANON ROLE BOUNDARIES (NON-DEMO, PUBLIC VIEWS, COLUMN GRANTS & STORAGE)
-- =============================================================================
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.role', 'anon', true);
SELECT set_config('request.jwt.claim.sub', '', true);

DO $$
DECLARE
  v_cnt integer;
  v_denied boolean;
BEGIN
  -- 1a. Public view & direct safe-column reads return ONLY published + non-demo rows
  SELECT count(*) INTO v_cnt FROM public.public_legal_articles WHERE slug LIKE 'rls-art-%';
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAIL [anon]: Expected 1 published non-demo article in public_legal_articles, saw %', v_cnt;
  END IF;

  SELECT count(*) INTO v_cnt FROM public.legal_articles WHERE slug LIKE 'rls-art-%';
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAIL [anon]: Expected 1 published non-demo article on base table, saw %', v_cnt;
  END IF;

  SELECT count(*) INTO v_cnt FROM public.public_pages WHERE slug LIKE 'rls-page-%';
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAIL [anon]: Expected 1 published non-demo page in public_pages, saw %', v_cnt;
  END IF;

  SELECT count(*) INTO v_cnt FROM public.public_faqs WHERE group_slug = 'rls';
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAIL [anon]: Expected 1 published non-demo FAQ in public_faqs, saw %', v_cnt;
  END IF;

  SELECT count(*) INTO v_cnt FROM public.public_lawyers WHERE slug LIKE 'rls-lawyer-%';
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAIL [anon]: Expected 1 published non-demo lawyer in public_lawyers, saw %', v_cnt;
  END IF;

  -- 1b. Join tables must validate BOTH parents are published & non-demo
  SELECT count(*) INTO v_cnt FROM public.article_tags WHERE article_id IN ('cccc0000-0000-4000-8000-000000000001', 'cccc0000-0000-4000-8000-000000000002');
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAIL [anon]: Expected 1 non-demo article_tags relation, saw %', v_cnt;
  END IF;

  SELECT count(*) INTO v_cnt FROM public.article_categories WHERE article_id IN ('cccc0000-0000-4000-8000-000000000001', 'cccc0000-0000-4000-8000-000000000002');
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAIL [anon]: Expected 1 non-demo article_categories relation, saw %', v_cnt;
  END IF;

  -- 1c. Testimonials require published + approved + consent + non-demo
  SELECT count(*) INTO v_cnt FROM public.public_testimonials WHERE id IN ('ffff0000-0000-4000-8000-000000000001', 'ffff0000-0000-4000-8000-000000000002', 'ffff0000-0000-4000-8000-000000000003');
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAIL [anon]: Expected 1 approved+consented non-demo testimonial, saw %', v_cnt;
  END IF;

  -- 1d. Comments show ONLY approved comments targeting published non-demo content
  SELECT count(*) INTO v_cnt FROM public.public_comments WHERE id IN ('eeee0000-0000-4000-8000-000000000001', 'eeee0000-0000-4000-8000-000000000002', 'eeee0000-0000-4000-8000-000000000003');
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAIL [anon]: Expected 1 approved comment on non-demo article, saw %', v_cnt;
  END IF;

  -- 1e. Direct anon queries to internal editorial / staff / PII columns MUST fail (42501)
  v_denied := false;
  BEGIN PERFORM created_by FROM public.legal_articles LIMIT 1; EXCEPTION WHEN insufficient_privilege THEN v_denied := true; END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL [anon]: legal_articles.created_by was readable by anon'; END IF;

  v_denied := false;
  BEGIN PERFORM reviewed_by FROM public.legal_articles LIMIT 1; EXCEPTION WHEN insufficient_privilege THEN v_denied := true; END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL [anon]: legal_articles.reviewed_by was readable by anon'; END IF;

  v_denied := false;
  BEGIN PERFORM profile_id FROM public.lawyers LIMIT 1; EXCEPTION WHEN insufficient_privilege THEN v_denied := true; END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL [anon]: lawyers.profile_id was readable by anon'; END IF;

  v_denied := false;
  BEGIN PERFORM approved_by FROM public.testimonials LIMIT 1; EXCEPTION WHEN insufficient_privilege THEN v_denied := true; END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL [anon]: testimonials.approved_by was readable by anon'; END IF;

  v_denied := false;
  BEGIN PERFORM author_email FROM public.comments LIMIT 1; EXCEPTION WHEN insufficient_privilege THEN v_denied := true; END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL [anon]: comments.author_email was readable by anon'; END IF;

  v_denied := false;
  BEGIN PERFORM mux_upload_id FROM public.educational_videos LIMIT 1; EXCEPTION WHEN insufficient_privilege THEN v_denied := true; END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL [anon]: educational_videos.mux_upload_id was readable by anon'; END IF;

  -- 1f. Private tables MUST deny anon completely
  v_denied := false;
  BEGIN PERFORM id FROM public.profiles LIMIT 1; EXCEPTION WHEN insufficient_privilege THEN v_denied := true; END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL [anon]: profiles was accessible to anon'; END IF;

  v_denied := false;
  BEGIN PERFORM id FROM public.consultation_requests LIMIT 1; EXCEPTION WHEN insufficient_privilege THEN v_denied := true; END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL [anon]: consultation_requests was accessible to anon'; END IF;

  v_denied := false;
  BEGIN PERFORM id FROM public.activity_logs LIMIT 1; EXCEPTION WHEN insufficient_privilege THEN v_denied := true; END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL [anon]: activity_logs was accessible to anon'; END IF;

  -- 1g. Storage: anon CAN read public-media, CANNOT read private-documents
  SELECT count(*) INTO v_cnt FROM storage.objects WHERE bucket_id = 'public-media' AND name = 'rls-test/public-cover.webp';
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAIL [anon]: Expected public-media object to be readable by anon';
  END IF;

  SELECT count(*) INTO v_cnt FROM storage.objects WHERE bucket_id = 'private-documents';
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL [anon]: Expected 0 private-documents objects for anon, saw %', v_cnt;
  END IF;
END
$$;

-- =============================================================================
-- TEST 2: INACTIVE AUTHENTICATED USER (ZERO STAFF PRIVILEGES + NO ESCALATION)
-- =============================================================================
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claim.sub', 'aaaa0000-0000-4000-8000-000000000005', true);

DO $$
DECLARE
  v_cnt integer;
  v_blocked boolean := false;
BEGIN
  SELECT count(*) INTO v_cnt FROM public.legal_articles;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL [inactive]: Expected 0 articles for inactive user, saw %', v_cnt;
  END IF;

  BEGIN
    UPDATE public.profiles SET role = 'admin', is_active = true WHERE id = 'aaaa0000-0000-4000-8000-000000000005';
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL [inactive]: Privilege escalation on profiles was NOT blocked';
  END IF;
END
$$;

-- =============================================================================
-- TEST 3: EDITOR ROLE (DRAFTS/IN_REVIEW ONLY; ZERO PUBLISHING/ARCHIVING)
-- =============================================================================
SELECT set_config('request.jwt.claim.sub', 'aaaa0000-0000-4000-8000-000000000002', true);

DO $$
DECLARE
  v_cnt integer;
  v_blocked boolean;
BEGIN
  -- 3a. Editor CAN create a draft article & edit draft/in_review records
  INSERT INTO public.legal_articles (slug, title, status, created_by, is_demo)
  VALUES ('rls-editor-draft-ok', 'پیش‌نویس ادیتور', 'draft', 'aaaa0000-0000-4000-8000-000000000002', false);

  UPDATE public.legal_articles
  SET status = 'in_review', title = 'ارسال برای بازبینی'
  WHERE slug = 'rls-editor-draft-ok';
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAIL [editor]: Editor could not update own draft to in_review';
  END IF;

  -- 3b. Editor CANNOT insert content directly as published or archived
  v_blocked := false;
  BEGIN
    INSERT INTO public.legal_articles (slug, title, status, is_demo)
    VALUES ('rls-editor-direct-pub', 'انتشار غیرمجاز', 'published', false);
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL [editor]: Direct INSERT as published on legal_articles was NOT blocked';
  END IF;

  v_blocked := false;
  BEGIN
    INSERT INTO public.practice_areas (slug, title, status, is_demo)
    VALUES ('rls-editor-pa-pub', 'تخصص منتشرشده غیرمجاز', 'published', false);
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL [editor]: Direct INSERT as published on practice_areas was NOT blocked';
  END IF;

  -- 3c. Editor CANNOT update draft/in_review row into published or archived
  v_blocked := false;
  BEGIN
    UPDATE public.legal_articles SET status = 'published' WHERE slug = 'rls-editor-draft-ok';
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL [editor]: UPDATE to published was NOT blocked';
  END IF;

  v_blocked := false;
  BEGIN
    UPDATE public.legal_articles SET status = 'archived' WHERE slug = 'rls-editor-draft-ok';
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL [editor]: UPDATE to archived was NOT blocked';
  END IF;

  -- 3d. Editor CANNOT edit already published or archived content (0 rows matched by USING)
  UPDATE public.legal_articles SET title = 'تغییر غیرمجاز مقاله منتشرشده' WHERE id = 'cccc0000-0000-4000-8000-000000000001';
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL [editor]: Editor unexpectedly edited an already published article';
  END IF;

  UPDATE public.legal_articles SET title = 'تغییر غیرمجاز مقاله آرشیوشده' WHERE id = 'cccc0000-0000-4000-8000-000000000005';
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL [editor]: Editor unexpectedly edited an archived article';
  END IF;

  -- 3e. Editor CANNOT escalate profile role or activation
  v_blocked := false;
  BEGIN
    UPDATE public.profiles SET role = 'admin' WHERE id = 'aaaa0000-0000-4000-8000-000000000002';
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL [editor]: Profile role escalation was NOT blocked';
  END IF;

  -- 3f. Editor (authenticated non-lawyer) sees 0 consultations and 0 private-documents, and CANNOT upload to private-documents
  SELECT count(*) INTO v_cnt FROM public.consultation_requests;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL [editor]: Expected 0 consultation_requests, saw %', v_cnt;
  END IF;

  SELECT count(*) INTO v_cnt FROM storage.objects WHERE bucket_id = 'private-documents';
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL [editor]: Expected 0 private-documents, saw %', v_cnt;
  END IF;

  v_blocked := false;
  BEGIN
    INSERT INTO storage.objects (bucket_id, name, owner_id, metadata)
    VALUES ('private-documents', 'rls-test/editor-blocked.pdf', 'aaaa0000-0000-4000-8000-000000000002', '{"mimetype":"application/pdf"}'::jsonb);
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL [editor]: Editor upload to private-documents was NOT blocked';
  END IF;
END
$$;

-- =============================================================================
-- TEST 4A: LAWYER 1 ROLE (OWN DRAFTS + OWN PRIVATE DOCS/CONSULTATIONS; NO SPOOFED UPLOAD)
-- =============================================================================
SELECT set_config('request.jwt.claim.sub', 'aaaa0000-0000-4000-8000-000000000003', true);

DO $$
DECLARE
  v_cnt integer;
  v_blocked boolean;
BEGIN
  -- 4a. Lawyer 1 sees ONLY their own assigned consultation (1 of 2)
  SELECT count(*) INTO v_cnt FROM public.consultation_requests;
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAIL [lawyer1]: Expected 1 assigned consultation, saw %', v_cnt;
  END IF;

  -- 4b. Lawyer 1 CAN read own private document and CANNOT read Lawyer 2's private document
  SELECT count(*) INTO v_cnt FROM storage.objects
  WHERE bucket_id = 'private-documents' AND name = 'rls-test/lawyer1-brief.pdf';
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAIL [lawyer1]: Lawyer 1 could not read own private document';
  END IF;

  SELECT count(*) INTO v_cnt FROM storage.objects
  WHERE bucket_id = 'private-documents' AND name = 'rls-test/lawyer2-brief.pdf';
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL [lawyer1]: Lawyer 1 unexpectedly read Lawyer 2 private document';
  END IF;

  -- 4c. Lawyer 1 CAN upload a private document with own owner_id, CANNOT spoof another user's owner_id
  INSERT INTO storage.objects (bucket_id, name, owner_id, metadata)
  VALUES ('private-documents', 'rls-test/lawyer1-own-upload.pdf', 'aaaa0000-0000-4000-8000-000000000003', '{"mimetype":"application/pdf"}'::jsonb);

  v_blocked := false;
  BEGIN
    INSERT INTO storage.objects (bucket_id, name, owner_id, metadata)
    VALUES ('private-documents', 'rls-test/lawyer1-spoofed-owner.pdf', 'aaaa0000-0000-4000-8000-000000000006', '{"mimetype":"application/pdf"}'::jsonb);
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL [lawyer1]: Uploading private-documents object with another user owner_id was NOT blocked';
  END IF;

  -- 4d. Lawyer 1 CAN edit own draft profile and own draft article
  UPDATE public.lawyers SET short_bio = 'به‌روزرسانی معرفی توسط خود وکیل' WHERE id = 'bbbb0000-0000-4000-8000-000000000001';
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAIL [lawyer1]: Lawyer 1 could not update own draft lawyer profile';
  END IF;

  UPDATE public.legal_articles SET status = 'in_review' WHERE id = 'cccc0000-0000-4000-8000-000000000003';
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAIL [lawyer1]: Lawyer 1 could not submit own draft to in_review';
  END IF;

  -- 4e. Lawyer 1 CANNOT edit another lawyer's draft content
  UPDATE public.legal_articles SET title = 'تغییر غیرمجاز مقاله وکیل دیگر' WHERE id = 'cccc0000-0000-4000-8000-000000000006';
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL [lawyer1]: Lawyer 1 unexpectedly edited another lawyer draft';
  END IF;

  -- 4f. Lawyer 1 CANNOT publish or archive own article
  v_blocked := false;
  BEGIN
    UPDATE public.legal_articles SET status = 'published' WHERE id = 'cccc0000-0000-4000-8000-000000000003';
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL [lawyer1]: Lawyer 1 direct publish was NOT blocked';
  END IF;

  v_blocked := false;
  BEGIN
    UPDATE public.legal_articles SET status = 'archived' WHERE id = 'cccc0000-0000-4000-8000-000000000003';
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL [lawyer1]: Lawyer 1 archive was NOT blocked';
  END IF;
END
$$;

-- =============================================================================
-- TEST 4B: LAWYER 2 CROSS-TENANT PRIVATE DOCUMENT ISOLATION
-- =============================================================================
SELECT set_config('request.jwt.claim.sub', 'aaaa0000-0000-4000-8000-000000000006', true);

DO $$
DECLARE
  v_cnt integer;
BEGIN
  -- Lawyer 2 CAN read own private document
  SELECT count(*) INTO v_cnt FROM storage.objects
  WHERE bucket_id = 'private-documents' AND name = 'rls-test/lawyer2-brief.pdf';
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAIL [lawyer2]: Lawyer 2 could not read own private document';
  END IF;

  -- Lawyer 2 CANNOT read Lawyer 1's private documents
  SELECT count(*) INTO v_cnt FROM storage.objects
  WHERE bucket_id = 'private-documents' AND name IN ('rls-test/lawyer1-brief.pdf', 'rls-test/lawyer1-own-upload.pdf');
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL [lawyer2]: Lawyer 2 unexpectedly read Lawyer 1 private document(s)';
  END IF;
END
$$;

-- =============================================================================
-- TEST 5: REVIEWER ROLE (READ-ONLY REVIEW CONTENT; ZERO DIRECT PUBLISH/UPDATE)
-- =============================================================================
SELECT set_config('request.jwt.claim.sub', 'aaaa0000-0000-4000-8000-000000000004', true);

DO $$
DECLARE
  v_cnt integer;
BEGIN
  -- 5a. Reviewer CAN read in_review & published content, CANNOT see private drafts
  SELECT count(*) INTO v_cnt FROM public.legal_articles WHERE id = 'cccc0000-0000-4000-8000-000000000004';
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAIL [reviewer]: Reviewer could not read in_review article';
  END IF;

  SELECT count(*) INTO v_cnt FROM public.legal_articles WHERE id = 'cccc0000-0000-4000-8000-000000000006';
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL [reviewer]: Reviewer unexpectedly saw unsubmitted draft article';
  END IF;

  -- 5b. Reviewer CANNOT directly publish, archive, or update content fields (0 rows matched)
  UPDATE public.legal_articles SET status = 'published' WHERE id = 'cccc0000-0000-4000-8000-000000000004';
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL [reviewer]: Reviewer unexpectedly published an in_review article directly';
  END IF;

  UPDATE public.comments SET status = 'approved' WHERE id = 'eeee0000-0000-4000-8000-000000000002';
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL [reviewer]: Reviewer unexpectedly updated comments directly';
  END IF;

  -- 5c. Reviewer CANNOT delete content or read consultations
  DELETE FROM public.legal_articles WHERE id = 'cccc0000-0000-4000-8000-000000000004';
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL [reviewer]: Reviewer unexpectedly deleted an article';
  END IF;

  SELECT count(*) INTO v_cnt FROM public.consultation_requests;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL [reviewer]: Expected 0 consultation_requests, saw %', v_cnt;
  END IF;

  -- 5d. Reviewer (authenticated non-lawyer) sees 0 private-documents
  SELECT count(*) INTO v_cnt FROM storage.objects WHERE bucket_id = 'private-documents';
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL [reviewer]: Expected 0 private-documents, saw %', v_cnt;
  END IF;
END
$$;

-- =============================================================================
-- TEST 6: ADMIN ROLE (FULL MANAGEMENT, PUBLISH, NO SELF-DEMOTE, IMMUTABLE LOGS)
-- =============================================================================
SELECT set_config('request.jwt.claim.sub', 'aaaa0000-0000-4000-8000-000000000001', true);

DO $$
DECLARE
  v_cnt integer;
  v_blocked boolean;
BEGIN
  -- 6a. Admin CAN publish in_review content & see all consultations + all private docs (2 seeded + 1 uploaded by Lawyer 1)
  UPDATE public.legal_articles SET status = 'published' WHERE id = 'cccc0000-0000-4000-8000-000000000004';
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAIL [admin]: Admin could not publish in_review article';
  END IF;

  SELECT count(*) INTO v_cnt FROM public.consultation_requests;
  IF v_cnt <> 2 THEN
    RAISE EXCEPTION 'FAIL [admin]: Expected 2 consultation_requests, saw %', v_cnt;
  END IF;

  SELECT count(*) INTO v_cnt FROM storage.objects WHERE bucket_id = 'private-documents';
  IF v_cnt <> 3 THEN
    RAISE EXCEPTION 'FAIL [admin]: Expected 3 private-documents objects for admin, saw %', v_cnt;
  END IF;

  -- 6b. Admin CANNOT accidentally self-demote or self-deactivate
  v_blocked := false;
  BEGIN
    UPDATE public.profiles SET role = 'editor' WHERE id = 'aaaa0000-0000-4000-8000-000000000001';
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL [admin]: Admin self-demotion was NOT blocked';
  END IF;

  v_blocked := false;
  BEGIN
    UPDATE public.profiles SET is_active = false WHERE id = 'aaaa0000-0000-4000-8000-000000000001';
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL [admin]: Admin self-deactivation was NOT blocked';
  END IF;

  -- 6c. Admin CANNOT update or delete immutable activity_logs
  UPDATE public.activity_logs SET action = 'tampered' WHERE id = '99990000-0000-4000-8000-000000000001';
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL [admin]: activity_logs was mutable (UPDATE succeeded)';
  END IF;

  DELETE FROM public.activity_logs WHERE id = '99990000-0000-4000-8000-000000000001';
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL [admin]: activity_logs was mutable (DELETE succeeded)';
  END IF;
END
$$;

DO $$
BEGIN
  RAISE NOTICE 'ALL DATABASE SECURITY, RATE-LIMIT & MUX DEDUPLICATION TESTS PASSED — rolling back synthetic fixtures.';
END
$$;

ROLLBACK;
