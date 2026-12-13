import { isPublicSupabaseConfigured, type EnvRecord } from '../supabase/env';

function isProductionEnvironment(env: EnvRecord): boolean {
  const vercelEnv = String(env.VERCEL_ENV ?? '').trim().toLowerCase();
  if (vercelEnv) {
    return vercelEnv !== 'preview' && vercelEnv !== 'development';
  }

  const explicitDeploymentEnvironment = String(env.APP_DEPLOY_ENV ?? '').trim().toLowerCase();
  if (explicitDeploymentEnvironment) {
    return ![
      'development',
      'test',
      'preview',
      'staging',
      'deploy-preview',
      'branch-deploy',
      'dev',
    ].includes(explicitDeploymentEnvironment);
  }

  const netlifyContext = String(env.CONTEXT ?? '').trim().toLowerCase();
  if (netlifyContext) {
    return !['deploy-preview', 'branch-deploy', 'dev'].includes(netlifyContext);
  }

  // Netlify Functions expose SITE_ID/SITE_NAME at runtime, but not CONTEXT.
  // Without an explicit APP_DEPLOY_ENV Preview/Staging marker, fail closed.
  if (String(env.SITE_ID ?? '').trim() || String(env.SITE_NAME ?? '').trim()) {
    return true;
  }

  return (
    String(env.NODE_ENV ?? '').trim().toLowerCase() === 'production' ||
    String(env.PROD ?? '').trim().toLowerCase() === 'true'
  );
}

/**
 * Determines whether unconfigured fallback mode may be used when Supabase credentials are absent.
 *
 * Rules:
 * - If real Supabase credentials are configured: NEVER use fallback mode.
 * - If `STRICT_SUPABASE_BUILD=true` or running in production (`NODE_ENV=production` / `PROD=true`): fail closed.
 * - In non-production, fallback mode requires explicit `ALLOW_DEMO_FALLBACK=true`.
 */
export function shouldAllowDemoFallback(env: EnvRecord): boolean {
  if (isPublicSupabaseConfigured(env)) {
    return false;
  }
  if (String(env.STRICT_SUPABASE_BUILD ?? '').trim().toLowerCase() === 'true') {
    return false;
  }
  if (isProductionEnvironment(env)) {
    return false;
  }
  return String(env.ALLOW_DEMO_FALLBACK ?? '').trim().toLowerCase() === 'true';
}

/**
 * Defensively strips demo records from production Supabase snapshots even though
 * Migration 005 RLS and `public_*` views already enforce `status = 'published' AND is_demo = false`.
 */
export function filterPublicProductionRows<T extends { readonly is_demo?: boolean }>(
  rows: readonly T[],
  env: EnvRecord,
): readonly T[] {
  const isProd = isProductionEnvironment(env);
  const allowDemoInNonProd =
    !isProd && String(env.ALLOW_DEMO_IN_STAGING ?? '').trim().toLowerCase() === 'true';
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
 * Allows falling back to an empty unconfigured snapshot ONLY when:
 * - NOT in production (`NODE_ENV=production` / `PROD=true`),
 * - `STRICT_SUPABASE_BUILD` is NOT `"true"`,
 * - `ALLOW_DEMO_FALLBACK` is explicitly `"true"`, AND
 * - Supabase failed specifically due to uninitialized schema (not auth/invalid key errors).
 */
export function shouldFallbackOnMissingSchema(env: EnvRecord): boolean {
  if (isProductionEnvironment(env)) {
    return false;
  }
  if (String(env.STRICT_SUPABASE_BUILD ?? '').trim().toLowerCase() === 'true') {
    return false;
  }
  return String(env.ALLOW_DEMO_FALLBACK ?? '').trim().toLowerCase() === 'true';
}

