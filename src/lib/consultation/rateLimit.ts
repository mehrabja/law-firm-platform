import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../types/supabase.js';

export type PublicRateLimitScope = 'consultation' | 'comment';

export interface PublicRateLimitResult {
  readonly allowed: boolean;
  readonly retryAfterSeconds: number;
  readonly requestCount: number;
}

/**
 * Calls the atomic PostgreSQL sliding-window limiter.
 * The server Supabase client is privileged; browser clients must never call this.
 */
export async function consumePublicRateLimit(
  supabase: SupabaseClient<Database>,
  scope: PublicRateLimitScope,
  ipHash: string,
  maxRequests: number,
  windowSeconds: number,
): Promise<PublicRateLimitResult> {
  const { data, error } = await supabase.rpc('consume_public_rate_limit', {
    p_scope: scope,
    p_ip_hash: ipHash,
    p_max_requests: maxRequests,
    p_window_seconds: windowSeconds,
  });

  if (error || !data || data.length !== 1) {
    throw new Error('Atomic public rate-limit check failed.');
  }

  const result = data[0];
  if (
    typeof result.allowed !== 'boolean' ||
    !Number.isInteger(result.retry_after_seconds) ||
    !Number.isInteger(result.request_count)
  ) {
    throw new Error('Atomic public rate-limit response is malformed.');
  }

  return {
    allowed: result.allowed,
    retryAfterSeconds: result.retry_after_seconds,
    requestCount: result.request_count,
  };
}
