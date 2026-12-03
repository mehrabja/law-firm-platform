-- =============================================================================
-- Migration 006: Phase 4.1.1 — Supabase Storage `owner_id` Correction (Forward-Only)
-- Project: Persian Law Firm Platform
--
-- Scope:
--   - Replaces the deprecated `storage.objects.owner` comparison introduced in
--     Migration 004 for the `private-documents` bucket with the current
--     Supabase Storage `owner_id` (text) column:
--       `owner_id = (SELECT auth.uid()::text)`
--   - Hardens `private-documents` INSERT so active lawyers may only upload objects
--     whose `owner_id` matches their own authenticated user ID.
--   - Preserves admin-only UPDATE and DELETE policies on `private-documents`.
--   - Leaves historical Migrations 001..005, bucket definitions, and `public-media`
--     policies completely untouched.
--
-- Operational Note:
--   In production and application code, always upload, move, and delete files
--   through the Supabase Storage API so the Storage service manages `owner_id`
--   and object metadata automatically. Never mutate `storage.objects` directly
--   from application code.
-- =============================================================================

-- Replace SELECT policy on `private-documents` using `owner_id`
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
        AND owner_id = (SELECT auth.uid()::text)
      )
    )
  );

-- Replace INSERT policy on `private-documents` so lawyers may only upload with their own `owner_id`
DROP POLICY IF EXISTS "private_documents_insert_admin_or_lawyer" ON storage.objects;
CREATE POLICY "private_documents_insert_admin_or_lawyer"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'private-documents'
    AND (
      (SELECT private.is_admin())
      OR (
        (SELECT private.has_any_role(ARRAY['lawyer']::public.app_role[]))
        AND owner_id = (SELECT auth.uid()::text)
      )
    )
  );
