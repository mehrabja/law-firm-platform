import { createHmac, timingSafeEqual } from 'node:crypto';
import type { VideoProcessingStatus } from '../../types/supabase.js';
import type { EnvRecord } from '../supabase/env.js';

export const MUX_WEBHOOK_TOLERANCE_SECONDS = 300;
export const MUX_PLAYBACK_ID_REGEX = /^[A-Za-z0-9_-]{8,128}$/;
const HEX_SHA256_REGEX = /^[0-9a-f]{64}$/i;

export interface MuxSignatureVerificationResult {
  readonly valid: boolean;
  readonly reason?:
    | 'missing_secret'
    | 'missing_header'
    | 'malformed_header'
    | 'timestamp_expired'
    | 'signature_mismatch';
  readonly timestamp?: number;
}

/**
 * Cryptographically verifies a Mux webhook request using the exact raw, unparsed
 * HTTP body, the `Mux-Signature` header (`t=<unix>,v1=<hex>[,v1=<hex>]`), and
 * `MUX_WEBHOOK_SECRET` with constant-time comparison and 5-minute replay tolerance.
 */
export function verifyMuxWebhookSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  webhookSecret: string | null | undefined,
  nowSeconds: number = Math.floor(Date.now() / 1000),
  toleranceSeconds: number = MUX_WEBHOOK_TOLERANCE_SECONDS,
): MuxSignatureVerificationResult {
  const secret = webhookSecret?.trim() ?? '';
  if (!secret) {
    return { valid: false, reason: 'missing_secret' };
  }

  const header = signatureHeader?.trim() ?? '';
  if (!header) {
    return { valid: false, reason: 'missing_header' };
  }

  let timestamp: number | null = null;
  const v1Signatures: string[] = [];

  for (const part of header.split(',')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const value = part.slice(eqIndex + 1).trim();
    if (!value) continue;

    if (key === 't') {
      if (!/^\d{9,13}$/.test(value)) {
        return { valid: false, reason: 'malformed_header' };
      }
      const parsed = Number.parseInt(value, 10);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        return { valid: false, reason: 'malformed_header' };
      }
      timestamp = parsed;
    } else if (key === 'v1') {
      v1Signatures.push(value);
    }
  }

  if (timestamp === null || v1Signatures.length === 0) {
    return { valid: false, reason: 'malformed_header' };
  }

  if (Math.abs(nowSeconds - timestamp) > toleranceSeconds) {
    return { valid: false, reason: 'timestamp_expired', timestamp };
  }

  const expectedHex = createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`, 'utf8')
    .digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');

  for (const candidate of v1Signatures) {
    if (!HEX_SHA256_REGEX.test(candidate)) continue;
    const candidateBuf = Buffer.from(candidate, 'hex');
    if (candidateBuf.length === expectedBuf.length && timingSafeEqual(candidateBuf, expectedBuf)) {
      return { valid: true, timestamp };
    }
  }

  return { valid: false, reason: 'signature_mismatch', timestamp };
}

/**
 * Generates a valid `Mux-Signature` header (primarily for deterministic unit testing).
 */
export function buildMuxWebhookSignatureHeader(
  rawBody: string,
  webhookSecret: string,
  timestampSeconds: number = Math.floor(Date.now() / 1000),
): string {
  const digest = createHmac('sha256', webhookSecret)
    .update(`${timestampSeconds}.${rawBody}`, 'utf8')
    .digest('hex');
  return `t=${timestampSeconds},v1=${digest}`;
}

/**
 * Strictly validates a Mux public playback ID before storing or passing to `<mux-player>`.
 */
export function isValidMuxPlaybackId(value: unknown): value is string {
  return typeof value === 'string' && MUX_PLAYBACK_ID_REGEX.test(value.trim());
}

/**
 * Builds a safe Mux poster thumbnail URL for a validated playback ID.
 */
export function buildMuxThumbnailUrl(playbackId: string, timeSeconds = 2): string | null {
  if (!isValidMuxPlaybackId(playbackId)) return null;
  const safeTime = Number.isFinite(timeSeconds) && timeSeconds >= 0 ? Math.floor(timeSeconds) : 2;
  return `https://image.mux.com/${playbackId.trim()}/thumbnail.webp?time=${safeTime}`;
}

