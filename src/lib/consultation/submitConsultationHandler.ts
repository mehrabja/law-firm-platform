import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, PreferredContactMethod } from '../../types/supabase.js';
import { resolveAllowedRequestOrigin } from '../mux/muxSecurity.js';
import type { EnvRecord } from '../supabase/env.js';
import { createServerSupabaseClient } from '../supabase/server.js';
import {
  validateConsultationPayload,
  type ConsultationFieldKey,
} from './consultationValidation.js';
import {
  extractClientIp,
  hashClientIp,
  InMemoryRateLimiter,
  resolveRateLimitConfig,
  verifyTurnstileToken,
} from './turnstile.js';
import { readRequestBodyWithLimit } from '../http/readRequestBody.js';
import { consumePublicRateLimit, type PublicRateLimitResult, type PublicRateLimitScope } from './rateLimit.js';

export interface ConsultationInsertInput {
  readonly full_name: string;
  readonly phone: string;
  readonly normalized_phone: string;
  readonly email: string | null;
  readonly practice_area_slug: string;
  readonly preferred_contact_method: PreferredContactMethod;
  readonly summary: string;
  readonly privacy_consent: boolean;
  readonly status: 'new';
  readonly ip_hash: string;
}

export interface SubmitConsultationResponsePayload {
  readonly ok: boolean;
  readonly message: string;
  readonly code?: string;
  readonly fieldErrors?: Partial<Record<ConsultationFieldKey, string>>;
  readonly retryAfterSeconds?: number;
}

export interface SubmitConsultationDeps {
  readonly env?: EnvRecord;
  readonly nowMs?: () => number;
  readonly fetchImpl?: typeof fetch;
  readonly rateLimiter?: InMemoryRateLimiter;
  readonly consumeRateLimit?: (
    scope: PublicRateLimitScope,
    ipHash: string,
    maxRequests: number,
    windowSeconds: number,
  ) => Promise<PublicRateLimitResult>;
  readonly insertConsultation?: (input: ConsultationInsertInput) => Promise<void>;
  readonly recordAuditLog?: (entry: {
    practiceAreaSlug: string;
    contactMethod: PreferredContactMethod;
  }) => Promise<void>;
}

const MAX_BODY_BYTES = 16_384;
const GENERIC_SUCCESS_MESSAGE =
  'درخواست مشاوره شما با موفقیت ثبت شد. دبیرخانه موسسه پس از بررسی اولیه و کنترل تعارض منافع، از طریق روش انتخابی با شما تماس خواهد گرفت.';

const sharedRateLimiter = new InMemoryRateLimiter();

function readServerEnv(): EnvRecord {
  return typeof process !== 'undefined' && typeof process.env === 'object' ? process.env : {};
}

function buildSecurityHeaders(
  request: Request,
  env: EnvRecord,
  extraHeaders?: Record<string, string>,
): Headers {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, max-age=0',
    'X-Content-Type-Options': 'nosniff',
    Vary: 'Origin',
    ...extraHeaders,
  });

  const allowedOrigin = resolveAllowedRequestOrigin(request, env);
  if (allowedOrigin) {
    headers.set('Access-Control-Allow-Origin', allowedOrigin);
    headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type');
  }

  return headers;
}

function jsonResponse(
  request: Request,
  env: EnvRecord,
  status: number,
  body: SubmitConsultationResponsePayload,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: buildSecurityHeaders(request, env, extraHeaders),
  });
}

function createSupabaseDeps(env: EnvRecord): Required<
  Pick<
    SubmitConsultationDeps,
    'consumeRateLimit' | 'insertConsultation' | 'recordAuditLog'
  >
> {
  const supabase: SupabaseClient<Database> = createServerSupabaseClient(env);

  return {
    async consumeRateLimit(scope, ipHash, maxRequests, windowSeconds) {
      return consumePublicRateLimit(supabase, scope, ipHash, maxRequests, windowSeconds);
    },

    async insertConsultation(input: ConsultationInsertInput) {
      const { error } = await supabase.from('consultation_requests').insert(input);
      if (error) {
        throw new Error('Failed to persist consultation request.');
      }
    },

    async recordAuditLog(entry) {
      // Strictly avoid storing raw visitor PII (name, phone, email, summary) in activity_logs
      await supabase.from('activity_logs').insert({
        actor_profile_id: null,
        action: 'consultation_request_submitted',
        entity_type: 'consultation_requests',
        entity_id: null,
        metadata: {
          practice_area_slug: entry.practiceAreaSlug,
          preferred_contact_method: entry.contactMethod,
        },
      });
    },
  };
}

