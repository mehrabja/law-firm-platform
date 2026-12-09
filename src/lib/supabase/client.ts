import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';
import {
  inspectPublicSupabaseEnv,
  isPublicSupabaseConfigured,
  validatePublicSupabaseEnv,
  type EnvRecord,
  type PublicSupabaseEnvStatus,
} from './env';

export type TypedSupabaseClient = SupabaseClient<Database>;

function pickNonEmpty(primary: string | undefined, fallback: string | undefined): string | undefined {
  if (typeof primary === 'string' && primary.trim().length > 0) {
    return primary;
  }
  if (typeof fallback === 'string' && fallback.trim().length > 0) {
    return fallback;
  }
  return undefined;
}

function readDefaultPublicEnv(): EnvRecord {
  // Access import.meta.env properties directly (without aliasing) so Vite/Astro
  // statically inlines PUBLIC_* values in production Rollup bundles too.
  const metaUrl =
    typeof import.meta !== 'undefined' && typeof import.meta.env === 'object'
      ? import.meta.env.PUBLIC_SUPABASE_URL
      : undefined;
  const metaKey =
    typeof import.meta !== 'undefined' && typeof import.meta.env === 'object'
      ? import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY
      : undefined;

  const nodeEnv =
    typeof process !== 'undefined' && typeof process.env === 'object'
      ? (process.env as EnvRecord)
      : {};

  return {
    PUBLIC_SUPABASE_URL: pickNonEmpty(metaUrl, nodeEnv.PUBLIC_SUPABASE_URL),
    PUBLIC_SUPABASE_PUBLISHABLE_KEY: pickNonEmpty(
      metaKey,
      nodeEnv.PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    ),
  };
}

/**
 * Creates a typed public/authenticated Supabase client constrained strictly by RLS.
 * Uses ONLY PUBLIC_SUPABASE_URL and PUBLIC_SUPABASE_PUBLISHABLE_KEY.
 *
 * - Safe for Astro SSG build-time reads (persistSession: false).
 * - Safe for `/admin` browser authentication (persistSession: true).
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

export function getPublicSupabaseConfigStatus(env?: EnvRecord): PublicSupabaseEnvStatus {
  return inspectPublicSupabaseEnv(env ?? readDefaultPublicEnv());
}

