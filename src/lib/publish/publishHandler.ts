import type { SupabaseClient } from '@supabase/supabase-js';
import type { AppRole, Database } from '../../types/supabase';
import type { EnvRecord } from '../supabase/env';
import { createServerSupabaseClient } from '../supabase/server.js';
import {
  parseCooldownSeconds,
  resolveDeployHookConfig,
  type DeployProvider,
} from './deployHook.js';

export const PUBLISHABLE_ENTITIES = [
  'legal_articles',
  'blog_posts',
  'educational_videos',
  'practice_areas',
  'lawyers',
  'pages',
  'faqs',
  'offices',
] as const;

export type PublishableEntity = (typeof PUBLISHABLE_ENTITIES)[number];
export type PublishAction = 'publish' | 'archive' | 'rebuild_only';

export interface PublishRequestBody {
  readonly action: PublishAction;
  readonly entityType?: PublishableEntity;
  readonly entityId?: string;
  readonly reason?: string;
}

export interface PublishResponsePayload {
  readonly ok: boolean;
  readonly triggered?: boolean;
  readonly debounced?: boolean;
  readonly hookConfigured?: boolean;
  readonly provider?: DeployProvider | null;
  readonly retryAfterSeconds?: number;
  readonly triggeredAt?: string;
  readonly message: string;
  readonly code?: string;
}

export interface PublishActor {
  readonly userId: string;
  readonly role: AppRole;
  readonly isActive: boolean;
}

export interface PublishHandlerDeps {
  readonly env?: EnvRecord;
  readonly now?: () => number;
  readonly fetchImpl?: typeof fetch;
  readonly verifyBearerUser?: (token: string) => Promise<{ userId: string } | null>;
  readonly getActorProfile?: (userId: string) => Promise<PublishActor | null>;
  readonly updateEntityStatus?: (
    entityType: PublishableEntity,
    entityId: string,
    status: 'published' | 'archived',
    nowIso: string,
  ) => Promise<void>;
  readonly claimPublishCooldown?: (
    claimToken: string,
    cooldownSeconds: number,
    lockSeconds: number,
  ) => Promise<{ allowed: boolean; retryAfterSeconds: number }>;
  readonly completePublishCooldown?: (claimToken: string, succeeded: boolean) => Promise<void>;
  readonly recordAuditLog?: (entry: {
    actorId: string;
    action: string;
    entityType: string;
    entityId: string | null;
    summary: string;
  }) => Promise<void>;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_BODY_BYTES = 16_384;
const HOOK_TIMEOUT_MS = 8_000;

function readServerEnv(): EnvRecord {
  return typeof process !== 'undefined' && typeof process.env === 'object' ? process.env : {};
}

function getAllowedOrigin(request: Request, env: EnvRecord): string | null {
  const origin = request.headers.get('origin');
  if (!origin) return null;

  try {
    const parsedOrigin = new URL(origin);
    const requestUrl = new URL(request.url);

    // Same-origin requests are always allowed
    if (parsedOrigin.origin === requestUrl.origin) {
      return parsedOrigin.origin;
    }

    // Explicitly configured site URLs (Astro / Netlify / Vercel)
    const candidates = [
      env.PUBLIC_SITE_URL,
      env.URL, // Netlify built-in deploy URL
      env.DEPLOY_PRIME_URL, // Netlify preview URL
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
        // Ignore malformed candidate
      }
    }
  } catch {
    return null;
  }

  return null;
}

function buildSecurityHeaders(request: Request, env: EnvRecord): Headers {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, max-age=0',
    'X-Content-Type-Options': 'nosniff',
    Vary: 'Origin',
  });

  const allowedOrigin = getAllowedOrigin(request, env);
  if (allowedOrigin) {
    headers.set('Access-Control-Allow-Origin', allowedOrigin);
    headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  }

  return headers;
}

function jsonResponse(
  request: Request,
  env: EnvRecord,
  status: number,
  body: PublishResponsePayload,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: buildSecurityHeaders(request, env),
  });
}

function extractBearerToken(request: Request): string | null {
  const authHeader = request.headers.get('authorization') ?? request.headers.get('Authorization');
  if (!authHeader) return null;
  const match = /^Bearer\s+([A-Za-z0-9\-._~+/]+=*)$/i.exec(authHeader.trim());
  return match?.[1] ?? null;
}

