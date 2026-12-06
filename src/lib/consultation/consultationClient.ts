import type { ConsultationFieldKey } from './consultationValidation';

export interface ConsultationClientPayload {
  readonly fullName: string;
  readonly phone: string;
  readonly email: string;
  readonly practiceArea: string;
  readonly contactMethod: string;
  readonly summary: string;
  readonly confidentialityAccepted: boolean;
  readonly website?: string;
  readonly turnstileToken?: string | null;
}

export interface ConsultationClientResult {
  readonly ok: boolean;
  readonly message: string;
  readonly code?: string;
  readonly fieldErrors?: Partial<Record<ConsultationFieldKey, string>>;
  readonly retryAfterSeconds?: number;
  readonly unavailableLocally?: boolean;
}

/**
 * Resolves ordered consultation endpoints so the exact same static build works
 * seamlessly on both Vercel (`/api/submit-consultation`) and Netlify (`/.netlify/functions/submit-consultation`).
 */
export function resolveConsultationEndpoints(override?: string | null): readonly string[] {
  const explicit = override?.trim();
  if (explicit) {
    return [explicit];
  }

  return ['/api/submit-consultation', '/.netlify/functions/submit-consultation'];
}

/**
 * Submits a public consultation request to the active serverless endpoint with
 * automatic Vercel -> Netlify fallback and safe error normalization.
 */
export async function submitConsultationRequest(
  payload: ConsultationClientPayload,
  options?: {
    readonly endpointOverride?: string | null;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<ConsultationClientResult> {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const endpoints = resolveConsultationEndpoints(options?.endpointOverride);
  let lastStatus = 0;

  for (let i = 0; i < endpoints.length; i += 1) {
    const endpoint = endpoints[i];
    const isLast = i === endpoints.length - 1;

    try {
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      lastStatus = response.status;

      if ((response.status === 404 || response.status === 405) && !isLast) {
        continue;
      }

      const contentType = response.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        if (!isLast) continue;
        return {
          ok: false,
          code: 'ENDPOINT_UNAVAILABLE',
          unavailableLocally: true,
          message:
            'سرویس ثبت آنلاین درخواست مشاوره در این محیط در دسترس نیست. لطفاً پس از استقرار روی سرور یا از طریق تلفن و ایمیل با دفتر تماس بگیرید.',
        };
      }

      const data = (await response.json()) as Partial<ConsultationClientResult>;
      return {
        ok: Boolean(data.ok && response.ok),
        code: data.code,
        fieldErrors: data.fieldErrors,
        retryAfterSeconds: data.retryAfterSeconds,
        message:
          data.message ??
          (response.ok
            ? 'درخواست مشاوره شما با موفقیت ثبت شد.'
            : 'ارسال درخواست مشاوره با خطا مواجه شد. لطفاً دوباره تلاش کنید.'),
      };
    } catch {
      if (!isLast) continue;
      return {
        ok: false,
        code: 'NETWORK_ERROR',
        unavailableLocally: lastStatus === 0,
        message:
          'ارتباط با سرور ثبت درخواست برقرار نشد. لطفاً اتصال اینترنت خود را بررسی کرده و دوباره تلاش کنید.',
      };
    }
  }

  return {
    ok: false,
    code: 'ENDPOINT_UNAVAILABLE',
    unavailableLocally: lastStatus === 0 || lastStatus === 404 || lastStatus === 405,
    message:
      'سرویس ثبت درخواست مشاوره در این محیط در دسترس نیست. لطفاً از طریق تلفن یا ایمیل با دفتر تماس بگیرید.',
  };
}
