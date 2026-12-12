import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import type { EnvRecord } from '../supabase/env.js';

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const TURNSTILE_TIMEOUT_MS = 6_000;

function isProductionEnvironment(env: EnvRecord): boolean {
  // Vercel provides VERCEL_ENV at Function runtime, including for Preview.
  const vercelEnvironment = env.VERCEL_ENV?.trim().toLowerCase();
  if (vercelEnvironment) {
    return !['preview', 'development'].includes(vercelEnvironment);
  }

  // Netlify's CONTEXT is build metadata and is not guaranteed in Functions.
  // APP_DEPLOY_ENV must therefore be configured with Functions scope on Netlify.
  // Unknown values deliberately fail closed.
  const explicitDeploymentEnvironment = env.APP_DEPLOY_ENV?.trim().toLowerCase();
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

  // CONTEXT remains useful during Netlify builds, but is not relied on at runtime.
  const netlifyContext = env.CONTEXT?.trim().toLowerCase();
  if (netlifyContext) {
    return !['deploy-preview', 'branch-deploy', 'dev'].includes(netlifyContext);
  }

  // Netlify Functions always expose SITE_ID/SITE_NAME. Without an explicit
  // non-production APP_DEPLOY_ENV, treat them as Production.
  if (env.SITE_ID?.trim() || env.SITE_NAME?.trim()) {
    return true;
  }

  return (
    env.NODE_ENV?.trim().toLowerCase() === 'production' ||
    env.PROD?.trim().toLowerCase() === 'true'
  );
}

export interface TurnstileVerificationResult {
  readonly ok: boolean;
  readonly configured: boolean;
  readonly required: boolean;
  readonly reason?:
    | 'missing_secret_required'
    | 'production_configuration_missing'
    | 'missing_token'
    | 'verification_failed'
    | 'network_error';
  readonly errorCodes?: readonly string[];
}

/**
 * Verifies a Cloudflare Turnstile token server-side against Cloudflare's siteverify API.
 * - If `TURNSTILE_SECRET_KEY` is configured: token is strictly required & verified.
 * - Production always requires both a secret key and REQUIRE_TURNSTILE=true.
 * - Development/staging may bypass verification only when no secret is configured
 *   and REQUIRE_TURNSTILE is not explicitly enabled.
 */
export async function verifyTurnstileToken(
  token: string | null | undefined,
  env: EnvRecord,
  remoteIp?: string | null,
  fetchImpl: typeof fetch = fetch,
): Promise<TurnstileVerificationResult> {
  const secretKey = env.TURNSTILE_SECRET_KEY?.trim() ?? '';
  const requireTurnstile = env.REQUIRE_TURNSTILE?.trim().toLowerCase() === 'true';
  const production = isProductionEnvironment(env);

  if (!secretKey) {
    if (requireTurnstile || production) {
      return {
        ok: false,
        configured: false,
        required: true,
        reason: 'missing_secret_required',
      };
    }
    return {
      ok: true,
      configured: false,
      required: false,
    };
  }

  if (production && !requireTurnstile) {
    return {
      ok: false,
      configured: true,
      required: true,
      reason: 'production_configuration_missing',
    };
  }

  const cleanToken = token?.trim() ?? '';
  if (!cleanToken) {
    return {
      ok: false,
      configured: true,
      required: true,
      reason: 'missing_token',
    };
  }

  const formBody = new URLSearchParams({
    secret: secretKey,
    response: cleanToken,
  });
  if (remoteIp && remoteIp !== 'unknown') {
    formBody.set('remoteip', remoteIp);
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), TURNSTILE_TIMEOUT_MS);

    let res: Response;
    try {
      res = await fetchImpl(TURNSTILE_VERIFY_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: formBody.toString(),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeoutId);
    }

    if (!res.ok) {
      return {
        ok: false,
        configured: true,
        required: true,
        reason: 'network_error',
      };
    }

    const data = (await res.json()) as {
      success?: boolean;
      'error-codes'?: string[];
    };

    if (data.success === true) {
      return { ok: true, configured: true, required: true };
    }

    return {
      ok: false,
      configured: true,
      required: true,
      reason: 'verification_failed',
      errorCodes: Array.isArray(data['error-codes']) ? data['error-codes'] : [],
    };
  } catch {
    return {
      ok: false,
      configured: true,
      required: true,
      reason: 'network_error',
    };
  }
}