function isPublishableEntity(value: unknown): value is PublishableEntity {
  return (
    typeof value === 'string' &&
    (PUBLISHABLE_ENTITIES as readonly string[]).includes(value)
  );
}

function validatePublishBody(raw: unknown): {
  valid: boolean;
  data?: PublishRequestBody;
  error?: string;
} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'ساختار درخواست نامعتبر است.' };
  }

  const record = raw as Record<string, unknown>;
  const action = record.action;

  if (action !== 'publish' && action !== 'archive' && action !== 'rebuild_only') {
    return {
      valid: false,
      error: 'عملیات انتشار معتبر نیست؛ پیش‌نویس‌ها باعث بازسازی سایت عمومی نمی‌شوند.',
    };
  }

  const reason =
    typeof record.reason === 'string' ? record.reason.trim().slice(0, 200) : undefined;

  if (action === 'rebuild_only') {
    return { valid: true, data: { action, reason } };
  }

  const entityType = record.entityType;
  const entityId = record.entityId;

  if (!isPublishableEntity(entityType)) {
    return { valid: false, error: 'نوع محتوای انتخاب‌شده برای انتشار مجاز نیست.' };
  }

  if (typeof entityId !== 'string' || !UUID_REGEX.test(entityId)) {
    return { valid: false, error: 'شناسه رکورد نامعتبر است.' };
  }

  return {
    valid: true,
    data: {
      action,
      entityType,
      entityId,
      reason,
    },
  };
}

function createSupabaseDeps(env: EnvRecord): Required<
  Pick<
    PublishHandlerDeps,
    | 'verifyBearerUser'
    | 'getActorProfile'
    | 'updateEntityStatus'
    | 'claimPublishCooldown'
    | 'completePublishCooldown'
    | 'recordAuditLog'
  >
> {
  const supabase: SupabaseClient<Database> = createServerSupabaseClient(env);

  return {
    async verifyBearerUser(token: string) {
      const { data, error } = await supabase.auth.getUser(token);
      if (error || !data.user) {
        return null;
      }
      return { userId: data.user.id };
    },

    async getActorProfile(userId: string) {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, role, is_active')
        .eq('id', userId)
        .maybeSingle();

      if (error || !data) {
        return null;
      }
      return {
        userId: data.id,
        role: data.role,
        isActive: data.is_active,
      };
    },

    async updateEntityStatus(entityType, entityId, status, nowIso) {
      if (entityType === 'faqs') {
        const { error } = await supabase
          .from('faqs')
          .update({ status })
          .eq('id', entityId);
        if (error) {
          throw new Error('Failed to update FAQ publication status.');
        }
        return;
      }

      const patch =
        status === 'published'
          ? { status: 'published' as const, published_at: nowIso }
          : { status: 'archived' as const };

      const { error } = await supabase
        .from(entityType)
        .update(patch)
        .eq('id', entityId);

      if (error) {
        throw new Error('Failed to update entity publication status.');
      }
    },

    async claimPublishCooldown(claimToken: string, cooldownSeconds: number, lockSeconds: number) {
      const { data, error } = await supabase.rpc('claim_publish_rebuild', {
        p_claim_token: claimToken,
        p_cooldown_seconds: cooldownSeconds,
        p_lock_seconds: lockSeconds,
      });
      if (error || !data?.[0]) {
        throw new Error('Failed to claim the atomic site rebuild cooldown.');
      }
      return {
        allowed: data[0].allowed,
        retryAfterSeconds: data[0].retry_after_seconds,
      };
    },

    async completePublishCooldown(claimToken: string, succeeded: boolean) {
      const { data, error } = await supabase.rpc('complete_publish_rebuild', {
        p_claim_token: claimToken,
        p_succeeded: succeeded,
      });
      if (error || data !== true) {
        throw new Error('Failed to complete the atomic site rebuild cooldown.');
      }
    },

    async recordAuditLog(entry) {
      await supabase.from('activity_logs').insert({
        actor_profile_id: entry.actorId,
        action: entry.action,
        entity_type: entry.entityType,
        entity_id: entry.entityId,
        metadata: { summary: entry.summary },
      });
    },
  };
}

