import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  AppRole,
  Database,
  PublicationStatus,
  VideoProcessingStatus,
} from '../../types/supabase';
import type { EnvRecord } from '../supabase/env';
import { createServerSupabaseClient } from '../supabase/server.js';
import {
  resolveAllowedRequestOrigin,
  resolveMuxApiCredentials,
  resolveMuxCorsOrigin,
} from './muxSecurity.js';
import { readRequestBodyWithLimit } from '../http/readRequestBody.js';

export interface MuxCreateUploadRequestBody {
  readonly videoId?: string;
  readonly title?: string;
  readonly slug?: string;
  readonly summary?: string;
  readonly description?: string;
  readonly primaryCategoryId?: string | null;
  readonly presenterLawyerId?: string | null;
}

export interface MuxCreateUploadResponsePayload {
  readonly ok: boolean;
  readonly videoId?: string;
  readonly uploadId?: string;
  readonly uploadUrl?: string;
  readonly processingStatus?: VideoProcessingStatus;
  readonly message: string;
  readonly code?: string;
}

export interface MuxUploadActor {
  readonly userId: string;
  readonly role: AppRole;
  readonly isActive: boolean;
  readonly lawyerId: string | null;
}

export interface ExistingVideoRecord {
  readonly id: string;
  readonly status: PublicationStatus;
  readonly createdBy: string | null;
  readonly presenterLawyerId: string | null;
}

export interface MuxCreateUploadDeps {
  readonly env?: EnvRecord;
  readonly fetchImpl?: typeof fetch;
  readonly verifyBearerUser?: (token: string) => Promise<{ userId: string } | null>;
  readonly getActorProfile?: (userId: string) => Promise<MuxUploadActor | null>;
  readonly getVideoById?: (videoId: string) => Promise<ExistingVideoRecord | null>;
  readonly createDraftVideo?: (input: {
    title: string;
    slug: string;
    summary: string;
    description: string;
    primaryCategoryId: string | null;
    presenterLawyerId: string | null;
    createdBy: string;
  }) => Promise<{ id: string }>;
  readonly attachMuxUpload?: (
    videoId: string,
    uploadId: string,
  ) => Promise<void>;
  readonly recordAuditLog?: (entry: {
    actorId: string;
    action: string;
    entityId: string;
    metadata: Record<string, string | null>;
  }) => Promise<void>;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_BODY_BYTES = 16_384;
const MUX_API_TIMEOUT_MS = 10_000;
const MUX_DIRECT_UPLOADS_ENDPOINT = 'https://api.mux.com/video/v1/uploads';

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
    headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  }

  return headers;
}

