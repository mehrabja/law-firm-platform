-- =============================================================================
-- Migration 001: Extensions, Private Security Schema, Enums, Core RBAC & Base Tables
-- Project: Persian Law Firm Platform (Phase 4 — Supabase Database & Security Foundation)
-- =============================================================================

-- Ensure cryptographic UUID/hashing helpers are available
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- -----------------------------------------------------------------------------
-- 1. Non-exposed Private Schema for Non-Recursive RLS Helpers
--    IMPORTANT: Never add `private` to Supabase PostgREST Exposed Schemas.
-- -----------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS private;

REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 2. Domain Enums (Strict PostgreSQL Types)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_role' AND typnamespace = 'public'::regnamespace) THEN
    CREATE TYPE public.app_role AS ENUM ('admin', 'editor', 'lawyer', 'reviewer');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'publication_status' AND typnamespace = 'public'::regnamespace) THEN
    CREATE TYPE public.publication_status AS ENUM ('draft', 'in_review', 'published', 'archived');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'consultation_status' AND typnamespace = 'public'::regnamespace) THEN
    CREATE TYPE public.consultation_status AS ENUM ('new', 'reviewing', 'contacted', 'completed', 'archived');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'comment_status' AND typnamespace = 'public'::regnamespace) THEN
    CREATE TYPE public.comment_status AS ENUM ('pending', 'approved', 'rejected', 'spam');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'comment_target_type' AND typnamespace = 'public'::regnamespace) THEN
    CREATE TYPE public.comment_target_type AS ENUM ('article', 'blog', 'video');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'video_processing_status' AND typnamespace = 'public'::regnamespace) THEN
    CREATE TYPE public.video_processing_status AS ENUM ('draft', 'uploading', 'processing', 'ready', 'errored');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'category_scope' AND typnamespace = 'public'::regnamespace) THEN
    CREATE TYPE public.category_scope AS ENUM ('article', 'blog', 'video', 'shared');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'media_visibility' AND typnamespace = 'public'::regnamespace) THEN
    CREATE TYPE public.media_visibility AS ENUM ('public', 'private');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'editorial_layout_type' AND typnamespace = 'public'::regnamespace) THEN
    CREATE TYPE public.editorial_layout_type AS ENUM ('split', 'monograph', 'band');
  END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- 3. Shared Trigger Function: Automatic updated_at Timestamp
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := timezone('utc', now());
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. Table 1: public.profiles (Linked 1:1 with auth.users)
--    Stores authoritative staff roles. Never trust auth.jwt() user_metadata.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  email text NOT NULL UNIQUE,
  role public.app_role NOT NULL DEFAULT 'reviewer',
  is_active boolean NOT NULL DEFAULT false,
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT profiles_email_not_blank CHECK (char_length(trim(email)) > 3)
);

CREATE INDEX IF NOT EXISTS idx_profiles_role_active
  ON public.profiles (role, is_active);

