import type { SupabaseClient } from '@supabase/supabase-js';
import type { CommentTargetType, Database } from '../../types/supabase';
import { resolveAllowedRequestOrigin } from '../mux/muxSecurity';
import type { EnvRecord } from '../supabase/env';
import { createServerSupabaseClient } from '../supabase/server';
import { validateCommentPayload } from './consultationValidation';
import {
  extractClientIp,
  hashClientIp,
  InMemoryRateLimiter,
  verifyTurnstileToken,
} from './turnstile';

export interface SubmitCommentDeps {
  readonly env?: EnvRecord;
  readonly nowMs?: () => number;
  readonly fetchImpl?: typeof fetch;
  readonly rateLimiter?: InMemoryRateLimiter;
  readonly areCommentsEnabled?: () => Promise<boolean>;
  readonly verifyPublishedTarget?: (
    targetType: CommentTargetType,
    targetId: string,
  ) => Promise<boolean>;
  readonly insertPendingComment?: (input: {
    target_type: CommentTargetType;
    target_id: string;
    author_name: string;
    author_email: string;
    body: string;
    status: 'pending';
  }) => Promise<void>;
}

const MAX_BODY_BYTES = 8_192;
const sharedCommentLimiter = new InMemoryRateLimiter();

function readServerEnv(): EnvRecord {
  return typeof process !== 'undefined' && typeof process.env === 'object' ? process.env : {};
}

function buildSecurityHeaders(request: Request, env: EnvRecord): Headers {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, max-age=0',
    'X-Content-Type-Options': 'nosniff',
    Vary: 'Origin',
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
  body: Record<string, unknown>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: buildSecurityHeaders(request, env),
  });
}

function createSupabaseDeps(env: EnvRecord): Required<
  Pick<SubmitCommentDeps, 'areCommentsEnabled' | 'verifyPublishedTarget' | 'insertPendingComment'>
> {
  const supabase: SupabaseClient<Database> = createServerSupabaseClient(env);

  return {
    async areCommentsEnabled() {
      const { data, error } = await supabase
        .from('site_settings')
        .select('comments_enabled')
        .limit(1)
        .maybeSingle();
      if (error || !data) return false;
      return Boolean(data.comments_enabled);
    },

    async verifyPublishedTarget(targetType, targetId) {
      if (targetType === 'article') {
        const { data, error } = await supabase
          .from('legal_articles')
          .select('id')
          .eq('id', targetId)
          .eq('status', 'published')
          .eq('is_demo', false)
          .maybeSingle();
        if (error) throw new Error('Failed to validate comment target.');
        return Boolean(data);
      }

      if (targetType === 'blog') {
        const { data, error } = await supabase
          .from('blog_posts')
          .select('id')
          .eq('id', targetId)
          .eq('status', 'published')
          .eq('is_demo', false)
          .maybeSingle();
        if (error) throw new Error('Failed to validate comment target.');
        return Boolean(data);
      }

      const { data, error } = await supabase
        .from('educational_videos')
        .select('id')
        .eq('id', targetId)
        .eq('status', 'published')
        .eq('is_demo', false)
        .maybeSingle();
      if (error) throw new Error('Failed to validate comment target.');
      return Boolean(data);
    },

    async insertPendingComment(input) {
      const { error } = await supabase.from('comments').insert(input);
      if (error) {
        throw new Error('Failed to insert pending comment.');
      }
    },
  };
}

/**
 * Optional provider-agnostic handler for moderated visitor comments.
 * Strictly disabled by default unless `site_settings.comments_enabled === true`.
 * All accepted comments are saved with `status = 'pending'` for admin moderation.
 */
