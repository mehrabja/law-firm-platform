import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';
import { validateServerSupabaseEnv, type EnvRecord } from './env.js';

export type ServerSupabaseClient = SupabaseClient<Database>;

/**
 * Creates a privileged server-only Supabase client using SUPABASE_SECRET_KEY.
 *
 * SECURITY BOUNDARY:
 * - Intended exclusively for trusted server environments (Netlify Functions in Phases 7-9
 *   and privileged backend scripts).
 * - Refuses to initialize inside a browser runtime (`window` defined).
 * - Disables session persistence and URL token detection.
 */
export function createServerSupabaseClient(
  envOverride?: EnvRecord
): ServerSupabaseClient {
  if (typeof window !== 'undefined') {
    throw new Error(
      'Security violation: createServerSupabaseClient() cannot be called in a browser environment.'
    );
  }

  const runtimeEnv: EnvRecord =
    envOverride ??
    (typeof process !== 'undefined' && typeof process.env === 'object'
      ? (process.env as EnvRecord)
      : {});

  const config = validateServerSupabaseEnv(runtimeEnv);

  return createClient<Database>(config.url, config.secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
