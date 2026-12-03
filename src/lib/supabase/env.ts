/**
 * Pure, runtime-agnostic environment validation for modern Supabase API keys.
 *
 * Security boundaries enforced:
 * - Browser / Astro SSG reads use ONLY PUBLIC_SUPABASE_URL + PUBLIC_SUPABASE_PUBLISHABLE_KEY (sb_publishable_...).
 * - Privileged server operations use ONLY SUPABASE_SECRET_KEY (sb_secret_...).
 * - Never permits sb_secret_ keys in public config or sb_publishable_ keys in server-secret config.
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

function normalizeValue(value: string | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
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
