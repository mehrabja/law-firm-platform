import type { TypedSupabaseClient } from '@/lib/supabase/client';
import type { VideoProcessingStatus } from '@/types/supabase';

export const ALLOWED_VIDEO_MIME_TYPES = [
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'video/x-matroska',
  'video/ogg',
] as const;

export const MAX_VIDEO_FILE_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB direct to Mux

export interface VideoFileValidationResult {
  readonly valid: boolean;
  readonly error: string | null;
}

/**
 * Validates a browser video file before requesting a signed direct upload URL.
 * Video bytes are uploaded directly from the browser to Mux (never proxied).
 */
export function validateVideoUploadFile(file: {
  readonly name: string;
  readonly type: string;
  readonly size: number;
}): VideoFileValidationResult {
  if (!file.name.trim()) {
    return { valid: false, error: 'نام فایل ویدئویی معتبر نیست.' };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'فایل انتخاب‌شده خالی است.' };
  }
  if (file.size > MAX_VIDEO_FILE_BYTES) {
    return {
      valid: false,
      error: 'حجم فایل ویدئو بیش از سقف مجاز ۲ گیگابایت است.',
    };
  }

  const normalizedType = file.type.trim().toLowerCase();
  const hasAllowedMime = (ALLOWED_VIDEO_MIME_TYPES as readonly string[]).includes(normalizedType);
  const hasAllowedExt = /\.(mp4|mov|webm|mkv|ogv|m4v)$/i.test(file.name.trim());

  if (!hasAllowedMime && !(normalizedType === '' && hasAllowedExt)) {
    return {
      valid: false,
      error: 'فرمت فایل مجاز نیست. لطفاً فایل ویدئویی با فرمت MP4، MOV، WebM یا MKV انتخاب کنید.',
    };
  }

  return { valid: true, error: null };
}

/**
 * Resolves ordered upload-creation endpoints so the exact same build works on
 * both Vercel (`/api/mux-create-upload`) and Netlify (`/.netlify/functions/mux-create-upload`).
 */
export function resolveMuxUploadEndpoints(override?: string | null): readonly string[] {
  const explicit = override?.trim();
  if (explicit) {
    return [explicit];
  }

  const envEndpoint =
    typeof import.meta !== 'undefined' &&
    typeof (import.meta as { env?: Record<string, string | undefined> }).env === 'object'
      ? (import.meta as { env?: Record<string, string | undefined> }).env
          ?.PUBLIC_MUX_UPLOAD_ENDPOINT?.trim()
      : undefined;

  if (envEndpoint) {
    return [envEndpoint];
  }

  return ['/api/mux-create-upload', '/.netlify/functions/mux-create-upload'];
}

export interface CreateMuxUploadInput {
  readonly videoId?: string;
  readonly title?: string;
  readonly slug?: string;
  readonly summary?: string;
  readonly description?: string;
  readonly primaryCategoryId?: string | null;
  readonly presenterLawyerId?: string | null;
}

export interface CreateMuxUploadResult {
  readonly ok: boolean;
  readonly videoId?: string;
  readonly uploadId?: string;
  readonly uploadUrl?: string;
  readonly processingStatus?: VideoProcessingStatus;
  readonly message: string;
  readonly code?: string;
}

/**
 * Requests a short-lived signed Direct Upload URL from our serverless function
 * using the active authenticated staff member's Supabase Bearer JWT.
 */
export async function requestMuxDirectUpload(
  client: TypedSupabaseClient,
  input: CreateMuxUploadInput,
  options?: {
    readonly endpointOverride?: string | null;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<CreateMuxUploadResult> {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const { data: sessionData, error: sessionError } = await client.auth.getSession();
  const accessToken = sessionData.session?.access_token;

  if (sessionError || !accessToken) {
    return {
      ok: false,
      code: 'NO_SESSION',
      message: 'نشست کاربری شما معتبر نیست. لطفاً مجدداً وارد پنل شوید.',
    };
  }

  const endpoints = resolveMuxUploadEndpoints(options?.endpointOverride);
  let lastResult: CreateMuxUploadResult = {
    ok: false,
    code: 'ENDPOINT_UNAVAILABLE',
    message:
      'سرویس ایجاد آپلود مستقیم Mux در این محیط در دسترس نیست. پس از استقرار روی Vercel یا Netlify فعال می‌شود.',
  };

  for (let i = 0; i < endpoints.length; i += 1) {
    const endpoint = endpoints[i];
    const isLast = i === endpoints.length - 1;

    try {
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(input),
      });

      if ((response.status === 404 || response.status === 405) && !isLast) {
        continue;
      }

      const contentType = response.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        if (!isLast) continue;
        return {
          ok: false,
          code: 'ENDPOINT_NOT_JSON',
          message:
            'پاسخ معتبر از سرویس آپلود ویدئو دریافت نشد. مطمئن شوید توابع سروری روی میزبان فعال هستند.',
        };
      }

      const data = (await response.json()) as Partial<CreateMuxUploadResult>;
      lastResult = {
        ok: Boolean(data.ok && response.ok),
        videoId: data.videoId,
        uploadId: data.uploadId,
        uploadUrl: data.uploadUrl,
        processingStatus: data.processingStatus,
        code: data.code,
        message:
          data.message ??
          (response.ok
            ? 'نشانی آپلود مستقیم آماده شد.'
            : 'درخواست ایجاد نشانی آپلود با خطا مواجه شد.'),
      };
      return lastResult;
    } catch {
      if (!isLast) continue;
      return {
        ok: false,
        code: 'NETWORK_ERROR',
        message: 'ارتباط با سرویس آپلود ویدئو برقرار نشد. اتصال اینترنت را بررسی کنید.',
      };
    }
  }

  return lastResult;
}

