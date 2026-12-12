-- =============================================================================
-- Migration 009: Execute profile privilege guard as the invoking role
-- Project: Persian Law Firm Platform
--
-- The guard checks current_user to distinguish trusted SQL/service operations
-- from ordinary authenticated users. SECURITY DEFINER changes current_user to
-- the function owner, which can bypass the intended privilege-escalation check.
-- Keep the existing function body and trigger, but execute the trigger function
-- with the caller's privileges so current_user reflects the invoking database role.
-- =============================================================================

ALTER FUNCTION private.prevent_profile_privilege_escalation()
  SECURITY INVOKER;

-- Verification:
-- SELECT p.proname, p.prosecdef
-- FROM pg_proc AS p
-- JOIN pg_namespace AS n ON n.oid = p.pronamespace
-- WHERE n.nspname = 'private'
--   AND p.proname = 'prevent_profile_privilege_escalation';
-- Expected: prosecdef = false.
