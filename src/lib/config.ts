/**
 * Centralized Prelaunch & SEO Safety Configuration
 *
 * While PRELAUNCH_MODE is true:
 * - BaseLayout automatically emits <meta name="robots" content="noindex, nofollow" />
 * - public/robots.txt blocks crawler indexing
 * - Demo content disclosures remain enabled
 *
 * In Phase 11 (Production Launch), flip PRELAUNCH_MODE to false only after
 * replacing all demo records, verifying canonical domain URL, and completing
 * legal review of privacy/terms/disclaimer documents.
 */
export const PRELAUNCH_MODE = true;

export const SITE_CANONICAL_BASE = 'https://example-lawfirm.ir';

/**
 * Resolves whether a rendered page must emit a noindex/nofollow directive.
 */
export function shouldNoIndex(pageNoIndex = false): boolean {
  return PRELAUNCH_MODE || pageNoIndex;
}

/**
 * Builds an absolute canonical URL for the given path.
 */
export function buildCanonicalUrl(pathname: string, base: string = SITE_CANONICAL_BASE): string {
  const cleanBase = base.replace(/\/+$/, '');
  const cleanPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
  return `${cleanBase}${cleanPath === '/' ? '/' : cleanPath.replace(/\/+$/, '')}`;
}
