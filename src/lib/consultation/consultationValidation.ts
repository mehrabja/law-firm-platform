import type { CommentTargetType, PreferredContactMethod } from '../../types/supabase.js';

const PERSIAN_ARABIC_DIGITS: Readonly<Record<string, string>> = {
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const EMAIL_REGEX = /^[^\s@<>()[\]\\.,;:\s@"]+@(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,24}$/;
const PRACTICE_SLUG_REGEX = /^[a-z0-9\u0600-\u06FF_-]{2,80}$/i;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function toAsciiDigits(value: string): string {
  return value.replace(/[۰-۹٠-٩]/g, (ch) => PERSIAN_ARABIC_DIGITS[ch] ?? ch);
}

export function sanitizePlainText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(CONTROL_CHARS_REGEX, '').trim().slice(0, maxLength);
}

export interface NormalizedPhoneResult {
  readonly valid: boolean;
  readonly normalized: string;
  readonly rawCleaned: string;
}

/**
 * Normalizes Persian, Arabic-Indic, and international phone numbers to canonical E.164-like form.
 * Examples:
 *  - `۰۹۱۲ ۳۴۵ ۶۷۸۹`   -> `+989123456789`
 *  - `0098 912-3456789` -> `+989123456789`
 *  - `021-88776655`     -> `+982188776655`
 *  - `+44 20 7946 0958` -> `+442079460958`
 */
export function normalizePersianPhone(input: string): NormalizedPhoneResult {
  const ascii = toAsciiDigits(input).trim();
  const stripped = ascii.replace(/[\s\-().\u200C\u200F\u202A-\u202E]/g, '');

  if (!stripped || !/^\+?\d+$/.test(stripped)) {
    return { valid: false, normalized: '', rawCleaned: stripped };
  }

  let digits = stripped;
  if (digits.startsWith('00')) {
    digits = `+${digits.slice(2)}`;
  }

  // Iranian mobile (09xxxxxxxxx -> +989xxxxxxxxx) or landline (0[1-8]xxxxxxxx -> +98...)
  if (digits.startsWith('09') && digits.length === 11) {
    return {
      valid: true,
      normalized: `+98${digits.slice(1)}`,
      rawCleaned: stripped,
    };
  }

  if (digits.startsWith('9') && digits.length === 10) {
    return {
      valid: true,
      normalized: `+98${digits}`,
      rawCleaned: stripped,
    };
  }

  if (digits.startsWith('0') && digits.length >= 10 && digits.length <= 11) {
    return {
      valid: true,
      normalized: `+98${digits.slice(1)}`,
      rawCleaned: stripped,
    };
  }

  if (digits.startsWith('+980') && digits.length === 14) {
    // Handle common typo `+98 0912...`
    return {
      valid: true,
      normalized: `+98${digits.slice(4)}`,
      rawCleaned: stripped,
    };
  }

  if (digits.startsWith('+')) {
    const numPart = digits.slice(1);
    if (numPart.length >= 8 && numPart.length <= 15) {
      return { valid: true, normalized: `+${numPart}`, rawCleaned: stripped };
    }
    return { valid: false, normalized: '', rawCleaned: stripped };
  }

  if (digits.length >= 8 && digits.length <= 15) {
    return { valid: true, normalized: `+${digits}`, rawCleaned: stripped };
  }

  return { valid: false, normalized: '', rawCleaned: stripped };
}

export function normalizePreferredContactMethod(raw: unknown): PreferredContactMethod | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase();
  switch (cleaned) {
    case 'phone':
      return 'phone';
    case 'email':
      return 'email';
    case 'in_person':
    case 'in-person':
      return 'in_person';
    case 'video':
    case 'online-meeting':
    case 'online_meeting':
      return 'video';
    default:
      return null;
  }
}

export interface ValidatedConsultationSubmission {
  readonly fullName: string;
  readonly phone: string;
  readonly normalizedPhone: string;
  readonly email: string | null;
  readonly practiceAreaSlug: string;
  readonly preferredContactMethod: PreferredContactMethod;
  readonly summary: string;
  readonly privacyConsent: true;
  readonly turnstileToken: string | null;
}

export type ConsultationFieldKey =
  | 'fullName'
  | 'phone'
  | 'email'
  | 'practiceArea'
  | 'contactMethod'
  | 'summary'
  | 'confidentialityAccepted';

export interface ConsultationPayloadValidationResult {
  readonly valid: boolean;
  readonly honeypotTriggered: boolean;
  readonly data?: ValidatedConsultationSubmission;
  readonly fieldErrors: Partial<Record<ConsultationFieldKey, string>>;
  readonly message?: string;
}

/**
 * Strict server-side validator for public consultation requests.
 */
