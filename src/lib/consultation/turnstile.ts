import { createHmac } from 'node:crypto';
import type { EnvRecord } from '../supabase/env';

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const TURNSTILE_TIMEOUT_MS = 6_000;

export interface TurnstileVerificationResult {
  readonly ok: boolean;
  readonly configured: boolean;
  readonly required: boolean;
  readonly reason?:
    | 'missing_secret_required'
    | 'missing_token'
    | 'verification_failed'
    | 'network_error';
  readonly errorCodes?: readonly string[];
}

/**
 * Verifies a Cloudflare Turnstile token server-side against Cloudflare's siteverify API.
 * - If `TURNSTILE_SECRET_KEY` is configured: token is strictly required & verified.
 * - If `TURNSTILE_SECRET_KEY` is missing and `REQUIRE_TURNSTILE === 'true'`: fails closed (`ok: false`).
 * - If `TURNSTILE_SECRET_KEY` is missing in dev/staging without `REQUIRE_TURNSTILE=true`: returns `{ ok: true, configured: false }`.
 */
export async function verifyTurnstileToken(
  token: string | null | undefined,
  env: EnvRecord,
  remoteIp?: string | null,
  fetchImpl: typeof fetch = fetch,
): Promise<TurnstileVerificationResult> {
  const secretKey = env.TURNSTILE_SECRET_KEY?.trim() ?? '';
  const requireTurnstile = env.REQUIRE_TURNSTILE?.trim().toLowerCase() === 'true';

  if (!secretKey) {
    if (requireTurnstile) {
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
 * Extracts visitor IP address across Cloudflare, Netlify, Vercel, and standard reverse proxies.
 */
export function extractClientIp(request: Request): string {
  const candidates = [
    request.headers.get('cf-connecting-ip'),
    request.headers.get('x-nf-client-connection-ip'),
    request.headers.get('x-real-ip'),
    request.headers.get('x-forwarded-for')?.split(',')[0],
  ];

  for (const candidate of candidates) {
    const clean = candidate?.trim();
    if (clean && clean.length <= 64 && /^[0-9a-fA-F:.]+$/.test(clean)) {
      return clean;
    }
  }
  return 'unknown';
}

/**
 * Computes a one-way salted HMAC-SHA256 fingerprint of the visitor IP so raw IPs
 * are NEVER stored in PostgreSQL while still enabling cross-instance rate limiting.
 */
export function hashClientIp(ip: string, env: EnvRecord): string {
  const salt =
    env.CONSULTATION_RATE_LIMIT_SALT?.trim() ||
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
