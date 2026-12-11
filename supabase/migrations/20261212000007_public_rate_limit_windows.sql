-- =============================================================================
-- Migration 007: Atomic server-side public endpoint rate limiting
-- Forward-only. Does not alter existing content, RLS, or Storage policies.
-- =============================================================================

-- Keep only salted, one-way IP fingerprints. Raw client IPs are never stored.
CREATE TABLE IF NOT EXISTS public.public_rate_limit_windows (
  scope text NOT NULL,
  ip_hash text NOT NULL,
  request_timestamps timestamptz[] NOT NULL DEFAULT ARRAY[]::timestamptz[],
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT public_rate_limit_windows_pkey PRIMARY KEY (scope, ip_hash),
  CONSTRAINT public_rate_limit_windows_scope_check
    CHECK (scope IN ('consultation', 'comment')),
  CONSTRAINT public_rate_limit_windows_hash_check
    CHECK (ip_hash ~ '^[0-9a-f]{32}$'),
  CONSTRAINT public_rate_limit_windows_count_check
    CHECK (cardinality(request_timestamps) <= 50)
);

CREATE INDEX IF NOT EXISTS idx_public_rate_limit_windows_updated_at
  ON public.public_rate_limit_windows (updated_at);

ALTER TABLE public.public_rate_limit_windows ENABLE ROW LEVEL SECURITY;

-- No API role may read or mutate the backing rows directly.
REVOKE ALL ON TABLE public.public_rate_limit_windows
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.consume_public_rate_limit(
  p_scope text,
  p_ip_hash text,
  p_max_requests integer,
  p_window_seconds integer
)
RETURNS TABLE (
  allowed boolean,
  retry_after_seconds integer,
  request_count integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_stored timestamptz[];
  v_recent timestamptz[];
  v_oldest timestamptz;
  v_allowed boolean;
  v_retry_after integer := 0;
BEGIN
  IF p_scope IS NULL OR p_scope NOT IN ('consultation', 'comment') THEN
    RAISE EXCEPTION 'Invalid public rate-limit scope.' USING ERRCODE = '22023';
  END IF;

  IF p_ip_hash IS NULL OR p_ip_hash !~ '^[0-9a-f]{32}$' THEN
    RAISE EXCEPTION 'Invalid public rate-limit fingerprint.' USING ERRCODE = '22023';
  END IF;

  IF p_max_requests IS NULL OR p_max_requests NOT BETWEEN 1 AND 50 THEN
    RAISE EXCEPTION 'Invalid public rate-limit maximum.' USING ERRCODE = '22023';
  END IF;

  IF p_window_seconds IS NULL OR p_window_seconds NOT BETWEEN 1 AND 7200 THEN
    RAISE EXCEPTION 'Invalid public rate-limit window.' USING ERRCODE = '22023';
  END IF;

  -- Create the bucket row if needed, then serialize concurrent requests by
  -- locking that row. The subsequent read/filter/append/update is atomic.
  INSERT INTO public.public_rate_limit_windows AS current_window (
    scope,
    ip_hash,
    request_timestamps,
    updated_at
  )
  VALUES (
    p_scope,
    p_ip_hash,
    ARRAY[]::timestamptz[],
    v_now
  )
  ON CONFLICT (scope, ip_hash) DO NOTHING;

  SELECT current_window.request_timestamps
    INTO v_stored
    FROM public.public_rate_limit_windows AS current_window
   WHERE current_window.scope = p_scope
     AND current_window.ip_hash = p_ip_hash
   FOR UPDATE;

  SELECT COALESCE(
           pg_catalog.array_agg(recent.requested_at ORDER BY recent.requested_at),
           ARRAY[]::timestamptz[]
         )
    INTO v_recent
    FROM pg_catalog.unnest(v_stored) AS recent(requested_at)
   WHERE recent.requested_at > v_now - pg_catalog.make_interval(secs => p_window_seconds);

  IF pg_catalog.cardinality(v_recent) < p_max_requests THEN
    v_recent := pg_catalog.array_append(v_recent, v_now);
    v_allowed := true;
    v_retry_after := 0;
  ELSE
    v_allowed := false;
    SELECT min(recent.requested_at)
      INTO v_oldest
      FROM pg_catalog.unnest(v_recent) AS recent(requested_at);

    v_retry_after := GREATEST(
      1,
      pg_catalog.ceil(
        pg_catalog.extract(
          epoch FROM (
            v_oldest + pg_catalog.make_interval(secs => p_window_seconds) - v_now
          )
        )
      )::integer
    );
  END IF;

  UPDATE public.public_rate_limit_windows AS current_window
     SET request_timestamps = v_recent,
         updated_at = v_now
   WHERE current_window.scope = p_scope
     AND current_window.ip_hash = p_ip_hash;

  -- Bounded opportunistic cleanup; old, inactive fingerprints expire after 30 days.
  WITH stale AS (
    SELECT old_window.scope, old_window.ip_hash
      FROM public.public_rate_limit_windows AS old_window
     WHERE old_window.updated_at < v_now - interval '30 days'
     ORDER BY old_window.updated_at
     LIMIT 100
  )
  DELETE FROM public.public_rate_limit_windows AS expired
   USING stale
   WHERE expired.scope = stale.scope
     AND expired.ip_hash = stale.ip_hash
     AND expired.updated_at < v_now - interval '30 days';

  RETURN QUERY
  SELECT v_allowed, v_retry_after, pg_catalog.cardinality(v_recent);
END;
$function$;

-- PostgreSQL grants EXECUTE to PUBLIC by default; remove it explicitly.
REVOKE ALL ON FUNCTION public.consume_public_rate_limit(text, text, integer, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_public_rate_limit(text, text, integer, integer)
  TO service_role;
