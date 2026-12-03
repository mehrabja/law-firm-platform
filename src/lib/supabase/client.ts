import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';
import {
  isPublicSupabaseConfigured,
  validatePublicSupabaseEnv,
  type EnvRecord,
} from './env';

export type TypedSupabaseClient = SupabaseClient<Database>;

function readDefaultPublicEnv(): EnvRecord {
  const metaEnv =
    typeof import.meta !== 'undefined' &&
    typeof (import.meta as { env?: EnvRecord }).env === 'object'
      ? (import.meta as { env: EnvRecord }).env
      : {};

  const nodeEnv =
    typeof process !== 'undefined' && typeof process.env === 'object'
      ? (process.env as EnvRecord)
      : {};

  return {
    PUBLIC_SUPABASE_URL:
      metaEnv.PUBLIC_SUPABASE_URL ?? nodeEnv.PUBLIC_SUPABASE_URL,
    PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      metaEnv.PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
      nodeEnv.PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  };
}

/**
 * Creates a typed public/authenticated Supabase client constrained strictly by RLS.
 * Uses ONLY PUBLIC_SUPABASE_URL and PUBLIC_SUPABASE_PUBLISHABLE_KEY.
 *
 * - Safe for Astro SSG build-time reads (persistSession: false).
 * - Safe for future Phase 5 `/admin` browser authentication (persistSession: true).
 */
export function createPublicSupabaseClient(options?: {
  readonly env?: EnvRecord;
  readonly persistSession?: boolean;
  readonly storage?: Storage;
}): TypedSupabaseClient {
  const config = validatePublicSupabaseEnv(options?.env ?? readDefaultPublicEnv());
  const persistSession = options?.persistSession ?? false;

  return createClient<Database>(config.url, config.publishableKey, {
    auth: {
      persistSession,
      autoRefreshToken: persistSession,
      detectSessionInUrl: persistSession,
      ...(options?.storage ? { storage: options.storage } : {}),
    },
  });
}

export function hasPublicSupabaseConfig(env?: EnvRecord): boolean {
  return isPublicSupabaseConfigured(env ?? readDefaultPublicEnv());
}
