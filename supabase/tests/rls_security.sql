-- =============================================================================
-- Automated PostgreSQL / Supabase RLS Security Verification Suite
-- Project: Persian Law Firm Platform (Phase 4)
--
-- How to run against a DEVELOPMENT Supabase PostgreSQL database (never prod):
--   psql "$DEV_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_security.sql
--
-- Every test executes inside a single transaction that ends with ROLLBACK so
-- zero test fixtures remain in the database.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- Setup Synthetic Test Identities in auth.users & public.profiles
-- (Executed as postgres/service owner before switching roles via SET LOCAL ROLE)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_admin_id uuid    := 'aaaa0000-0000-4000-8000-000000000001';
  v_editor_id uuid   := 'aaaa0000-0000-4000-8000-000000000002';
  v_lawyer_id uuid   := 'aaaa0000-0000-4000-8000-000000000003';
  v_reviewer_id uuid := 'aaaa0000-0000-4000-8000-000000000004';
  v_inactive_id uuid := 'aaaa0000-0000-4000-8000-000000000005';
  v_lawyer_row uuid  := 'bbbb0000-0000-4000-8000-000000000001';
  v_other_lawyer uuid := 'bbbb0000-0000-4000-8000-000000000002';
BEGIN
  INSERT INTO auth.users (id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  VALUES
    (v_admin_id, 'authenticated', 'authenticated', 'rls-admin@test.local', '{"full_name":"RLS Admin"}'::jsonb, now(), now()),
    (v_editor_id, 'authenticated', 'authenticated', 'rls-editor@test.local', '{"full_name":"RLS Editor"}'::jsonb, now(), now()),
    (v_lawyer_id, 'authenticated', 'authenticated', 'rls-lawyer@test.local', '{"full_name":"RLS Lawyer"}'::jsonb, now(), now()),
    (v_reviewer_id, 'authenticated', 'authenticated', 'rls-reviewer@test.local', '{"full_name":"RLS Reviewer"}'::jsonb, now(), now()),
    (v_inactive_id, 'authenticated', 'authenticated', 'rls-inactive@test.local', '{"full_name":"RLS Inactive"}'::jsonb, now(), now());

  -- Verify trigger created default inactive reviewer profiles
  IF (SELECT count(*) FROM public.profiles WHERE id IN (v_admin_id, v_editor_id, v_lawyer_id, v_reviewer_id, v_inactive_id) AND role = 'reviewer' AND is_active = false) <> 5 THEN
    RAISE EXCEPTION 'FAIL: handle_new_user trigger did not create inactive reviewer profiles by default';
  END IF;

  -- Promote test accounts as migration/service owner
  UPDATE public.profiles SET role = 'admin', is_active = true WHERE id = v_admin_id;
  UPDATE public.profiles SET role = 'editor', is_active = true WHERE id = v_editor_id;
  UPDATE public.profiles SET role = 'lawyer', is_active = true WHERE id = v_lawyer_id;
  UPDATE public.profiles SET role = 'reviewer', is_active = true WHERE id = v_reviewer_id;
  -- v_inactive_id stays is_active = false

  -- Create linked lawyer record and unlinked second lawyer
  INSERT INTO public.lawyers (id, profile_id, slug, full_name, status, is_demo)
  VALUES
    (v_lawyer_row, v_lawyer_id, 'rls-test-lawyer-1', 'وکیل تست ۱', 'published', true),
    (v_other_lawyer, NULL, 'rls-test-lawyer-2', 'وکیل تست ۲', 'draft', true);

  -- Create published, in_review, and draft articles
  INSERT INTO public.legal_articles (id, slug, title, status, author_lawyer_id, created_by, is_demo)
  VALUES
    ('cccc0000-0000-4000-8000-000000000001', 'rls-pub-article', 'مقاله منتشرشده', 'published', v_lawyer_row, v_editor_id, true),
    ('cccc0000-0000-4000-8000-000000000002', 'rls-draft-article', 'مقاله پیش‌نویس', 'draft', v_lawyer_row, v_lawyer_id, true),
    ('cccc0000-0000-4000-8000-000000000003', 'rls-review-article', 'مقاله در حال بازبینی', 'in_review', v_other_lawyer, v_editor_id, true);

  -- Create two consultation requests (one assigned to v_lawyer_row, one to v_other_lawyer)
  INSERT INTO public.consultation_requests (id, full_name, phone, summary, privacy_consent, assigned_lawyer_id, internal_notes)
  VALUES
    ('dddd0000-0000-4000-8000-000000000001', 'موکل تست ۱', '09120000001', 'شرح موضوع حقوقی محرمانه شماره یک برای تست RLS', true, v_lawyer_row, 'یادداشت محرمانه داخلی ۱'),
    ('dddd0000-0000-4000-8000-000000000002', 'موکل تست ۲', '09120000002', 'شرح موضوع حقوقی محرمانه شماره دو برای تست RLS', true, v_other_lawyer, 'یادداشت محرمانه داخلی ۲');

  -- Create approved + pending comments
  INSERT INTO public.comments (id, target_type, target_id, author_name, author_email, body, status)
  VALUES
    ('eeee0000-0000-4000-8000-000000000001', 'article', 'cccc0000-0000-4000-8000-000000000001', 'کاربر تاییدشده', 'hidden1@example.com', 'دیدگاه تاییدشده جهت نمایش عمومی.', 'approved'),
    ('eeee0000-0000-4000-8000-000000000002', 'article', 'cccc0000-0000-4000-8000-000000000001', 'کاربر در انتظار', 'hidden2@example.com', 'دیدگاه در انتظار تایید.', 'pending');

  -- Create approved+consented vs unconsented testimonials
  INSERT INTO public.testimonials (id, client_label, quote, has_consent, is_approved, status, is_demo)
  VALUES
    ('ffff0000-0000-4000-8000-000000000001', 'موکل تاییدشده', 'بازخورد تاییدشده با رضایت کتبی.', true, true, 'published', true),
    ('ffff0000-0000-4000-8000-000000000002', 'موکل بدون رضایت', 'بازخورد منتشرنشده بدون رضایت.', false, true, 'published', true);

  -- Create audit log entry
  INSERT INTO public.activity_logs (id, actor_profile_id, action, entity_type, metadata)
  VALUES ('99990000-0000-4000-8000-000000000001', v_admin_id, 'rls.test.seed', 'system', '{}'::jsonb);
END
$$;

-- =============================================================================
-- TEST 1: ANON ROLE BOUNDARIES
-- =============================================================================
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.role', 'anon', true);
SELECT set_config('request.jwt.claim.sub', '', true);

DO $$
DECLARE
  v_cnt integer;
  v_denied boolean := false;
BEGIN
  -- 1a. Anon reads ONLY published articles (must NOT see draft or in_review)
  SELECT count(*) INTO v_cnt FROM public.legal_articles WHERE slug IN ('rls-pub-article', 'rls-draft-article', 'rls-review-article');
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAIL [anon]: Expected 1 published article, saw %', v_cnt;
  END IF;

  -- 1b. Anon must have ZERO access to profiles, consultation_requests, activity_logs
  BEGIN
    PERFORM * FROM public.profiles LIMIT 1;
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN
    RAISE EXCEPTION 'FAIL [anon]: Expected permission denied on public.profiles';
  END IF;

  v_denied := false;
  BEGIN
    PERFORM * FROM public.consultation_requests LIMIT 1;
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN
    RAISE EXCEPTION 'FAIL [anon]: Expected permission denied on public.consultation_requests';
  END IF;

  v_denied := false;
  BEGIN
    PERFORM * FROM public.activity_logs LIMIT 1;
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN
    RAISE EXCEPTION 'FAIL [anon]: Expected permission denied on public.activity_logs';
  END IF;

  -- 1c. Anon sees ONLY approved comments via public_comments and is DENIED author_email
  SELECT count(*) INTO v_cnt FROM public.public_comments WHERE target_id = 'cccc0000-0000-4000-8000-000000000001';
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAIL [anon]: Expected 1 approved comment, saw %', v_cnt;
  END IF;

  v_denied := false;
  BEGIN
    PERFORM author_email FROM public.comments LIMIT 1;
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN
    RAISE EXCEPTION 'FAIL [anon]: Expected column-level denial on comments.author_email';
  END IF;

  -- 1d. Anon sees ONLY approved + consented + published testimonials
  SELECT count(*) INTO v_cnt FROM public.public_testimonials WHERE id IN ('ffff0000-0000-4000-8000-000000000001', 'ffff0000-0000-4000-8000-000000000002');
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAIL [anon]: Expected 1 approved+consented testimonial, saw %', v_cnt;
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
  -- Inactive user cannot see articles or consultations
  SELECT count(*) INTO v_cnt FROM public.legal_articles;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL [inactive]: Expected 0 articles for inactive user, saw %', v_cnt;
  END IF;

  -- Inactive user CANNOT escalate own role or activate self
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
-- TEST 3: LAWYER ROLE (OWN DRAFTS + ASSIGNED CONSULTATIONS ONLY; NO SELF-PUBLISH)
-- =============================================================================
SELECT set_config('request.jwt.claim.sub', 'aaaa0000-0000-4000-8000-000000000003', true);

DO $$
DECLARE
  v_cnt integer;
  v_blocked boolean := false;
BEGIN
  -- Lawyer sees ONLY their assigned consultation request (1 of 2)
  SELECT count(*) INTO v_cnt FROM public.consultation_requests;
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAIL [lawyer]: Expected 1 assigned consultation, saw %', v_cnt;
  END IF;

  -- Lawyer cannot read activity_logs
  SELECT count(*) INTO v_cnt FROM public.activity_logs;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL [lawyer]: Expected 0 activity_logs, saw %', v_cnt;
  END IF;

  -- Lawyer can submit own draft to in_review
  UPDATE public.legal_articles SET status = 'in_review' WHERE id = 'cccc0000-0000-4000-8000-000000000002';

  -- Lawyer CANNOT directly publish own article
  BEGIN
    UPDATE public.legal_articles SET status = 'published' WHERE id = 'cccc0000-0000-4000-8000-000000000002';
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL [lawyer]: Direct self-publishing of legal_articles was NOT blocked';
  END IF;

  -- Lawyer CANNOT escalate own role
  v_blocked := false;
  BEGIN
    UPDATE public.profiles SET role = 'admin' WHERE id = 'aaaa0000-0000-4000-8000-000000000003';
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL [lawyer]: Role escalation on profiles was NOT blocked';
  END IF;
END
$$;

-- =============================================================================
-- TEST 4: REVIEWER ROLE (REVIEW IN_REVIEW + MODERATE COMMENTS; NO DELETE/CONSULTATIONS)
-- =============================================================================
SELECT set_config('request.jwt.claim.sub', 'aaaa0000-0000-4000-8000-000000000004', true);

DO $$
DECLARE
  v_cnt integer;
BEGIN
  -- Reviewer sees ZERO consultation requests
  SELECT count(*) INTO v_cnt FROM public.consultation_requests;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL [reviewer]: Expected 0 consultation_requests, saw %', v_cnt;
  END IF;

  -- Reviewer can approve in_review article & moderate pending comment
  UPDATE public.legal_articles SET status = 'published' WHERE id = 'cccc0000-0000-4000-8000-000000000003';
  UPDATE public.comments SET status = 'approved' WHERE id = 'eeee0000-0000-4000-8000-000000000002';

  -- Reviewer cannot delete articles (0 rows affected under RLS)
  DELETE FROM public.legal_articles WHERE id = 'cccc0000-0000-4000-8000-000000000003';
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL [reviewer]: Reviewer unexpectedly deleted an article';
  END IF;
END
$$;

-- =============================================================================
-- TEST 5: ADMIN ROLE (FULL MANAGEMENT + IMMUTABLE AUDIT LOGS)
-- =============================================================================
SELECT set_config('request.jwt.claim.sub', 'aaaa0000-0000-4000-8000-000000000001', true);

DO $$
DECLARE
  v_cnt integer;
BEGIN
  -- Admin sees all 2 consultation requests & audit logs
  SELECT count(*) INTO v_cnt FROM public.consultation_requests;
  IF v_cnt <> 2 THEN
    RAISE EXCEPTION 'FAIL [admin]: Expected 2 consultation_requests, saw %', v_cnt;
  END IF;

  SELECT count(*) INTO v_cnt FROM public.activity_logs;
  IF v_cnt < 1 THEN
    RAISE EXCEPTION 'FAIL [admin]: Expected >= 1 activity_logs, saw %', v_cnt;
  END IF;

  -- Admin cannot delete immutable activity_logs (0 rows affected under RLS)
  DELETE FROM public.activity_logs WHERE id = '99990000-0000-4000-8000-000000000001';
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL [admin]: activity_logs was mutable (delete succeeded)';
  END IF;
END
$$;

DO $$
BEGIN
  RAISE NOTICE 'ALL PHASE 4 RLS SECURITY TESTS PASSED — rolling back synthetic fixtures.';
END
$$;

ROLLBACK;