export function validateConsultationPayload(raw: unknown): ConsultationPayloadValidationResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      valid: false,
      honeypotTriggered: false,
      fieldErrors: {},
      message: 'ساختار درخواست ارسال‌شده معتبر نیست.',
    };
  }

  const rec = raw as Record<string, unknown>;

  // Honeypot anti-bot field (hidden input should always remain empty for human visitors)
  const honeypot = sanitizePlainText(rec.website ?? rec.companyWebsite ?? '', 120);
  if (honeypot.length > 0) {
    return {
      valid: false,
      honeypotTriggered: true,
      fieldErrors: {},
    };
  }

  const fieldErrors: Partial<Record<ConsultationFieldKey, string>> = {};

  const fullName = sanitizePlainText(rec.fullName ?? rec.full_name, 120);
  if (fullName.length < 3) {
    fieldErrors.fullName = 'لطفاً نام و نام خانوادگی خود را به‌طور کامل وارد کنید (حداقل ۳ نویسه).';
  }

  const rawPhone = sanitizePlainText(rec.phone, 40);
  const phoneResult = normalizePersianPhone(rawPhone);
  if (!phoneResult.valid) {
    fieldErrors.phone = 'لطفاً یک شماره تماس معتبر (موبایل یا تلفن ثابت) وارد کنید.';
  }

  const rawEmail = sanitizePlainText(rec.email, 160).toLowerCase();
  if (rawEmail && !EMAIL_REGEX.test(rawEmail)) {
    fieldErrors.email = 'نشانی ایمیل واردشده معتبر نیست.';
  }

  const rawPracticeArea = sanitizePlainText(
    rec.practiceAreaSlug ?? rec.practiceArea ?? rec.practice_area_slug,
    80,
  );
  if (!rawPracticeArea || !PRACTICE_SLUG_REGEX.test(rawPracticeArea)) {
    fieldErrors.practiceArea = 'لطفاً حوزه تخصصی مرتبط با موضوع خود را انتخاب کنید.';
  }

  const preferredContactMethod = normalizePreferredContactMethod(
    rec.preferredContactMethod ?? rec.contactMethod ?? rec.preferred_contact_method,
  );
  if (!preferredContactMethod) {
    fieldErrors.contactMethod = 'لطفاً روش ترجیحی تماس را مشخص کنید.';
  }

  const summary = sanitizePlainText(rec.summary, 2000);
  if (summary.length < 15) {
    fieldErrors.summary =
      'لطفاً خلاصه‌ای کوتاه و غیرمحرمانه از موضوع حقوقی خود بنویسید (حداقل ۱۵ نویسه).';
  }

  const privacyConsent =
    rec.privacyConsent === true ||
    rec.confidentialityAccepted === true ||
    rec.privacy_consent === true;
  if (!privacyConsent) {
    fieldErrors.confidentialityAccepted =
      'تایید آگاهی از شرایط سلب مسئولیت و عدم ارسال اسناد محرمانه الزامی است.';
  }

  const rawTurnstile = sanitizePlainText(
    rec.turnstileToken ?? rec['cf-turnstile-response'],
    2048,
  );

  if (Object.keys(fieldErrors).length > 0 || !preferredContactMethod) {
    return {
      valid: false,
      honeypotTriggered: false,
      fieldErrors,
      message: 'لطفاً خطاهای مشخص‌شده در فرم را اصلاح کرده و مجدداً تلاش کنید.',
    };
  }

  return {
    valid: true,
    honeypotTriggered: false,
    fieldErrors: {},
    data: {
      fullName,
      phone: rawPhone,
      normalizedPhone: phoneResult.normalized,
      email: rawEmail || null,
      practiceAreaSlug: rawPracticeArea,
      preferredContactMethod,
      summary,
      privacyConsent: true,
      turnstileToken: rawTurnstile || null,
    },
  };
}

export interface ValidatedCommentSubmission {
  readonly targetType: CommentTargetType;
  readonly targetId: string;
  readonly authorName: string;
  readonly authorEmail: string;
  readonly body: string;
  readonly turnstileToken: string | null;
}

export interface CommentPayloadValidationResult {
  readonly valid: boolean;
  readonly honeypotTriggered: boolean;
  readonly data?: ValidatedCommentSubmission;
  readonly message?: string;
}

export function validateCommentPayload(raw: unknown): CommentPayloadValidationResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, honeypotTriggered: false, message: 'ساختار دیدگاه نامعتبر است.' };
  }

  const rec = raw as Record<string, unknown>;
  const honeypot = sanitizePlainText(rec.website ?? '', 120);
  if (honeypot.length > 0) {
    return { valid: false, honeypotTriggered: true };
  }

  const targetType = rec.targetType ?? rec.target_type;
  if (targetType !== 'article' && targetType !== 'blog' && targetType !== 'video') {
    return { valid: false, honeypotTriggered: false, message: 'نوع محتوای هدف معتبر نیست.' };
  }

  const targetId = sanitizePlainText(rec.targetId ?? rec.target_id, 64);
  if (!UUID_REGEX.test(targetId)) {
    return { valid: false, honeypotTriggered: false, message: 'شناسه محتوای هدف معتبر نیست.' };
  }

  const authorName = sanitizePlainText(rec.authorName ?? rec.author_name, 80);
  if (authorName.length < 2) {
    return { valid: false, honeypotTriggered: false, message: 'لطفاً نام خود را وارد کنید.' };
  }

  const authorEmail = sanitizePlainText(rec.authorEmail ?? rec.author_email, 160).toLowerCase();
  if (!EMAIL_REGEX.test(authorEmail)) {
    return { valid: false, honeypotTriggered: false, message: 'نشانی ایمیل معتبر نیست.' };
  }

  const body = sanitizePlainText(rec.body, 1500);
  if (body.length < 5) {
    return {
      valid: false,
      honeypotTriggered: false,
      message: 'متن دیدگاه باید حداقل ۵ نویسه باشد.',
    };
  }

  const rawTurnstile = sanitizePlainText(
    rec.turnstileToken ?? rec['cf-turnstile-response'],
    2048,
  );

  return {
    valid: true,
    honeypotTriggered: false,
    data: {
      targetType,
      targetId,
      authorName,
      authorEmail,
      body,
      turnstileToken: rawTurnstile || null,
    },
  };
}
