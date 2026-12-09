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

/**
 * Detects PostgREST / PostgreSQL missing-table/view errors (for example, when a
 * fresh Supabase project is connected before `supabase/migrations/*.sql` are run).
 */
export function isMissingSupabaseSchemaError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message?: unknown }).message ?? '')
        : String(error ?? '');
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';

  if (code === 'PGRST205' || code === '42P01') {
    return true;
  }

  return /PGRST205|42P01|Could not find the table|in the schema cache|relation .* does not exist/i.test(
    message,
  );
}

/**
 * Allows falling back to local editorial fixtures ONLY when:
 * - `STRICT_SUPABASE_BUILD` is NOT `"true"`, AND
 * - Supabase failed specifically due to uninitialized schema (not auth/invalid key errors).
 */
export function shouldFallbackOnMissingSchema(env: EnvRecord): boolean {
  return String(env.STRICT_SUPABASE_BUILD ?? '').trim().toLowerCase() !== 'true';
}