export interface DirectUploadProgress {
  readonly loadedBytes: number;
  readonly totalBytes: number;
  readonly percent: number;
}

/**
 * Streams a video file directly from the browser to Mux via HTTP PUT with live
 * progress reporting and cancellation support via AbortSignal.
 */
export function uploadVideoFileDirectToMux(
  uploadUrl: string,
  file: File,
  options?: {
    readonly onProgress?: (progress: DirectUploadProgress) => void;
    readonly signal?: AbortSignal;
  },
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!uploadUrl.startsWith('https://')) {
      reject(new Error('نشانی آپلود مستقیم معتبر نیست.'));
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    if (file.type) {
      xhr.setRequestHeader('Content-Type', file.type);
    }

    const handleAbort = () => {
      xhr.abort();
      reject(new Error('آپلود ویدئو توسط کاربر لغو شد.'));
    };

    if (options?.signal) {
      if (options.signal.aborted) {
        handleAbort();
        return;
      }
      options.signal.addEventListener('abort', handleAbort, { once: true });
    }

    const cleanup = () => {
      options?.signal?.removeEventListener('abort', handleAbort);
    };

    xhr.upload.onprogress = (event) => {
      const total = event.lengthComputable && event.total > 0 ? event.total : file.size;
      const loaded = Math.min(event.loaded, total);
      const percent = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
      options?.onProgress?.({
        loadedBytes: loaded,
        totalBytes: total,
        percent,
      });
    };

    xhr.onload = () => {
      cleanup();
      if (xhr.status >= 200 && xhr.status < 300) {
        options?.onProgress?.({
          loadedBytes: file.size,
          totalBytes: file.size,
          percent: 100,
        });
        resolve();
      } else {
        reject(
          new Error(
            `انتقال مستقیم فایل به Mux ناموفق بود (کد وضعیت ${xhr.status}). لطفاً دوباره تلاش کنید.`,
          ),
        );
      }
    };

    xhr.onerror = () => {
      cleanup();
      reject(
        new Error(
          'خطای شبکه هنگام انتقال فایل به سرورهای Mux رخ داد. لطفاً اتصال خود را بررسی کرده و دوباره تلاش کنید.',
        ),
      );
    };

    xhr.onabort = () => {
      cleanup();
    };

    xhr.send(file);
  });
}

export function getVideoProcessingMeta(status: VideoProcessingStatus): {
  readonly labelFa: string;
  readonly descriptionFa: string;
  readonly badgeClass: string;
} {
  switch (status) {
    case 'ready':
      return {
        labelFa: 'آماده پخش',
        descriptionFa: 'ویدئو در Mux پردازش شده و شناسه پخش عمومی آن آماده است.',
        badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-900',
      };
    case 'processing':
      return {
        labelFa: 'در حال پردازش',
        descriptionFa: 'فایل دریافت شد؛ Mux در حال رمزگذاری تطبیقی و ساخت تصویر بندانگشتی است.',
        badgeClass: 'border-amber-200 bg-amber-50 text-amber-900',
      };
    case 'uploading':
      return {
        labelFa: 'در انتظار آپلود',
        descriptionFa: 'نشانی آپلود مستقیم صادر شده و سیستم منتظر تکمیل ارسال فایل است.',
        badgeClass: 'border-sky-200 bg-sky-50 text-sky-900',
      };
    case 'errored':
      return {
        labelFa: 'خطا در پردازش',
        descriptionFa: 'پردازش ویدئو در Mux با خطا متوقف شد. فایل دیگری انتخاب و مجدداً آپلود کنید.',
        badgeClass: 'border-red-200 bg-red-50 text-red-900',
      };
    case 'draft':
    default:
      return {
        labelFa: 'بدون فایل ویدئویی',
        descriptionFa: 'هنوز فایل ویدئویی برای این نشست به Mux آپلود نشده است.',
        badgeClass: 'border-border bg-surface-subtle text-ink-secondary',
      };
  }
}

export function buildMuxPosterPreviewUrl(playbackId: string | null | undefined): string | null {
  if (!playbackId || !/^[A-Za-z0-9_-]{8,128}$/.test(playbackId.trim())) {
    return null;
  }
  return `https://image.mux.com/${playbackId.trim()}/thumbnail.webp?time=2`;
}