/**
 * Provider-agnostic Web Standard handler for public consultation requests.
 * Runs identically behind:
 *  - Vercel Serverless Functions (`/api/submit-consultation.ts`)
 *  - Netlify Functions v2 (`/netlify/functions/submit-consultation.ts`)
 *  - Unit tests
 */
export async function handleSubmitConsultation(
  request: Request,
  deps: SubmitConsultationDeps = {},
): Promise<Response> {
  const env = deps.env ?? readServerEnv();
  const nowMs = deps.nowMs ?? (() => Date.now());
  const fetchImpl = deps.fetchImpl ?? fetch;
  const rateLimiter = deps.rateLimiter ?? sharedRateLimiter;

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: buildSecurityHeaders(request, env),
    });
  }

  if (request.method !== 'POST') {
    return jsonResponse(request, env, 405, {
      ok: false,
      code: 'METHOD_NOT_ALLOWED',
      message: 'فقط ارسال درخواست از طریق متد POST مجاز است.',
    });
  }

  // 1. Read & bound raw body size
  const bodyRead = await readRequestBodyWithLimit(request, MAX_BODY_BYTES);
  if (!bodyRead.ok) {
    const tooLarge = bodyRead.reason === 'too_large';
    return jsonResponse(request, env, tooLarge ? 413 : 400, {
      ok: false,
      code: tooLarge ? 'PAYLOAD_TOO_LARGE' : 'INVALID_BODY',
      message: tooLarge
        ? 'حجم اطلاعات ارسال‌شده بیش از حد مجاز است.'
        : 'خواندن اطلاعات فرم ناموفق بود.',
    });
  }
  const rawBodyText = bodyRead.text;

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawBodyText);
  } catch {
    return jsonResponse(request, env, 400, {
      ok: false,
      code: 'INVALID_JSON',
      message: 'ساختار اطلاعات ارسالی معتبر نیست.',
    });
  }

  // 2. Validate payload & check anti-bot honeypot
  const validation = validateConsultationPayload(parsedBody);
  if (validation.honeypotTriggered) {
    // Silent acceptance for bot traps without touching the database
    return jsonResponse(request, env, 200, {
      ok: true,
      message: GENERIC_SUCCESS_MESSAGE,
    });
  }

  if (!validation.valid || !validation.data) {
    return jsonResponse(request, env, 400, {
      ok: false,
      code: 'VALIDATION_ERROR',
      fieldErrors: validation.fieldErrors,
      message: validation.message ?? 'لطفاً فیلدهای فرم را به درستی تکمیل کنید.',
    });
  }

  // 3. Sliding-window rate limiting (per-instance memory + persistent ip_hash)
  const clientIp = extractClientIp(request, env);
  let ipHash: string;
  try {
    ipHash = hashClientIp(clientIp, env);
  } catch {
    return jsonResponse(request, env, 503, {
      ok: false,
      code: 'RATE_LIMIT_CONFIG_MISSING',
      message: 'سامانه محدودسازی درخواست در این محیط به‌درستی پیکربندی نشده است.',
    });
  }
  const rateConfig = resolveRateLimitConfig(env);
  const currentMs = nowMs();

  const memCheck = rateLimiter.checkAndRecord(
    ipHash,
    rateConfig.maxRequests,
    rateConfig.windowMs,
    currentMs,
  );
  if (!memCheck.allowed) {
    return jsonResponse(
      request,
      env,
      429,
      {
        ok: false,
        code: 'RATE_LIMITED',
        retryAfterSeconds: memCheck.retryAfterSeconds,
        message:
          'تعداد درخواست‌های ارسال‌شده از نشانی شما بیش از حد مجاز است. لطفاً چند دقیقه دیگر دوباره تلاش کنید.',
      },
      { 'Retry-After': String(memCheck.retryAfterSeconds) },
    );
  }

  // 4. Cloudflare Turnstile verification (strictly enforced when configured or required)
  const turnstileResult = await verifyTurnstileToken(
    validation.data.turnstileToken,
    env,
    clientIp,
    fetchImpl,
  );

  if (!turnstileResult.ok) {
    if (
      turnstileResult.reason === 'missing_secret_required' ||
      turnstileResult.reason === 'production_configuration_missing'
    ) {
      return jsonResponse(request, env, 503, {
        ok: false,
        code: 'TURNSTILE_CONFIG_MISSING',
        message: 'سامانه امنیتی تایید انسانی (Turnstile) روی سرور پیکربندی نشده است.',
      });
    }

    return jsonResponse(request, env, 403, {
      ok: false,
      code: 'TURNSTILE_FAILED',
      message:
        turnstileResult.reason === 'missing_token'
          ? 'لطفاً تایید امنیتی (من ربات نیستم) را تکمیل کنید و دوباره تلاش نمایید.'
          : 'اعتبارسنجی امنیتی تایید نشد. لطفاً صفحه را تازه‌سازی کرده و مجدداً ارسال کنید.',
    });
  }

  // 5. Resolve server-side Supabase client
  let resolvedDeps: ReturnType<typeof createSupabaseDeps>;
  try {
    const needsSupabase =
      !deps.consumeRateLimit || !deps.insertConsultation || !deps.recordAuditLog;
    const fallback = needsSupabase ? createSupabaseDeps(env) : null;
    resolvedDeps = {
      consumeRateLimit: deps.consumeRateLimit ?? fallback!.consumeRateLimit,
      insertConsultation: deps.insertConsultation ?? fallback!.insertConsultation,
      recordAuditLog: deps.recordAuditLog ?? fallback!.recordAuditLog,
    };
  } catch {
    return jsonResponse(request, env, 503, {
      ok: false,
      code: 'SERVER_CONFIG_MISSING',
      message:
        'سرویس ثبت درخواست مشاوره در این محیط به پایگاه‌داده متصل نیست. لطفاً از طریق تلفن یا ایمیل تماس بگیرید.',
    });
  }

  // 6. Atomic sliding-window rate limiting across all serverless instances.
  let persistentRateLimit: PublicRateLimitResult;
  try {
    persistentRateLimit = await resolvedDeps.consumeRateLimit(
      'consultation',
      ipHash,
      rateConfig.maxRequests,
      Math.ceil(rateConfig.windowMs / 1000),
    );
  } catch {
    return jsonResponse(request, env, 503, {
      ok: false,
      code: 'RATE_LIMIT_UNAVAILABLE',
      message: 'بررسی محدودیت تعداد درخواست‌ها موقتاً در دسترس نیست. لطفاً بعداً دوباره تلاش کنید.',
    });
  }
  if (!persistentRateLimit.allowed) {
    const retryAfterSeconds = Math.max(1, persistentRateLimit.retryAfterSeconds);
    return jsonResponse(
      request,
      env,
      429,
      {
        ok: false,
        code: 'RATE_LIMITED',
        retryAfterSeconds,
        message:
          'تعداد درخواست‌های ثبت‌شده در بازه اخیر به سقف مجاز رسیده است. لطفاً دقایقی بعد دوباره تلاش کنید.',
      },
      { 'Retry-After': String(retryAfterSeconds) },
    );
  }

  // 7. Persist consultation request safely server-side.
  // This is the critical write: failure must stop the success response.
  try {
    await resolvedDeps.insertConsultation({
      full_name: validation.data.fullName,
      phone: validation.data.phone,
      normalized_phone: validation.data.normalizedPhone,
      email: validation.data.email,
      practice_area_slug: validation.data.practiceAreaSlug,
      preferred_contact_method: validation.data.preferredContactMethod,
      summary: validation.data.summary,
      privacy_consent: true,
      status: 'new',
      ip_hash: ipHash,
    });
  } catch {
    return jsonResponse(request, env, 500, {
      ok: false,
      code: 'PERSIST_FAILED',
      message:
        'ثبت درخواست مشاوره در حال حاضر با اختلال فنی مواجه شد. لطفاً لحظاتی بعد دوباره تلاش کنید یا با دفتر تماس بگیرید.',
    });
  }

  // Audit metadata is secondary. Its failure must not make a successfully
  // persisted consultation look unsaved and cause a duplicate retry.
  try {
    await resolvedDeps.recordAuditLog({
      practiceAreaSlug: validation.data.practiceAreaSlug,
      contactMethod: validation.data.preferredContactMethod,
    });
  } catch (error) {
    console.error('[consultation] audit log write failed', {
      errorName: error instanceof Error ? error.name : 'UnknownError',
    });
  }

  // 8. Return generic Persian confirmation (zero row IDs, PII echoes, or DB internals)
  return jsonResponse(request, env, 200, {
    ok: true,
    message: GENERIC_SUCCESS_MESSAGE,
  });
}
