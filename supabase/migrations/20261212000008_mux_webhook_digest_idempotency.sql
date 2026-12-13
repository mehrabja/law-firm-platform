-- =============================================================================
-- Migration 008: Preserve Mux event-ID and ID-less digest deduplication separately
-- Forward-only. Does not expose the server-side digest through public views.
-- =============================================================================

ALTER TABLE public.educational_videos
  ADD COLUMN IF NOT EXISTS last_mux_event_digest text;

COMMENT ON COLUMN public.educational_videos.last_mux_event_digest IS
  'Server-side SHA-256 digest for replay suppression of verified Mux webhook payloads without event IDs.';

-- Keep this operational fingerprint out of the public anonymous API. Existing
-- anonymous grants on educational_videos are column-scoped and do not include it.
REVOKE SELECT (last_mux_event_digest)
  ON TABLE public.educational_videos
  FROM PUBLIC, anon, authenticated;
