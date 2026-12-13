-- =============================================================================
-- Migration 010: Restrict authenticated access to the internal Mux digest
-- Forward-only. Preserve SELECT access to all other educational video columns.
-- =============================================================================

-- A column-level REVOKE cannot override a table-level SELECT grant. Remove the
-- table-level grant from authenticated, then grant the existing table columns
-- individually except the internal webhook replay digest. This preserves the
-- security-invoker public view, whose selected columns remain readable.
REVOKE SELECT ON TABLE public.educational_videos
  FROM authenticated;

REVOKE SELECT (last_mux_event_digest)
  ON TABLE public.educational_videos
  FROM authenticated;

DO $migration$
DECLARE
  v_selectable_columns text;
BEGIN
  SELECT pg_catalog.string_agg(
           pg_catalog.format('%I', column_name),
           ', ' ORDER BY ordinal_position
         )
    INTO v_selectable_columns
    FROM information_schema.columns
   WHERE table_schema = 'public'
     AND table_name = 'educational_videos'
     AND column_name <> 'last_mux_event_digest';

  IF v_selectable_columns IS NULL THEN
    RAISE EXCEPTION 'No selectable educational_videos columns were found.';
  END IF;

  EXECUTE pg_catalog.format(
    'GRANT SELECT (%s) ON TABLE public.educational_videos TO authenticated',
    v_selectable_columns
  );
END;
$migration$;

-- Expected:
-- has_table_privilege('authenticated', 'public.educational_videos', 'SELECT') = false
-- has_column_privilege('authenticated', 'public.educational_videos', 'last_mux_event_digest', 'SELECT') = false
-- has_column_privilege('authenticated', 'public.educational_videos', 'title', 'SELECT') = true
-- service_role retains table-level SELECT.
