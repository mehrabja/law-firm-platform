/**
 * Pure, runtime-agnostic environment validation for modern Supabase API keys.
 *
 * Security boundaries enforced:
 * - Browser / Astro SSG reads use ONLY PUBLIC_SUPABASE_URL + PUBLIC_SUPABASE_PUBLISHABLE_KEY
 *   which MUST use the modern `sb_publishable_` prefix.
 * - Privileged server operations use ONLY SUPABASE_SECRET_KEY which MUST use the
 *   modern `sb_secret_` prefix.
 * - Rejects legacy JWT `anon` / `service_role` keys (`eyJ...`), arbitrary strings,
 *   and keys with swapped or missing prefixes.
 */

export interface PublicSupabaseConfig {
  readonly url: string;
  readonly publishableKey: string;
}

export interface ServerSupabaseConfig {
  readonly url: string;
  readonly secretKey: string;
}

export type EnvRecord = Readonly<Record<string, string | undefined>>;

const PUBLISHABLE_KEY_PATTERN = /^sb_publishable_[A-Za-z0-9._-]{8,}$/;
const SECRET_KEY_PATTERN = /^sb_secret_[A-Za-z0-9._-]{8,}$/;
const LEGACY_JWT_PATTERN = /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

function normalizeValue(value: string | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function isLegacyJwtKey(rawKey: string): boolean {
  return LEGACY_JWT_PATTERN.test(rawKey.trim());
}

export function isValidPublishableKey(rawKey: string): boolean {
  return PUBLISHABLE_KEY_PATTERN.test(rawKey.trim());
}

export function isValidSecretKey(rawKey: string): boolean {
  return SECRET_KEY_PATTERN.test(rawKey.trim());
}

export function isValidSupabaseUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:') {
      return Boolean(parsed.hostname);
    }
    // Allow plain HTTP strictly for local Supabase CLI development stack
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function validatePublicSupabaseEnv(env: EnvRecord): PublicSupabaseConfig {
  const url = normalizeValue(env.PUBLIC_SUPABASE_URL);
  const publishableKey = normalizeValue(env.PUBLIC_SUPABASE_PUBLISHABLE_KEY);

  if (!url || !isValidSupabaseUrl(url)) {
    throw new Error(
      'Invalid or missing PUBLIC_SUPABASE_URL. Provide an https:// Supabase project URL (or http://127.0.0.1 for local dev).'
    );
  }

  if (!publishableKey) {
    throw new Error(
      'Missing PUBLIC_SUPABASE_PUBLISHABLE_KEY. Configure the modern sb_publishable_... key from Supabase Project Settings.'
    );
  }

  if (publishableKey.startsWith('sb_secret_')) {
    throw new Error(
      'Security violation: A Supabase secret key (sb_secret_...) must NEVER be assigned to PUBLIC_SUPABASE_PUBLISHABLE_KEY.'
    );
  }

  if (isLegacyJwtKey(publishableKey)) {
    throw new Error(
      'Unsupported legacy Supabase anon/service_role JWT key detected in PUBLIC_SUPABASE_PUBLISHABLE_KEY. Use a modern sb_publishable_... key instead.'
    );
  }

  if (!isValidPublishableKey(publishableKey)) {
    throw new Error(
      'Invalid PUBLIC_SUPABASE_PUBLISHABLE_KEY format. Expected a modern Supabase publishable key starting with sb_publishable_.'
    );
  }

  return { url, publishableKey };
}

