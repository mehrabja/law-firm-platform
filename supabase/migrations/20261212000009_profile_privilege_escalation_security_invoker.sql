-- =============================================================================
-- Migration 009: Run the profile privilege-escalation guard as SECURITY INVOKER
-- Project: Persian Law Firm Platform
--
-- Why this is required:
--   The profile trigger must evaluate the caller's database role. SECURITY
--   DEFINER changes current_user to the function owner (commonly postgres),
--   which can make the elevated-role bypass apply to ordinary authenticated
--   users and defeat the privilege-escalation guard.
--
--   SECURITY INVOKER preserves the caller context. The private.is_admin()
--   helper remains SECURITY DEFINER so the trigger can safely check the
--   authoritative active-admin profile without recursive RLS evaluation.
--
-- Forward-only: replaces the function body in place. The existing trigger
-- remains attached to the same function and no table data is modified.
-- =============================================================================

CREATE OR REPLACE FUNCTION private.prevent_profile_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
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

COMMENT ON FUNCTION private.prevent_profile_privilege_escalation() IS
  'Profile trigger guard executed as SECURITY INVOKER so authenticated callers cannot bypass role and activation checks.';
