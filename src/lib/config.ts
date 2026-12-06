/**
 * Centralized Prelaunch, Canonical URL & SEO Safety Configuration
 *
 * Prelaunch safety defaults to TRUE (`PUBLIC_PRELAUNCH_MODE` !== 'false'):
 * - BaseLayout automatically emits <meta name="robots" content="noindex, nofollow" />
 * - /robots.txt blocks crawler indexing
 * - Demo content disclosures remain enabled
 *
 * In Phase 11 (Production Launch), set `PUBLIC_PRELAUNCH_MODE=false` and
 * `PUBLIC_SITE_URL=https://your-real-domain.ir` ONLY after replacing all demo
 * records, verifying canonical domain URL, and completing legal review of
 * privacy/terms/disclaimer documents.
 */

export interface SeoEnvRecord {
  readonly PUBLIC_PRELAUNCH_MODE?: string;
  readonly PUBLIC_SITE_URL?: string;
}

export const DEFAULT_SITE_CANONICAL_BASE = 'https://example-lawfirm.ir';

function readSeoRuntimeEnv(): SeoEnvRecord {
  const procEnv: Record<string, string | undefined> =
    typeof process !== 'undefined' && typeof process.env === 'object' ? process.env : {};
  const metaEnv: Record<string, string | undefined> =
    typeof import.meta !== 'undefined' &&
    typeof (import.meta as { env?: Record<string, string | undefined> }).env === 'object'
      ? ((import.meta as { env?: Record<string, string | undefined> }).env ?? {})
      : {};

  return {
    PUBLIC_PRELAUNCH_MODE:
      metaEnv.PUBLIC_PRELAUNCH_MODE ?? procEnv.PUBLIC_PRELAUNCH_MODE,
    PUBLIC_SITE_URL: metaEnv.PUBLIC_SITE_URL ?? procEnv.PUBLIC_SITE_URL,
  };
}

/**
 * Resolves prelaunch mode safely (fail-closed to `true` unless explicitly `"false"`).
 */
export function resolvePrelaunchMode(env: SeoEnvRecord = readSeoRuntimeEnv()): boolean {
  const raw = env.PUBLIC_PRELAUNCH_MODE?.trim().toLowerCase();
  if (raw === 'false' || raw === '0') {
    return false;
  }
  return true;
}

/**
 * Resolves canonical site origin from `PUBLIC_SITE_URL` if it is a valid http(s) origin.
 */
export function resolveCanonicalBase(env: SeoEnvRecord = readSeoRuntimeEnv()): string {
  const raw = env.PUBLIC_SITE_URL?.trim();
  if (!raw) return DEFAULT_SITE_CANONICAL_BASE;

  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return `${parsed.protocol}//${parsed.host}`;
    }
  } catch {
    // Fall back safely to default canonical base
  }
  return DEFAULT_SITE_CANONICAL_BASE;
}

export const PRELAUNCH_MODE = resolvePrelaunchMode();
export const SITE_CANONICAL_BASE = resolveCanonicalBase();

/**
 * Resolves whether a rendered page must emit a noindex/nofollow directive.
 */
export function shouldNoIndex(
  pageNoIndex = false,
  prelaunchMode: boolean = PRELAUNCH_MODE,
): boolean {
  return prelaunchMode || pageNoIndex;
}

/**
 * Builds an absolute canonical URL for the given path.
 */
export function buildCanonicalUrl(
  pathname: string,
  base: string = SITE_CANONICAL_BASE,
): string {
  const cleanBase = base.replace(/\/+$/, '');
  const cleanPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
  return `${cleanBase}${cleanPath === '/' ? '/' : cleanPath.replace(/\/+$/, '')}`;
}

/**
 * Resolves a relative or absolute asset URL into an absolute HTTPS URL for OpenGraph/JSON-LD.
 */
export function buildAbsoluteAssetUrl(
  assetPath: string | null | undefined,
  base: string = SITE_CANONICAL_BASE,
): string | undefined {
  if (!assetPath) return undefined;
  const trimmed = assetPath.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return buildCanonicalUrl(trimmed, base);
}

/**
 * Generates production-aware robots.txt content.
 * - Prelaunch mode: Disallow everything to prevent accidental indexing of demo content.
 * - Production mode: Allow public pages, strictly disallow `/admin`, `/api/`, and `/.netlify/`,
 *   and expose the generated `sitemap-index.xml`.
 */
export function buildRobotsTxt(options?: {
  readonly prelaunchMode?: boolean;
  readonly canonicalBase?: string;
}): string {
  const prelaunch = options?.prelaunchMode ?? PRELAUNCH_MODE;
  const base = (options?.canonicalBase ?? SITE_CANONICAL_BASE).replace(/\/+$/, '');

  if (prelaunch) {
    return [
      '# Prelaunch safety policy (PUBLIC_PRELAUNCH_MODE !== "false")',
      '# Search engine indexing is disabled until Phase 11 production launch',
      '# and replacement of all demo law firm content.',
      'User-agent: *',
      'Disallow: /',
      '',
    ].join('\n');
  }

  return [
    '# Production crawling policy — Persian Law Firm Platform',
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /admin/',
    'Disallow: /api/',
    'Disallow: /.netlify/',
    '',
    `Sitemap: ${base}/sitemap-index.xml`,
    '',
  ].join('\n');
}