DROP TRIGGER IF EXISTS trg_profiles_set_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. Non-Recursive RBAC Helpers (SECURITY DEFINER in private schema)
--    Always invoke in RLS policies via `(select private.has_any_role(...))`
--    so PostgreSQL evaluates once per statement (initPlan) without recursion.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.current_user_role()
RETURNS public.app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.role
  FROM public.profiles AS p
  WHERE p.id = (SELECT auth.uid())
    AND p.is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.is_active_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS p
    WHERE p.id = (SELECT auth.uid())
      AND p.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION private.has_any_role(allowed_roles public.app_role[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS p
    WHERE p.id = (SELECT auth.uid())
      AND p.is_active = true
      AND p.role = ANY (allowed_roles)
  );
$$;

CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT private.has_any_role(ARRAY['admin']::public.app_role[]);
$$;

REVOKE ALL ON FUNCTION private.current_user_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_active_staff() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.has_any_role(public.app_role[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_admin() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION private.current_user_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_active_staff() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.has_any_role(public.app_role[]) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_admin() TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 6. Privilege Escalation Guard & New Auth User Sync Trigger
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.prevent_profile_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_jwt_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
BEGIN
  -- Allow superuser / postgres SQL migrations and explicit Supabase service_role operations
  IF current_user IN ('postgres', 'supabase_admin', 'service_role') OR v_jwt_role = 'service_role' THEN
    RETURN NEW;
  END IF;

  -- Block immutable primary key changes
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Modifying profile id is forbidden' USING ERRCODE = '42501';
  END IF;

  -- Only an active admin may change role or activation state
  IF (NEW.role IS DISTINCT FROM OLD.role OR NEW.is_active IS DISTINCT FROM OLD.is_active) THEN
    IF NOT private.is_admin() THEN
      RAISE EXCEPTION 'Only an active administrator may modify role or activation status'
        USING ERRCODE = '42501';
    END IF;

    -- Prevent an admin from accidentally locking themselves out by self-demoting or self-deactivating
    IF OLD.id = (SELECT auth.uid()) AND (NEW.role <> 'admin' OR NEW.is_active = false) THEN
      RAISE EXCEPTION 'Administrators cannot demote or deactivate their own account'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.prevent_profile_privilege_escalation() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_profiles_prevent_privilege_escalation ON public.profiles;
CREATE TRIGGER trg_profiles_prevent_privilege_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_profile_privilege_escalation();

-- Sync newly invited/created auth.users rows into public.profiles safely:
-- Default role is 'reviewer' and is_active is FALSE (zero permissions until activated by admin).
CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, role, is_active)
  VALUES (
    NEW.id,
    coalesce(nullif(trim(NEW.raw_user_meta_data ->> 'full_name'), ''), split_part(NEW.email, '@', 1)),
    lower(trim(NEW.email)),
    'reviewer'::public.app_role,
    false
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.handle_new_user() FROM PUBLIC;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION private.handle_new_user();

-- -----------------------------------------------------------------------------
-- 7. Table 2: public.site_settings (Singleton Firm Configuration)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.site_settings (
  id text PRIMARY KEY DEFAULT 'default',
  brand_name_fa text NOT NULL,
  brand_name_en text NOT NULL DEFAULT '',
  tagline_fa text NOT NULL DEFAULT '',
  legal_disclaimer_fa text NOT NULL DEFAULT '',
  primary_phone text NOT NULL DEFAULT '',
  primary_email text NOT NULL DEFAULT '',
  primary_address text NOT NULL DEFAULT '',
  office_hours text NOT NULL DEFAULT '',
  social_links jsonb NOT NULL DEFAULT '{}'::jsonb,
  navigation_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  seo_defaults jsonb NOT NULL DEFAULT '{}'::jsonb,
  prelaunch_mode boolean NOT NULL DEFAULT true,
  comments_enabled boolean NOT NULL DEFAULT false,
  last_publish_triggered_at timestamptz,
  updated_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT site_settings_singleton CHECK (id = 'default'),
  CONSTRAINT site_settings_social_links_object CHECK (jsonb_typeof(social_links) = 'object'),
  CONSTRAINT site_settings_navigation_object CHECK (jsonb_typeof(navigation_config) = 'object'),
  CONSTRAINT site_settings_seo_defaults_object CHECK (jsonb_typeof(seo_defaults) = 'object')
);

DROP TRIGGER IF EXISTS trg_site_settings_set_updated_at ON public.site_settings;
CREATE TRIGGER trg_site_settings_set_updated_at
  BEFORE UPDATE ON public.site_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 8. Table 20: public.media_metadata (Tracked Supabase Storage Assets)
--    Created before content tables so cover/portrait foreign keys reference it.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.media_metadata (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket_id text NOT NULL CHECK (bucket_id IN ('public-media', 'private-documents')),
  storage_path text NOT NULL UNIQUE,
  file_name text NOT NULL,
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes > 0),
  width integer CHECK (width IS NULL OR width > 0),
  height integer CHECK (height IS NULL OR height > 0),
  alt_text text NOT NULL DEFAULT '',
  caption text,
  visibility public.media_visibility NOT NULL DEFAULT 'public',
  uploaded_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT media_bucket_visibility_match CHECK (
    (bucket_id = 'public-media' AND visibility = 'public')
    OR (bucket_id = 'private-documents' AND visibility = 'private')
  )
);

CREATE INDEX IF NOT EXISTS idx_media_metadata_bucket_visibility
  ON public.media_metadata (bucket_id, visibility);
CREATE INDEX IF NOT EXISTS idx_media_metadata_uploaded_by
  ON public.media_metadata (uploaded_by);

DROP TRIGGER IF EXISTS trg_media_metadata_set_updated_at ON public.media_metadata;
CREATE TRIGGER trg_media_metadata_set_updated_at
  BEFORE UPDATE ON public.media_metadata
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 9. Table 3: public.pages (Editable Static CMS Pages — Home, About, Legal)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  subtitle text NOT NULL DEFAULT '',
  hero_section jsonb NOT NULL DEFAULT '{}'::jsonb,
  sections jsonb NOT NULL DEFAULT '[]'::jsonb,
  status public.publication_status NOT NULL DEFAULT 'draft',
  is_demo boolean NOT NULL DEFAULT false,
  seo_title text NOT NULL DEFAULT '',
  seo_description text NOT NULL DEFAULT '',
  published_at timestamptz,
  author_profile_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  reviewed_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT pages_slug_format CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  CONSTRAINT pages_hero_object CHECK (jsonb_typeof(hero_section) = 'object'),
  CONSTRAINT pages_sections_array CHECK (jsonb_typeof(sections) = 'array')
);

CREATE INDEX IF NOT EXISTS idx_pages_status_published
  ON public.pages (status, published_at DESC);

DROP TRIGGER IF EXISTS trg_pages_set_updated_at ON public.pages;
CREATE TRIGGER trg_pages_set_updated_at
  BEFORE UPDATE ON public.pages
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();
