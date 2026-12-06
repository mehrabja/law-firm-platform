import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';
import type {
  PublishAction,
  PublishResponsePayload,
  PublishableEntity,
} from '@/lib/publish/publishHandler';

export interface TriggerSiteRebuildInput {
  readonly action: PublishAction;
  readonly entityType?: PublishableEntity;
  readonly entityId?: string;
  readonly reason?: string;
}

export interface TriggerSiteRebuildResult {
  readonly ok: boolean;
  readonly triggered: boolean;
  readonly debounced: boolean;
  readonly hookConfigured: boolean;
  readonly unavailableLocally?: boolean;
  readonly provider?: string | null;
  readonly retryAfterSeconds?: number;
  readonly message: string;
}

/**
 * Resolves the candidate publishing endpoints in order so the admin UI works
 * seamlessly on BOTH Vercel (`/api/publish-content`) and Netlify
 * (`/.netlify/functions/publish-content`) without requiring manual code edits.
 */
export function resolvePublishEndpoints(configuredOverride?: string): readonly string[] {
  const override = configuredOverride?.trim();
  if (override && override.startsWith('/') && !override.startsWith('//')) {
    return [override];
  }
  return ['/api/publish-content', '/.netlify/functions/publish-content'];
}

function readPublicEndpointOverride(): string | undefined {
  if (typeof import.meta !== 'undefined' && typeof import.meta.env === 'object') {
    const val = (import.meta.env as Record<string, string | undefined>).PUBLIC_PUBLISH_ENDPOINT;
    return val;
  }
  return undefined;
}

/**
 * Calls the protected server-side publishing endpoint using the admin's active
 * Supabase session JWT. Automatically detects Vercel vs Netlify endpoint paths.
 *
 * Security invariant: Deploy/Build Hook URLs and server-side secret credentials
 * NEVER enter browser code; this helper only forwards the user's Supabase Bearer JWT.
 */
export async function triggerSiteRebuild(
  client: SupabaseClient<Database>,
  input: TriggerSiteRebuildInput,
  fetchImpl: typeof fetch = fetch,
): Promise<TriggerSiteRebuildResult> {
  const { data: sessionData, error: sessionError } = await client.auth.getSession();
  const accessToken = sessionData.session?.access_token;

  if (sessionError || !accessToken) {
    return {
      ok: false,
      triggered: false,
      debounced: false,
      hookConfigured: false,
      message: 'نشست کاربری معتبر یافت نشد. لطفاً مجدداً وارد پنل مدیریت شوید.',
    };
  }

  const endpoints = resolvePublishEndpoints(readPublicEndpointOverride());
  let lastStatus = 0;

  for (const endpoint of endpoints) {
    try {
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(input),
      });

      lastStatus = response.status;

      // If this platform path doesn't exist (e.g. /api/* on Netlify), try next candidate
      if (response.status === 404 || response.status === 405) {
        continue;
      }

      const contentType = response.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        // Static dev server returned HTML fallback instead of serverless JSON
        continue;
      }

      const data = (await response.json()) as PublishResponsePayload;
      return {
        ok: Boolean(data.ok),
        triggered: Boolean(data.triggered),
        debounced: Boolean(data.debounced),
        hookConfigured: data.hookConfigured ?? Boolean(data.triggered || data.debounced),
        provider: data.provider ?? null,
        retryAfterSeconds: data.retryAfterSeconds,
        message:
          data.message ||
          (response.ok
            ? 'درخواست انتشار وب‌سایت ثبت شد.'
            : 'ارسال درخواست بازسازی وب‌سایت با خطا مواجه شد.'),
      };
    } catch {
      // Network failure on this candidate; try next endpoint
      continue;
    }
  }

  return {
    ok: false,
    triggered: false,
    debounced: false,
    hookConfigured: false,
    unavailableLocally: lastStatus === 0 || lastStatus === 404 || lastStatus === 405,
    message:
      'سرویس سرورلس انتشار در محیط محلی فعال نیست. پس از استقرار روی Vercel یا Netlify، بازسازی خودکار وب‌سایت از همین مسیر انجام می‌شود.',
  };
}

/**
 * Triggers a site rebuild ONLY when an active Admin saves a record with
 * `published` or `archived` status (or triggers a site-settings / manual rebuild).
 * Draft and in-review saves NEVER trigger a build.
 */
export async function notifyAdminPublishTrigger(options: {
  readonly client: SupabaseClient<Database>;
  readonly role: string;
  readonly targetStatus: 'draft' | 'in_review' | 'published' | 'archived' | 'rebuild_only';
  readonly entityType?: PublishableEntity;
  readonly entityId?: string;
  readonly reason?: string;
  readonly showLocalUnavailableNotice?: boolean;
  readonly onToast: (
    tone: 'success' | 'error' | 'info',
    title: string,
    detail?: string,
  ) => void;
}): Promise<TriggerSiteRebuildResult | null> {
  if (options.role !== 'admin') {
    return null;
  }

  if (
    options.targetStatus !== 'published' &&
    options.targetStatus !== 'archived' &&
    options.targetStatus !== 'rebuild_only'
  ) {
    return null;
  }

  const action: PublishAction =
    options.targetStatus === 'rebuild_only'
      ? 'rebuild_only'
      : options.targetStatus === 'published'
        ? 'publish'
        : 'archive';

  const result = await triggerSiteRebuild(options.client, {
    action,
    entityType: options.entityType,
    entityId: options.entityId,
    reason: options.reason,
  });

  if (result.triggered) {
    options.onToast('success', 'بازسازی وب‌سایت عمومی آغاز شد', result.message);
  } else if (result.debounced) {
    options.onToast('info', 'درخواست بازسازی ادغام شد', result.message);
  } else if (result.ok && !result.hookConfigured) {
    options.onToast('info', 'هوک بازسازی تنظیم نشده است', result.message);
  } else if (result.unavailableLocally) {
    if (options.showLocalUnavailableNotice) {
      options.onToast('info', 'محیط محلی بدون سرورلس', result.message);
    }
  } else if (!result.ok) {
    options.onToast('error', 'بازسازی خودکار سایت انجام نشد', result.message);
  }

  return result;
}