export function validateServerSupabaseEnv(env: EnvRecord): ServerSupabaseConfig {
  const url = normalizeValue(env.PUBLIC_SUPABASE_URL);
  const secretKey = normalizeValue(env.SUPABASE_SECRET_KEY);

  if (!url || !isValidSupabaseUrl(url)) {
    throw new Error(
      'Invalid or missing PUBLIC_SUPABASE_URL for server Supabase client.'
    );
  }

  if (!secretKey) {
    throw new Error(
      'Missing SUPABASE_SECRET_KEY. Configure the modern sb_secret_... key in server-only environment secrets.'
    );
  }

  if (secretKey.startsWith('sb_publishable_')) {
    throw new Error(
      'Invalid server configuration: SUPABASE_SECRET_KEY must not be a publishable key.'
    );
  }

  if (isLegacyJwtKey(secretKey)) {
    throw new Error(
      'Unsupported legacy Supabase service_role/anon JWT key detected in SUPABASE_SECRET_KEY. Use a modern sb_secret_... key instead.'
    );
  }

  if (!isValidSecretKey(secretKey)) {
    throw new Error(
      'Invalid SUPABASE_SECRET_KEY format. Expected a modern Supabase secret key starting with sb_secret_.'
    );
  }

  return { url, secretKey };
}

export function isPublicSupabaseConfigured(env: EnvRecord): boolean {
  try {
    validatePublicSupabaseEnv(env);
    return true;
  } catch {
    return false;
  }
}

export type PublicSupabaseEnvIssue =
  | 'none'
  | 'missing_both'
  | 'missing_url'
  | 'invalid_url'
  | 'missing_key'
  | 'secret_key_in_public'
  | 'legacy_jwt_key'
  | 'invalid_key_format';

export interface PublicSupabaseEnvStatus {
  readonly configured: boolean;
  readonly hasUrl: boolean;
  readonly urlValid: boolean;
  readonly hasPublishableKey: boolean;
  readonly publishableKeyValidFormat: boolean;
  readonly issue: PublicSupabaseEnvIssue;
}

/**
 * Inspects public Supabase env availability & format without exposing any raw values.
 */
export function inspectPublicSupabaseEnv(env: EnvRecord): PublicSupabaseEnvStatus {
  const url = normalizeValue(env.PUBLIC_SUPABASE_URL);
  const publishableKey = normalizeValue(env.PUBLIC_SUPABASE_PUBLISHABLE_KEY);

  const hasUrl = Boolean(url);
  const urlValid = hasUrl && isValidSupabaseUrl(url);
  const hasPublishableKey = Boolean(publishableKey);
  const publishableKeyValidFormat = hasPublishableKey && isValidPublishableKey(publishableKey);

  if (!hasUrl && !hasPublishableKey) {
    return {
      configured: false,
      hasUrl,
      urlValid,
      hasPublishableKey,
      publishableKeyValidFormat,
      issue: 'missing_both',
    };
  }

  if (!hasUrl) {
    return {
      configured: false,
      hasUrl,
      urlValid,
      hasPublishableKey,
      publishableKeyValidFormat,
      issue: 'missing_url',
    };
  }

  if (!urlValid) {
    return {
      configured: false,
      hasUrl,
      urlValid,
      hasPublishableKey,
      publishableKeyValidFormat,
      issue: 'invalid_url',
    };
  }

  if (!hasPublishableKey) {
    return {
      configured: false,
      hasUrl,
      urlValid,
      hasPublishableKey,
      publishableKeyValidFormat,
      issue: 'missing_key',
    };
  }

  if (publishableKey.startsWith('sb_secret_')) {
    return {
      configured: false,
      hasUrl,
      urlValid,
      hasPublishableKey,
      publishableKeyValidFormat,
      issue: 'secret_key_in_public',
    };
  }

  if (isLegacyJwtKey(publishableKey)) {
    return {
      configured: false,
      hasUrl,
      urlValid,
      hasPublishableKey,
      publishableKeyValidFormat,
      issue: 'legacy_jwt_key',
    };
  }

  if (!publishableKeyValidFormat) {
    return {
      configured: false,
      hasUrl,
      urlValid,
      hasPublishableKey,
      publishableKeyValidFormat,
      issue: 'invalid_key_format',
    };
  }

  return {
    configured: true,
    hasUrl,
    urlValid,
    hasPublishableKey,
    publishableKeyValidFormat,
    issue: 'none',
  };
}