/**
 * Formats video duration in seconds into clean MM:SS or H:MM:SS display string.
 */
export function formatDurationDisplay(seconds: number | null | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
    return '00:00';
  }
  const totalSeconds = Math.round(seconds);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(secs)}`;
  }
  return `${pad(minutes)}:${pad(secs)}`;
}

export interface MuxApiCredentials {
  readonly configured: boolean;
  readonly tokenId?: string;
  readonly tokenSecret?: string;
  readonly authHeader?: string;
}

/**
 * Reads server-only Mux API credentials from environment variables.
 * Never returns or logs raw secrets to client code.
 */
export function resolveMuxApiCredentials(env: EnvRecord): MuxApiCredentials {
  const tokenId = env.MUX_TOKEN_ID?.trim() ?? '';
  const tokenSecret = env.MUX_TOKEN_SECRET?.trim() ?? '';
  if (!tokenId || !tokenSecret) {
    return { configured: false };
  }
  const encoded = Buffer.from(`${tokenId}:${tokenSecret}`, 'utf8').toString('base64');
  return {
    configured: true,
    tokenId,
    tokenSecret,
    authHeader: `Basic ${encoded}`,
  };
}

/**
 * Resolves an explicitly allowed request origin (same-origin or configured Vercel/Netlify/Site URL).
 * Never returns wildcard `*`.
 */
export function resolveAllowedRequestOrigin(request: Request, env: EnvRecord): string | null {
  const origin = request.headers.get('origin');
  if (!origin) return null;

  try {
    const parsedOrigin = new URL(origin);
    if (parsedOrigin.protocol !== 'https:' && parsedOrigin.protocol !== 'http:') {
      return null;
    }

    const requestUrl = new URL(request.url);
    if (parsedOrigin.origin === requestUrl.origin) {
      return parsedOrigin.origin;
    }

    const candidates = [
      env.PUBLIC_SITE_URL,
      env.URL,
      env.DEPLOY_PRIME_URL,
      env.VERCEL_URL ? `https://${env.VERCEL_URL}` : undefined,
      env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`
        : undefined,
    ].filter((value): value is string => Boolean(value && value.trim()));

    for (const candidate of candidates) {
      try {
        if (new URL(candidate).origin === parsedOrigin.origin) {
          return parsedOrigin.origin;
        }
      } catch {
        // Ignore malformed environment URL candidate
      }
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Resolves a strict, non-wildcard `cors_origin` for Mux Direct Uploads.
 */
export function resolveMuxCorsOrigin(request: Request, env: EnvRecord): string | null {
  const allowedFromHeader = resolveAllowedRequestOrigin(request, env);
  if (allowedFromHeader) {
    return allowedFromHeader;
  }

  const fallbacks = [
    env.PUBLIC_SITE_URL,
    env.URL,
    env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined,
    env.VERCEL_URL ? `https://${env.VERCEL_URL}` : undefined,
  ];

  for (const candidate of fallbacks) {
    if (!candidate?.trim()) continue;
    try {
      const parsed = new URL(candidate.trim());
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Skip malformed URL
    }
  }

  try {
    const requestUrl = new URL(request.url);
    if (requestUrl.protocol === 'https:' || requestUrl.protocol === 'http:') {
      return requestUrl.origin;
    }
  } catch {
    // Ignore
  }

  return null;
}

const PROCESSING_STATUS_RANK: Readonly<Record<VideoProcessingStatus, number>> = {
  draft: 0,
  uploading: 1,
  processing: 2,
  ready: 3,
  errored: 3,
};

/**
 * Guards webhook state updates against out-of-order delayed event deliveries
 * (e.g. a late `video.upload.asset_created` must not downgrade a `ready` asset).
 */
export function canWebhookTransitionProcessingStatus(
  current: VideoProcessingStatus,
  next: VideoProcessingStatus,
): boolean {
  if (current === 'ready' && next !== 'ready') {
    return false;
  }
  return PROCESSING_STATUS_RANK[next] >= PROCESSING_STATUS_RANK[current];
}