/**
 * Reads only the forwarding header associated with the explicitly selected hosting
 * proxy. Production deliberately returns "unknown" when the platform is not set.
 */
export function extractClientIp(request: Request, env: EnvRecord = {}): string {
  const platform = env.TRUSTED_PROXY_PLATFORM?.trim().toLowerCase();
  let candidate: string | null = null;

  switch (platform) {
    case 'cloudflare':
      candidate = request.headers.get('cf-connecting-ip');
      break;
    case 'netlify':
      candidate = request.headers.get('x-nf-client-connection-ip');
      break;
    case 'vercel':
      candidate =
        request.headers.get('x-vercel-forwarded-for')?.split(',')[0] ??
        request.headers.get('x-forwarded-for')?.split(',')[0] ??
        null;
      break;
    default:
      if (isProductionEnvironment(env)) return 'unknown';
      // Local development/test fallback only; never used in Production.
      candidate =
        request.headers.get('x-forwarded-for')?.split(',')[0] ??
        request.headers.get('x-real-ip');
      break;
  }

  const clean = candidate?.trim();
  return clean && clean.length <= 64 && isIP(clean) !== 0 ? clean : 'unknown';
}

/**
 * Computes a one-way salted HMAC-SHA256 fingerprint of the visitor IP so raw IPs
 * are NEVER stored in PostgreSQL while still enabling cross-instance rate limiting.
 * Production requires a dedicated salt and a validated client IP; no other secret
 * or static fallback is accepted.
 */
export function hashClientIp(ip: string, env: EnvRecord): string {
  const production = isProductionEnvironment(env);
  const dedicatedSalt = env.CONSULTATION_RATE_LIMIT_SALT?.trim() ?? '';

  if (production && dedicatedSalt.length < 16) {
    throw new Error('Production rate-limit salt is missing or too weak.');
  }
  if (production && (ip === 'unknown' || isIP(ip) === 0)) {
    throw new Error('A trusted client IP is unavailable in Production.');
  }

  const salt = production
    ? dedicatedSalt
    : dedicatedSalt ||
      env.TURNSTILE_SECRET_KEY?.trim() ||
      env.SUPABASE_SECRET_KEY?.trim() ||
      'mizan-consultation-default-salt';

  return createHmac('sha256', salt).update(ip, 'utf8').digest('hex').slice(0, 32);
}

export interface RateLimitConfig {
  readonly maxRequests: number;
  readonly windowMs: number;
}

export function resolveRateLimitConfig(env: EnvRecord): RateLimitConfig {
  const rawMax = Number.parseInt(env.CONSULTATION_RATE_LIMIT_MAX ?? '', 10);
  const rawMinutes = Number.parseInt(env.CONSULTATION_RATE_LIMIT_WINDOW_MINUTES ?? '', 10);

  const maxRequests = Number.isFinite(rawMax) && rawMax >= 1 && rawMax <= 50 ? rawMax : 5;
  const windowMinutes =
    Number.isFinite(rawMinutes) && rawMinutes >= 1 && rawMinutes <= 120 ? rawMinutes : 15;

  return {
    maxRequests,
    windowMs: windowMinutes * 60 * 1000,
  };
}

/**
 * Lightweight in-memory sliding-window rate limiter per serverless warm instance.
 * Combined with persistent Supabase `ip_hash` counting for cold-start resilience.
 */
export class InMemoryRateLimiter {
  private readonly buckets = new Map<string, number[]>();

  public checkAndRecord(
    key: string,
    maxRequests: number,
    windowMs: number,
    nowMs: number = Date.now(),
  ): { readonly allowed: boolean; readonly retryAfterSeconds: number } {
    const cutoff = nowMs - windowMs;
    const existing = (this.buckets.get(key) ?? []).filter((ts) => ts > cutoff);

    if (existing.length >= maxRequests) {
      const oldest = existing[0] ?? nowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
      this.buckets.set(key, existing);
      return { allowed: false, retryAfterSeconds };
    }

    existing.push(nowMs);
    this.buckets.set(key, existing);

    // Prevent unbounded memory growth across long-lived processes
    if (this.buckets.size > 2000) {
      for (const [bucketKey, timestamps] of this.buckets.entries()) {
        if (timestamps.every((ts) => ts <= cutoff)) {
          this.buckets.delete(bucketKey);
        }
      }
    }

    return { allowed: true, retryAfterSeconds: 0 };
  }

  public clear(): void {
    this.buckets.clear();
  }
}
