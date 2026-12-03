-- =============================================================================
-- Migration 004: Supabase Storage Buckets & Object-Level RLS Policies
-- Project: Persian Law Firm Platform (Phase 4 — Supabase Database & Security Foundation)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Provision Buckets with Explicit Public Flag, Size Caps & Allowed MIME Types
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'public-media',
  'public-media',
  true,
  10485760, -- 10 MB limit for editorial web photography & thumbnails
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'private-documents',
  'private-documents',
  false,
  20971520, -- 20 MB limit for confidential firm documents
  ARRAY[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- -----------------------------------------------------------------------------
-- 2. Storage Object RLS Policies — `public-media`
--    Public read for published images; restricted staff upload/update; admin delete.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "public_media_select_all" ON storage.objects;
CREATE POLICY "public_media_select_all"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'public-media');

DROP POLICY IF EXISTS "public_media_insert_staff" ON storage.objects;
CREATE POLICY "public_media_insert_staff"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'public-media'
    AND (SELECT private.has_any_role(ARRAY['admin', 'editor', 'lawyer']::public.app_role[]))
  );

DROP POLICY IF EXISTS "public_media_update_admin_editor" ON storage.objects;
CREATE POLICY "public_media_update_admin_editor"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'public-media'
    AND (SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[]))
  )
  WITH CHECK (
    bucket_id = 'public-media'
    AND (SELECT private.has_any_role(ARRAY['admin', 'editor']::public.app_role[]))
  );

DROP POLICY IF EXISTS "public_media_delete_admin_only" ON storage.objects;
CREATE POLICY "public_media_delete_admin_only"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'public-media'
    AND (SELECT private.is_admin())
  );

-- -----------------------------------------------------------------------------
-- 3. Storage Object RLS Policies — `private-documents`
--    Zero anon access. Strictly restricted to active admins and authorized lawyers
--    (lawyers may only read/upload within their own owner scope).
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "private_documents_select_admin_or_owner_lawyer" ON storage.objects;
CREATE POLICY "private_documents_select_admin_or_owner_lawyer"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'private-documents'
    AND (
      (SELECT private.is_admin())
      OR (
        (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
        AND owner = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS "private_documents_insert_admin_or_lawyer" ON storage.objects;
CREATE POLICY "private_documents_insert_admin_or_lawyer"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'private-documents'
    AND (SELECT private.has_any_role(ARRAY['admin', 'lawyer']::public.app_role[]))
  );

DROP POLICY IF EXISTS "private_documents_update_admin_only" ON storage.objects;
CREATE POLICY "private_documents_update_admin_only"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'private-documents'
    AND (SELECT private.is_admin())
  )
  WITH CHECK (
    bucket_id = 'private-documents'
    AND (SELECT private.is_admin())
  );

DROP POLICY IF EXISTS "private_documents_delete_admin_only" ON storage.objects;
CREATE POLICY "private_documents_delete_admin_only"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'private-documents'
    AND (SELECT private.is_admin())
  );