function providerLabelFa(provider: DeployProvider | null): string {
  if (provider === 'vercel') return 'Vercel';
  if (provider === 'netlify') return 'Netlify';
  return 'سرویس استقرار';
}

/**
 * Provider-agnostic Web Standard publishing handler.
 * Runs identically behind:
 *  - Vercel Serverless Functions (`/api/publish-content.ts`)
 *  - Netlify Functions v2 (`/netlify/functions/publish-content.ts`)
 *  - Node/tsx unit tests
 */
export async function handlePublishRequest(
  request: Request,
  deps: PublishHandlerDeps = {},
): Promise<Response> {
  const env = deps.env ?? readServerEnv();
  const now = deps.now ?? (() => Date.now());
  const fetchImpl = deps.fetchImpl ?? fetch;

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
      message: 'فقط درخواست POST برای انتشار مجاز است.',
    });
  }

  const token = extractBearerToken(request);
  if (!token) {
    return jsonResponse(request, env, 401, {
      ok: false,
      code: 'UNAUTHORIZED',
      message: 'نشست احراز هویت معتبر ارسال نشده است.',
    });
  }

  // Parse body safely with size bound
  let rawBodyText = '';
  try {
    rawBodyText = await request.text();
  } catch {
    return jsonResponse(request, env, 400, {
      ok: false,
      code: 'INVALID_BODY',
      message: 'خواندن بدنه درخواست ناموفق بود.',
    });
  }

  if (rawBodyText.length > MAX_BODY_BYTES) {
    return jsonResponse(request, env, 413, {
      ok: false,
      code: 'PAYLOAD_TOO_LARGE',
      message: 'حجم درخواست بیش از حد مجاز است.',
    });
  }

  let parsedJson: unknown;
  try {
    parsedJson = rawBodyText.trim() ? JSON.parse(rawBodyText) : { action: 'rebuild_only' };
  } catch {
    return jsonResponse(request, env, 400, {
      ok: false,
      code: 'INVALID_JSON',
      message: 'ساختار JSON درخواست نامعتبر است.',
    });
  }

  const validation = validatePublishBody(parsedJson);
  if (!validation.valid || !validation.data) {
    return jsonResponse(request, env, 400, {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: validation.error ?? 'اطلاعات درخواست نامعتبر است.',
    });
  }

  let resolvedDeps: ReturnType<typeof createSupabaseDeps>;
  try {
    const needsSupabase =
      !deps.verifyBearerUser ||
      !deps.getActorProfile ||
      !deps.claimPublishCooldown ||
      !deps.completePublishCooldown ||
      !deps.updateEntityStatus ||
      !deps.recordAuditLog;

    const fallbackDeps = needsSupabase ? createSupabaseDeps(env) : null;
    resolvedDeps = {
      verifyBearerUser: deps.verifyBearerUser ?? fallbackDeps!.verifyBearerUser,
      getActorProfile: deps.getActorProfile ?? fallbackDeps!.getActorProfile,
      updateEntityStatus: deps.updateEntityStatus ?? fallbackDeps!.updateEntityStatus,
      claimPublishCooldown: deps.claimPublishCooldown ?? fallbackDeps!.claimPublishCooldown,
      completePublishCooldown: deps.completePublishCooldown ?? fallbackDeps!.completePublishCooldown,
      recordAuditLog: deps.recordAuditLog ?? fallbackDeps!.recordAuditLog,
    };
  } catch {
    return jsonResponse(request, env, 503, {
      ok: false,
      code: 'SERVER_CONFIG_MISSING',
      message: 'تنظیمات سرور Supabase برای سرویس انتشار کامل نیست.',
    });
  }

  // 1. Verify Supabase JWT against Auth server
  const verifiedUser = await resolvedDeps.verifyBearerUser(token);
  if (!verifiedUser) {
    return jsonResponse(request, env, 401, {
      ok: false,
      code: 'INVALID_SESSION',
      message: 'نشست شما منقضی یا نامعتبر است. لطفاً دوباره وارد شوید.',
    });
  }

  // 2. Enforce active admin role strictly on server
  const actor = await resolvedDeps.getActorProfile(verifiedUser.userId);
  if (!actor || !actor.isActive || actor.role !== 'admin') {
    return jsonResponse(request, env, 403, {
      ok: false,
      code: 'FORBIDDEN_ADMIN_ONLY',
      message: 'فقط مدیر فعال سامانه (Admin) مجاز به انتشار و بازسازی وب‌سایت عمومی است.',
    });
  }

  const nowMs = now();
  const nowIso = new Date(nowMs).toISOString();
  const payload = validation.data;

  // 3. Optionally update content status in Supabase when triggered directly via endpoint
  if (payload.action !== 'rebuild_only' && payload.entityType && payload.entityId) {
    try {
      await resolvedDeps.updateEntityStatus(
        payload.entityType,
        payload.entityId,
        payload.action === 'publish' ? 'published' : 'archived',
        nowIso,
      );
    } catch {
      return jsonResponse(request, env, 500, {
        ok: false,
        code: 'STATUS_UPDATE_FAILED',
        message: 'به‌روزرسانی وضعیت محتوا در پایگاه‌داده با خطا مواجه شد.',
      });
    }
  }

  // 4. Resolve & validate deploy/build hook (Vercel, Netlify, or allowlisted CI)
  const hookConfig = resolveDeployHookConfig(env);
  if (!hookConfig.configured) {
    await resolvedDeps.recordAuditLog({
      actorId: actor.userId,
      action: `publish_${payload.action}_no_hook`,
      entityType: payload.entityType ?? 'site_settings',
      entityId: payload.entityId ?? null,
      summary: 'تغییرات منتشر شد اما هوک بازسازی در متغیرهای محیطی سرور تنظیم نشده است.',
    });

    return jsonResponse(request, env, 200, {
      ok: true,
      triggered: false,
      debounced: false,
      hookConfigured: false,
      provider: null,
      message:
        'تغییرات با موفقیت ثبت شد، اما متغیر هوک بازسازی (DEPLOY_BUILD_HOOK_URL یا VERCEL_DEPLOY_HOOK_URL یا NETLIFY_BUILD_HOOK) روی سرور تنظیم نشده است.',
    });
  }

  if (!hookConfig.valid || !hookConfig.url) {
    return jsonResponse(request, env, 500, {
      ok: false,
      code: 'INVALID_HOOK_CONFIG',
      message: 'نشانی هوک بازسازی در تنظیمات سرور معتبر یا مجاز نیست.',
    });
  }

  // 5. Atomically claim a rebuild slot. This does not depend on a
  // site_settings row (which may not exist during initial production setup).
  const cooldownSeconds = parseCooldownSeconds(env);
  const claimToken = globalThis.crypto.randomUUID();
  const lockSeconds = Math.min(3600, cooldownSeconds + 15);
  let cooldown: { allowed: boolean; retryAfterSeconds: number };
  try {
    cooldown = await resolvedDeps.claimPublishCooldown(
      claimToken,
      cooldownSeconds,
      lockSeconds,
    );
  } catch {
    return jsonResponse(request, env, 503, {
      ok: false,
      code: 'PUBLISH_COOLDOWN_UNAVAILABLE',
      provider: hookConfig.provider,
      message: 'کنترل هم‌زمانی بازسازی سایت موقتاً در دسترس نیست. لطفاً بعداً دوباره تلاش کنید.',
    });
  }

  if (!cooldown.allowed) {
    try {
      await resolvedDeps.recordAuditLog({
        actorId: actor.userId,
        action: 'publish_debounced',
        entityType: payload.entityType ?? 'site_settings',
        entityId: payload.entityId ?? null,
        summary: `درخواست بازسازی تکراری به دلیل بازه محافظت (${cooldown.retryAfterSeconds} ثانیه) ادغام شد.`,
      });
    } catch (error) {
      console.error('[publish] audit log write failed', {
        action: 'publish_debounced',
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
    }

    return jsonResponse(request, env, 200, {
      ok: true,
      triggered: false,
      debounced: true,
      hookConfigured: true,
      provider: hookConfig.provider,
      retryAfterSeconds: cooldown.retryAfterSeconds,
      message: `بازسازی وب‌سایت لحظاتی قبل آغاز شده است. برای جلوگیری از بیلد تکراری، تا ${cooldown.retryAfterSeconds} ثانیه دیگر نیازی به ارسال مجدد نیست.`,
    });
  }

  // Release the slot on all hook failures. A lease also expires if the runtime
  // terminates before it can release the claim.
  const releaseCooldown = async (succeeded: boolean) => {
    try {
      await resolvedDeps.completePublishCooldown(claimToken, succeeded);
    } catch (error) {
      console.error('[publish] cooldown completion failed', {
        provider: hookConfig.provider,
        succeeded,
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
    }
  };

  // 6. Trigger provider deploy/build hook server-side (URL never exposed to browser).
  // Vercel Deploy Hooks accept a plain POST; do not send an unnecessary JSON body.
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), HOOK_TIMEOUT_MS);
  let hookRes: Response;

  try {
    const hookRequest: RequestInit = {
      method: 'POST',
      signal: controller.signal,
    };

    // Preserve the descriptive payload for non-Vercel providers that may use it.
    if (hookConfig.provider !== 'vercel') {
      hookRequest.headers = { 'Content-Type': 'application/json' };
      hookRequest.body = JSON.stringify({
        trigger_title: payload.entityType
          ? `CMS ${payload.action}: ${payload.entityType}`
          : 'CMS manual site rebuild',
      });
    }

    hookRes = await fetchImpl(hookConfig.url, hookRequest);
  } catch (error) {
    await releaseCooldown(false);
    const timedOut =
      controller.signal.aborted || (error instanceof Error && error.name === 'AbortError');
    const errorName = error instanceof Error ? error.name : 'UnknownError';

    // Log only provider/hostname/error class. Never log the hook URL or its secret token.
    console.error('[publish] deploy hook request failed', {
      provider: hookConfig.provider,
      hostname: new URL(hookConfig.url).hostname,
      errorName,
      timedOut,
    });

    return jsonResponse(request, env, timedOut ? 504 : 502, {
      ok: false,
      code: timedOut ? 'DEPLOY_HOOK_TIMEOUT' : 'DEPLOY_HOOK_NETWORK_ERROR',
      provider: hookConfig.provider,
      message: timedOut
        ? `مهلت پاسخ هوک بازسازی ${providerLabelFa(hookConfig.provider)} به پایان رسید. لطفاً گزارش‌های Runtime Logs را بررسی کنید.`
        : `ارتباط شبکه با هوک بازسازی ${providerLabelFa(hookConfig.provider)} برقرار نشد. لطفاً گزارش‌های Runtime Logs را بررسی کنید.`,
    });
  } finally {
    clearTimeout(timeoutId);
  }

  if (!hookRes.ok) {
    await releaseCooldown(false);
    return jsonResponse(request, env, 502, {
      ok: false,
      code: 'DEPLOY_HOOK_FAILED',
      provider: hookConfig.provider,
      message: `سرویس ${providerLabelFa(hookConfig.provider)} درخواست بازسازی را نپذیرفت. لطفاً وضعیت هوک استقرار را در پنل میزبانی بررسی کنید.`,
    });
  }

  // 7. Commit the successful build cooldown. Audit logging is best-effort:
  // a log write failure must not turn a successfully triggered build into an error.
  await releaseCooldown(true);
  try {
    await resolvedDeps.recordAuditLog({
      actorId: actor.userId,
      action: `publish_triggered_${hookConfig.provider ?? 'custom'}`,
      entityType: payload.entityType ?? 'site_settings',
      entityId: payload.entityId ?? null,
      summary: payload.reason
        ? `بازسازی وب‌سایت در ${providerLabelFa(hookConfig.provider)} آغاز شد: ${payload.reason}`
        : `بازسازی وب‌سایت در ${providerLabelFa(hookConfig.provider)} با موفقیت آغاز شد.`,
    });
  } catch (error) {
    console.error('[publish] audit log write failed', {
      action: 'publish_triggered',
      provider: hookConfig.provider,
      errorName: error instanceof Error ? error.name : 'UnknownError',
    });
  }

  return jsonResponse(request, env, 200, {
    ok: true,
    triggered: true,
    debounced: false,
    hookConfigured: true,
    provider: hookConfig.provider,
    triggeredAt: nowIso,
    message: `دستور بازسازی و انتشار وب‌سایت عمومی به ${providerLabelFa(hookConfig.provider)} ارسال شد.`,
  });
}
