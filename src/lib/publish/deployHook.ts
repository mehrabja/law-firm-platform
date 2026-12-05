import type { EnvRecord } from '../supabase/env';

export type DeployProvider = 'vercel' | 'netlify' | 'custom';

export interface DeployHookResolution {
  readonly configured: boolean;
  readonly valid: boolean;
  readonly url: string | null;
  readonly provider: DeployProvider | null;
  readonly envVarUsed: 'DEPLOY_BUILD_HOOK_URL' | 'VERCEL_DEPLOY_HOOK_URL' | 'NETLIFY_BUILD_HOOK' | null;
  readonly error: string | null;
}

export interface CooldownEvaluation {
  readonly allowed: boolean;
  readonly retryAfterSeconds: number;
}

const DEFAULT_ALLOWED_HOOK_HOSTS = new Set<string>(['api.vercel.com', 'api.netlify.com']);
const DEFAULT_COOLDOWN_SECONDS = 45;
const MIN_COOLDOWN_SECONDS = 5;
const MAX_COOLDOWN_SECONDS = 3600;

/**
 * Checks whether a hostname is a private/loopback/link-local IP or local address.
 */
function isBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');

  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === 'metadata.google.internal' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower === '::'
  ) {
    return true;
  }

  // Block any raw IPv4 literal (including 127.x, 10.x, 172.16-31.x, 192.168.x, 169.254.x)
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(lower)) {
    return true;
  }

  // Block any raw IPv6 literal (contains colon)
  if (lower.includes(':')) {
    return true;
  }

  return false;
}

function parseExtraAllowedHosts(raw: string | undefined): Set<string> {
  const hosts = new Set<string>();
  if (!raw) return hosts;

  for (const part of raw.split(',')) {
    const cleaned = part.trim().toLowerCase();
    if (!cleaned || cleaned.includes('*') || cleaned.includes('/') || isBlockedHost(cleaned)) {
      continue;
    }
    if (/^[a-z0-9.-]+\.[a-z]{2,}$/.test(cleaned)) {
      hosts.add(cleaned);
    }
  }
  return hosts;
}

function detectProvider(hostname: string): DeployProvider {
  const lower = hostname.toLowerCase();
  if (lower === 'api.vercel.com') return 'vercel';
  if (lower === 'api.netlify.com') return 'netlify';
  return 'custom';
}

/**
 * Resolves and strictly validates the server-side deploy/build hook URL.
 * Works seamlessly across Vercel, Netlify, or an explicitly allowlisted CI webhook:
 *   1. DEPLOY_BUILD_HOOK_URL (provider-agnostic, highest priority)
 *   2. VERCEL_DEPLOY_HOOK_URL (Vercel Deploy Hook)
 *   3. NETLIFY_BUILD_HOOK (Netlify Build Hook)
 */
export function resolveDeployHookConfig(env: EnvRecord): DeployHookResolution {
  let rawUrl = '';
  let envVarUsed: DeployHookResolution['envVarUsed'] = null;

  const genericUrl = env.DEPLOY_BUILD_HOOK_URL?.trim() ?? '';
  const vercelUrl = env.VERCEL_DEPLOY_HOOK_URL?.trim() ?? '';
  const netlifyUrl = env.NETLIFY_BUILD_HOOK?.trim() ?? '';

  if (genericUrl) {
    rawUrl = genericUrl;
    envVarUsed = 'DEPLOY_BUILD_HOOK_URL';
  } else if (vercelUrl) {
    rawUrl = vercelUrl;
    envVarUsed = 'VERCEL_DEPLOY_HOOK_URL';
  } else if (netlifyUrl) {
    rawUrl = netlifyUrl;
    envVarUsed = 'NETLIFY_BUILD_HOOK';
  }

  if (!rawUrl) {
    return {
      configured: false,
      valid: false,
      url: null,
      provider: null,
      envVarUsed: null,
      error: null,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return {
      configured: true,
      valid: false,
      url: null,
      provider: null,
      envVarUsed,
      error: 'Configured deploy hook URL is malformed.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      configured: true,
      valid: false,
      url: null,
      provider: null,
      envVarUsed,
      error: 'Deploy hook URL must use HTTPS.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      configured: true,
      valid: false,
      url: null,
      provider: null,
      envVarUsed,
      error: 'Deploy hook URL must not embed credentials.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (isBlockedHost(host)) {
    return {
      configured: true,
      valid: false,
      url: null,
      provider: null,
      envVarUsed,
      error: 'Deploy hook host is not permitted.',
    };
  }

  const extraAllowed = parseExtraAllowedHosts(env.DEPLOY_HOOK_ALLOWED_HOSTS);
  if (!DEFAULT_ALLOWED_HOOK_HOSTS.has(host) && !extraAllowed.has(host)) {
    return {
      configured: true,
      valid: false,
      url: null,
      provider: null,
      envVarUsed,
      error: 'Deploy hook host is not in the permitted provider allowlist.',
    };
  }

  return {
    configured: true,
    valid: true,
    url: parsed.toString(),
    provider: detectProvider(host),
    envVarUsed,
    error: null,
  };
}

export function parseCooldownSeconds(env: EnvRecord): number {
  const raw = env.PUBLISH_COOLDOWN_SECONDS?.trim();
  if (!raw) return DEFAULT_COOLDOWN_SECONDS;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return DEFAULT_COOLDOWN_SECONDS;
  return Math.min(MAX_COOLDOWN_SECONDS, Math.max(MIN_COOLDOWN_SECONDS, parsed));
}

export function evaluateCooldown(
  lastTriggeredAtIso: string | null | undefined,
  cooldownSeconds: number,
  nowMs: number = Date.now(),
): CooldownEvaluation {
  if (!lastTriggeredAtIso) {
    return { allowed: true, retryAfterSeconds: 0 };
  }
  const lastMs = Date.parse(lastTriggeredAtIso);
  if (!Number.isFinite(lastMs)) {
    return { allowed: true, retryAfterSeconds: 0 };
  }
  const elapsedSeconds = (nowMs - lastMs) / 1000;
  if (elapsedSeconds < cooldownSeconds) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil(cooldownSeconds - elapsedSeconds)),
    };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}
