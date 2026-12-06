import { isPublicSupabaseConfigured, type EnvRecord } from '../supabase/env';

/**
 * Determines whether local demo fixtures may be used when Supabase credentials are absent.
 *
 * Rules:
 * - If real Supabase credentials are configured: NEVER use local demo fixtures.
 * - If `STRICT_SUPABASE_BUILD=true`: NEVER fall back to demo fixtures (fail fast).
 * - Otherwise (local development/staging preview without credentials): allow local demo fallback.
 */
export function shouldAllowDemoFallback(env: EnvRecord): boolean {
  if (isPublicSupabaseConfigured(env)) {
    return false;
  }
  if (String(env.STRICT_SUPABASE_BUILD ?? '').toLowerCase() === 'true') {
    return false;
  }
  return true;
}

/**
 * Defensively strips demo records from production Supabase snapshots even though
 * Migration 005 RLS and `public_*` views already enforce `status = 'published' AND is_demo = false`.
 */
export function filterPublicProductionRows<T extends { readonly is_demo?: boolean }>(
  rows: readonly T[],
  env: EnvRecord,
): readonly T[] {
  const isProd = String(env.NODE_ENV ?? '').toLowerCase() === 'production';
  const allowDemoInNonProd =
    !isProd && String(env.ALLOW_DEMO_IN_STAGING ?? '').toLowerCase() === 'true';
  if (allowDemoInNonProd) {
    return rows;
  }
  return rows.filter((row) => row.is_demo !== true);
}

/**
 * Constructs canonical Supabase Storage public URLs for objects in `public-media`.
 */
export function buildPublicMediaUrl(supabaseUrl: string, storagePath: string): string {
  const base = supabaseUrl.replace(/\/+$/, '');
  const cleanPath = storagePath.replace(/^\/+/, '');
  return `${base}/storage/v1/object/public/public-media/${cleanPath}`;
}