export async function handleSubmitComment(
  request: Request,
  deps: SubmitCommentDeps = {},
): Promise<Response> {
  const env = deps.env ?? readServerEnv();
  const nowMs = deps.nowMs ?? (() => Date.now());
  const fetchImpl = deps.fetchImpl ?? fetch;
  const rateLimiter = deps.rateLimiter ?? sharedCommentLimiter;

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
      message: 'فقط درخواست POST مجاز است.',
    });
  }

  let resolvedDeps: ReturnType<typeof createSupabaseDeps>;
  try {
    const needsSupabase =
      !deps.areCommentsEnabled || !deps.verifyPublishedTarget || !deps.insertPendingComment;
    const fallback = needsSupabase ? createSupabaseDeps(env) : null;
    resolvedDeps = {
      areCommentsEnabled: deps.areCommentsEnabled ?? fallback!.areCommentsEnabled,
      verifyPublishedTarget: deps.verifyPublishedTarget ?? fallback!.verifyPublishedTarget,
      insertPendingComment: deps.insertPendingComment ?? fallback!.insertPendingComment,
    };
  } catch {
    return jsonResponse(request, env, 503, {
      ok: false,
      code: 'SERVER_CONFIG_MISSING',
      message: 'سرویس ثبت دیدگاه در این محیط پیکربندی نشده است.',
    });
  }

  // Enforce default-off comment toggle from site_settings
  const enabled = await resolvedDeps.areCommentsEnabled();
  if (!enabled) {
    return jsonResponse(request, env, 403, {
      ok: false,
      code: 'COMMENTS_DISABLED',
      message: 'ثبت دیدگاه عمومی در حال حاضر توسط مدیریت سایت غیرفعال است.',
    });
  }

  let rawBody = '';
  try {
    rawBody = await request.text();
  } catch {
    return jsonResponse(request, env, 400, {
      ok: false,
      code: 'INVALID_BODY',
      message: 'خواندن اطلاعات دیدگاه ناموفق بود.',
    });
  }

  if (new TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) {
    return jsonResponse(request, env, 413, {
      ok: false,
      code: 'PAYLOAD_TOO_LARGE',
      message: 'حجم دیدگاه بیش از حد مجاز است.',
    });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return jsonResponse(request, env, 400, {
      ok: false,
      code: 'INVALID_JSON',
      message: 'ساختار JSON معتبر نیست.',
    });
  }

  const validation = validateCommentPayload(parsed);
  if (validation.honeypotTriggered) {
    return jsonResponse(request, env, 200, {
      ok: true,
      message: 'دیدگاه شما ثبت شد و پس از بررسی مدیریت نمایش داده خواهد شد.',
    });
  }
  if (!validation.valid || !validation.data) {
    return jsonResponse(request, env, 400, {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: validation.message ?? 'اطلاعات دیدگاه معتبر نیست.',
    });
  }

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
  const limitCheck = rateLimiter.checkAndRecord(ipHash, 5, 15 * 60 * 1000, nowMs());
  if (!limitCheck.allowed) {
    return jsonResponse(request, env, 429, {
      ok: false,
      code: 'RATE_LIMITED',
      message: 'تعداد دیدگاه‌های ارسالی بیش از حد مجاز است. لطفاً کمی بعد تلاش کنید.',
    });
  }

  const turnstile = await verifyTurnstileToken(
    validation.data.turnstileToken,
    env,
    clientIp,
    fetchImpl,
  );
  if (!turnstile.ok) {
    const configurationFailure =
      turnstile.reason === 'missing_secret_required' ||
      turnstile.reason === 'production_configuration_missing';
    return jsonResponse(request, env, configurationFailure ? 503 : 403, {
      ok: false,
      code: 'TURNSTILE_FAILED',
      message: 'اعتبارسنجی امنیتی تایید نشد. لطفاً دوباره تلاش کنید.',
    });
  }

  let targetIsPubliclyVisible: boolean;
  try {
    targetIsPubliclyVisible = await resolvedDeps.verifyPublishedTarget(
      validation.data.targetType,
      validation.data.targetId,
    );
  } catch {
    return jsonResponse(request, env, 503, {
      ok: false,
      code: 'TARGET_VALIDATION_UNAVAILABLE',
      message: 'بررسی محتوای مرجع دیدگاه موقتاً در دسترس نیست. لطفاً بعداً دوباره تلاش کنید.',
    });
  }

  if (!targetIsPubliclyVisible) {
    return jsonResponse(request, env, 400, {
      ok: false,
      code: 'INVALID_COMMENT_TARGET',
      message: 'محتوای مرجع دیدگاه معتبر یا قابل نمایش نیست.',
    });
  }

  try {
    await resolvedDeps.insertPendingComment({
      target_type: validation.data.targetType,
      target_id: validation.data.targetId,
      author_name: validation.data.authorName,
      author_email: validation.data.authorEmail,
      body: validation.data.body,
      status: 'pending',
    });
  } catch {
    return jsonResponse(request, env, 500, {
      ok: false,
      code: 'COMMENT_SAVE_FAILED',
      message: 'ثبت دیدگاه با خطا مواجه شد. لطفاً لحظاتی بعد دوباره تلاش کنید.',
    });
  }

  return jsonResponse(request, env, 200, {
    ok: true,
    message: 'دیدگاه شما ثبت شد و پس از تایید مدیریت نمایش داده خواهد شد.',
  });
}