function jsonResponse(
  request: Request,
  env: EnvRecord,
  status: number,
  body: MuxCreateUploadResponsePayload,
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

function sanitizeDraftSlug(rawSlug: string | undefined, title: string): string {
  const source = (rawSlug?.trim() || title.trim())
    .toLowerCase()
    .replace(/[\u200C\u200D]/g, '-')
    .replace(/[^a-z0-9\u0600-\u06FF\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);

  const base = source.length >= 2 ? source : 'video';
  if (rawSlug?.trim() && source.length >= 2) {
    return source;
  }
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${base}-${suffix}`;
}

function canActorUploadToVideo(actor: MuxUploadActor, video: ExistingVideoRecord): boolean {
  if (actor.role === 'admin') return true;
  if (actor.role === 'reviewer') return false;

  // Match Migration 005 RLS: non-admins cannot modify published/archived videos.
  if (video.status !== 'draft' && video.status !== 'in_review') {
    return false;
  }

  if (actor.role === 'editor') {
    return true;
  }

  // role === 'lawyer'
  return (
    video.createdBy === actor.userId ||
    (Boolean(actor.lawyerId) && video.presenterLawyerId === actor.lawyerId)
  );
}

function createSupabaseDeps(env: EnvRecord): Required<
  Pick<
    MuxCreateUploadDeps,
    | 'verifyBearerUser'
    | 'getActorProfile'
    | 'getVideoById'
    | 'createDraftVideo'
    | 'attachMuxUpload'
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
      const [profileRes, lawyerRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, role, is_active')
          .eq('id', userId)
          .maybeSingle(),
        supabase
          .from('lawyers')
          .select('id')
          .eq('profile_id', userId)
          .maybeSingle(),
      ]);

      if (profileRes.error || !profileRes.data) {
        return null;
      }

      return {
        userId: profileRes.data.id,
        role: profileRes.data.role,
        isActive: profileRes.data.is_active,
        lawyerId: lawyerRes.data?.id ?? null,
      };
    },

    async getVideoById(videoId: string) {
      const { data, error } = await supabase
        .from('educational_videos')
        .select('id, status, created_by, presenter_lawyer_id')
        .eq('id', videoId)
        .maybeSingle();

      if (error || !data) {
        return null;
      }

      return {
        id: data.id,
        status: data.status,
        createdBy: data.created_by,
        presenterLawyerId: data.presenter_lawyer_id,
      };
    },

    async createDraftVideo(input) {
      const { data, error } = await supabase
        .from('educational_videos')
        .insert({
          title: input.title,
          slug: input.slug,
          summary: input.summary,
          description: input.description,
          primary_category_id: input.primaryCategoryId,
          presenter_lawyer_id: input.presenterLawyerId,
          created_by: input.createdBy,
          status: 'draft',
          processing_status: 'draft',
          is_demo: false,
        })
        .select('id')
        .single();

      if (error || !data) {
        throw new Error('Failed to create draft educational video.');
      }

      return { id: data.id };
    },

    async attachMuxUpload(videoId: string, uploadId: string) {
      const { error } = await supabase
        .from('educational_videos')
        .update({
          mux_upload_id: uploadId,
          mux_asset_id: null,
          mux_playback_id: null,
          last_mux_event_id: null,
          processing_status: 'uploading',
        })
        .eq('id', videoId);

      if (error) {
        throw new Error('Failed to attach Mux upload ID to video record.');
      }
    },

    async recordAuditLog(entry) {
      await supabase.from('activity_logs').insert({
        actor_profile_id: entry.actorId,
        action: entry.action,
        entity_type: 'educational_videos',
        entity_id: entry.entityId,
        metadata: entry.metadata,
      });
    },
  };
}

/**
 * Provider-agnostic Web Standard handler for creating Mux Direct Upload URLs.
 * Runs identically behind:
 *  - Vercel Serverless Functions (`/api/mux-create-upload.ts`)
 *  - Netlify Functions v2 (`/netlify/functions/mux-create-upload.ts`)
 *  - Unit tests
 */
export async function handleMuxCreateUpload(
  request: Request,
  deps: MuxCreateUploadDeps = {},
): Promise<Response> {
  const env = deps.env ?? readServerEnv();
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
      message: 'فقط درخواست POST برای ایجاد نشانی آپلود مستقیم Mux مجاز است.',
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

  const bodyRead = await readRequestBodyWithLimit(request, MAX_BODY_BYTES);
  if (!bodyRead.ok) {
    const tooLarge = bodyRead.reason === 'too_large';
    return jsonResponse(request, env, tooLarge ? 413 : 400, {
      ok: false,
      code: tooLarge ? 'PAYLOAD_TOO_LARGE' : 'INVALID_BODY',
      message: tooLarge
        ? 'حجم درخواست بیش از حد مجاز است.'
        : 'خواندن بدنه درخواست ناموفق بود.',
    });
  }
  const rawBodyText = bodyRead.text;

  let parsedBody: MuxCreateUploadRequestBody;
  try {
    const parsed = rawBodyText.trim() ? JSON.parse(rawBodyText) : {};
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Expected JSON object');
    }
    parsedBody = parsed as MuxCreateUploadRequestBody;
  } catch {
    return jsonResponse(request, env, 400, {
      ok: false,
      code: 'INVALID_JSON',
      message: 'ساختار JSON درخواست نامعتبر است.',
    });
  }

  let resolvedDeps: ReturnType<typeof createSupabaseDeps>;
  try {
    const needsSupabase =
      !deps.verifyBearerUser ||
      !deps.getActorProfile ||
      !deps.getVideoById ||
      !deps.createDraftVideo ||
      !deps.attachMuxUpload ||
      !deps.recordAuditLog;

    const fallback = needsSupabase ? createSupabaseDeps(env) : null;
    resolvedDeps = {
      verifyBearerUser: deps.verifyBearerUser ?? fallback!.verifyBearerUser,
      getActorProfile: deps.getActorProfile ?? fallback!.getActorProfile,
      getVideoById: deps.getVideoById ?? fallback!.getVideoById,
      createDraftVideo: deps.createDraftVideo ?? fallback!.createDraftVideo,
      attachMuxUpload: deps.attachMuxUpload ?? fallback!.attachMuxUpload,
      recordAuditLog: deps.recordAuditLog ?? fallback!.recordAuditLog,
    };
  } catch {
    return jsonResponse(request, env, 503, {
      ok: false,
      code: 'SUPABASE_SERVER_CONFIG_MISSING',
      message: 'تنظیمات سرور Supabase برای سرویس ویدئو کامل نیست.',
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

  // 2. Enforce active staff role (admin, editor, lawyer only; reviewer denied)
  const actor = await resolvedDeps.getActorProfile(verifiedUser.userId);
  if (
    !actor ||
    !actor.isActive ||
    (actor.role !== 'admin' && actor.role !== 'editor' && actor.role !== 'lawyer')
  ) {
    return jsonResponse(request, env, 403, {
      ok: false,
      code: 'FORBIDDEN_ROLE',
      message: 'نقش کاربری شما مجوز آپلود ویدئو به Mux را ندارد.',
    });
  }

  // 3. Validate Mux server credentials
  const muxCreds = resolveMuxApiCredentials(env);
  if (!muxCreds.configured || !muxCreds.authHeader) {
    return jsonResponse(request, env, 503, {
      ok: false,
      code: 'MUX_NOT_CONFIGURED',
      message:
        'تنظیمات سرور Mux کامل نیست. لطفاً متغیرهای MUX_TOKEN_ID و MUX_TOKEN_SECRET را در تنظیمات سرور ثبت کنید.',
    });
  }

  // 4. Resolve non-wildcard CORS origin for browser direct PUT to Mux
  const corsOrigin = resolveMuxCorsOrigin(request, env);
  if (!corsOrigin) {
    return jsonResponse(request, env, 400, {
      ok: false,
      code: 'INVALID_ORIGIN',
      message: 'مبدا درخواست برای ایجاد آپلود مستقیم Mux معتبر نیست.',
    });
  }

  // 5. Resolve or create target educational_videos row with strict ownership checks
  let targetVideoId: string;
  if (parsedBody.videoId !== undefined) {
    if (typeof parsedBody.videoId !== 'string' || !UUID_REGEX.test(parsedBody.videoId)) {
      return jsonResponse(request, env, 400, {
        ok: false,
        code: 'INVALID_VIDEO_ID',
        message: 'شناسه ویدئو نامعتبر است.',
      });
    }

    const existing = await resolvedDeps.getVideoById(parsedBody.videoId);
    if (!existing) {
      return jsonResponse(request, env, 404, {
        ok: false,
        code: 'VIDEO_NOT_FOUND',
        message: 'رکورد ویدئوی موردنظر یافت نشد.',
      });
    }

    if (!canActorUploadToVideo(actor, existing)) {
      return jsonResponse(request, env, 403, {
        ok: false,
        code: 'FORBIDDEN_VIDEO_SCOPE',
        message: 'شما مجوز جایگزینی یا آپلود فایل ویدئویی برای این رکورد را ندارید.',
      });
    }

    targetVideoId = existing.id;
  } else {
    const title = typeof parsedBody.title === 'string' ? parsedBody.title.trim() : '';
    if (title.length < 2 || title.length > 200) {
      return jsonResponse(request, env, 400, {
        ok: false,
        code: 'INVALID_TITLE',
        message: 'برای ایجاد پیش‌نویس ویدئو، عنوان معتبر (حداقل ۲ کاراکتر) الزامی است.',
      });
    }

    const primaryCategoryId =
      typeof parsedBody.primaryCategoryId === 'string' &&
      UUID_REGEX.test(parsedBody.primaryCategoryId)
        ? parsedBody.primaryCategoryId
        : null;

    let presenterLawyerId: string | null = null;
    if (actor.role === 'lawyer') {
      presenterLawyerId = actor.lawyerId;
    } else if (
      typeof parsedBody.presenterLawyerId === 'string' &&
      UUID_REGEX.test(parsedBody.presenterLawyerId)
    ) {
      presenterLawyerId = parsedBody.presenterLawyerId;
    }

    try {
      const created = await resolvedDeps.createDraftVideo({
        title,
        slug: sanitizeDraftSlug(
          typeof parsedBody.slug === 'string' ? parsedBody.slug : undefined,
          title,
        ),
        summary:
          typeof parsedBody.summary === 'string' ? parsedBody.summary.trim().slice(0, 600) : '',
        description:
          typeof parsedBody.description === 'string'
            ? parsedBody.description.trim().slice(0, 4000)
            : '',
        primaryCategoryId,
        presenterLawyerId,
        createdBy: actor.userId,
      });
      targetVideoId = created.id;
    } catch {
      return jsonResponse(request, env, 500, {
        ok: false,
        code: 'VIDEO_DRAFT_CREATE_FAILED',
        message: 'ایجاد رکورد پیش‌نویس ویدئو در پایگاه‌داده ناموفق بود.',
      });
    }
  }

  // 6. Request Direct Upload URL from Mux REST API server-side
  let uploadId = '';
  let uploadUrl = '';
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), MUX_API_TIMEOUT_MS);

    let muxResponse: Response;
    try {
      muxResponse = await fetchImpl(MUX_DIRECT_UPLOADS_ENDPOINT, {
        method: 'POST',
        headers: {
          Authorization: muxCreds.authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          cors_origin: corsOrigin,
          new_asset_settings: {
            playback_policy: ['public'],
            passthrough: targetVideoId,
          },
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeoutId);
    }

    if (!muxResponse.ok) {
      return jsonResponse(request, env, 502, {
        ok: false,
        code: 'MUX_API_ERROR',
        message:
          'سرویس Mux درخواست ایجاد نشانی آپلود مستقیم را نپذیرفت. لطفاً اعتبار کلیدهای Mux را در تنظیمات سرور بررسی کنید.',
      });
    }

    const muxPayload = (await muxResponse.json()) as {
      data?: { id?: unknown; url?: unknown };
    };
    if (
      typeof muxPayload?.data?.id !== 'string' ||
      typeof muxPayload?.data?.url !== 'string' ||
      !muxPayload.data.url.startsWith('https://')
    ) {
      return jsonResponse(request, env, 502, {
        ok: false,
        code: 'MUX_INVALID_RESPONSE',
        message: 'پاسخ دریافتی از سرویس Mux ساختار معتبری نداشت.',
      });
    }

    uploadId = muxPayload.data.id;
    uploadUrl = muxPayload.data.url;
  } catch {
    return jsonResponse(request, env, 504, {
      ok: false,
      code: 'MUX_API_TIMEOUT',
      message: 'ارتباط با سرور Mux برقرار نشد. لطفاً لحظاتی بعد دوباره تلاش کنید.',
    });
  }

  // 7. Store uploadId & mark video as uploading + audit log
  try {
    await resolvedDeps.attachMuxUpload(targetVideoId, uploadId);
    await resolvedDeps.recordAuditLog({
      actorId: actor.userId,
      action: 'mux_direct_upload_created',
      entityId: targetVideoId,
      metadata: {
        mux_upload_id: uploadId,
        cors_origin: corsOrigin,
      },
    });
  } catch {
    return jsonResponse(request, env, 500, {
      ok: false,
      code: 'VIDEO_UPDATE_FAILED',
      message: 'ذخیره شناسه آپلود Mux در پایگاه‌داده با خطا مواجه شد.',
    });
  }

  return jsonResponse(request, env, 200, {
    ok: true,
    videoId: targetVideoId,
    uploadId,
    uploadUrl,
    processingStatus: 'uploading',
    message: 'نشانی امن آپلود مستقیم Mux آماده شد.',
  });
}
