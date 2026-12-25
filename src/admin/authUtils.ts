const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface LoginValidationResult {
  readonly isValid: boolean;
  readonly emailError: string | null;
  readonly passwordError: string | null;
}

export interface PasswordUpdateValidationResult {
  readonly isValid: boolean;
  readonly passwordError: string | null;
  readonly confirmError: string | null;
}

export function validateEmailAddress(email: string): string | null {
  const normalized = email.trim();
  if (!normalized) {
    return 'لطفاً نشانی ایمیل سازمانی خود را وارد کنید.';
  }
  if (!EMAIL_PATTERN.test(normalized)) {
    return 'فرمت نشانی ایمیل معتبر نیست.';
  }
  return null;
}

export function validateLoginInput(
  email: string,
  password: string,
): LoginValidationResult {
  const emailError = validateEmailAddress(email);
  const passwordError =
    password.length === 0
      ? 'لطفاً رمز عبور خود را وارد کنید.'
      : password.length < 6
        ? 'رمز عبور باید حداقل ۶ نویسه باشد.'
        : null;

  return {
    isValid: emailError === null && passwordError === null,
    emailError,
    passwordError,
  };
}

export function validatePasswordUpdate(
  password: string,
  confirmPassword: string,
): PasswordUpdateValidationResult {
  const passwordError =
    password.length === 0
      ? 'لطفاً رمز عبور جدید را وارد کنید.'
      : password.length < 10
        ? 'برای امنیت پنل مدیریت، رمز عبور جدید باید حداقل ۱۰ نویسه باشد.'
        : null;

  const confirmError =
    confirmPassword.length === 0
      ? 'تکرار رمز عبور جدید الزامی است.'
      : password !== confirmPassword
        ? 'رمز عبور جدید و تکرار آن یکسان نیستند.'
        : null;

  return {
    isValid: passwordError === null && confirmError === null,
    passwordError,
    confirmError,
  };
}

interface AuthLikeError {
  readonly message?: string;
  readonly status?: number;
  readonly code?: string;
}

function extractErrorDetails(error: unknown): AuthLikeError {
  if (typeof error === 'object' && error !== null) {
    const record = error as Record<string, unknown>;
    return {
      message: typeof record.message === 'string' ? record.message : undefined,
      status: typeof record.status === 'number' ? record.status : undefined,
      code: typeof record.code === 'string' ? record.code : undefined,
    };
  }
  if (typeof error === 'string') {
    return { message: error };
  }
  return {};
}

export function isSessionExpiredError(error: unknown): boolean {
  const { message = '', status, code = '' } = extractErrorDetails(error);
  const lower = `${message} ${code}`.toLowerCase();

  return (
    status === 401 ||
    lower.includes('jwt expired') ||
    lower.includes('invalid jwt') ||
    lower.includes('session_not_found') ||
    lower.includes('refresh_token_not_found') ||
    lower.includes('invalid refresh token') ||
    lower.includes('token is expired')
  );
}

/**
 * Translates Supabase Auth and network errors into safe, user-facing Persian
 * messages without leaking raw internal details or account existence.
 */
export function mapAuthErrorToPersian(error: unknown): string {
  if (isSessionExpiredError(error)) {
    return 'نشست کاربری شما منقضی شده است. لطفاً دوباره وارد شوید.';
  }

  const { message = '', status, code = '' } = extractErrorDetails(error);
  const lower = `${message} ${code}`.toLowerCase();

  if (
    lower.includes('invalid login credentials') ||
    lower.includes('invalid_credentials') ||
    status === 400 && lower.includes('credentials')
  ) {
    return 'ایمیل یا رمز عبور نادرست است. لطفاً اطلاعات ورود خود را بررسی کنید.';
  }

  // Preserve actionable database feedback instead of collapsing common Postgres
  // constraint/permission failures into the generic fallback message.
  if (code === '23505') {
    return 'این شناسه نشانی قبلاً ثبت شده است. لطفاً شناسه دیگری انتخاب کنید.';
  }
  if (code === '23514') {
    return 'یکی از مقادیر واردشده با قواعد ثبت سامانه سازگار نیست. نشانی و فیلدهای مقاله را بررسی کنید.';
  }
  if (code === '23503') {
    return 'یکی از موارد وابسته مانند دسته‌بندی، نویسنده یا رسانه معتبر نیست. فهرست را تازه‌سازی و دوباره انتخاب کنید.';
  }
  if (code === '42501') {
    return 'مجوز لازم برای این عملیات وجود ندارد. از معتبر بودن نشست و سطح دسترسی حساب اطمینان حاصل کنید.';
  }

  if (lower.includes('email not confirmed')) {
    return 'نشانی ایمیل این حساب هنوز تأیید نشده است. لطفاً با مدیر سامانه تماس بگیرید.';
  }

  if (
    status === 429 ||
    lower.includes('rate limit') ||
    lower.includes('too many requests') ||
    lower.includes('over_request_rate_limit')
  ) {
    return 'تعداد تلاش‌ها بیش از حد مجاز بوده است. لطفاً چند دقیقه دیگر دوباره تلاش کنید.';
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed')
  ) {
    return 'ارتباط با سرور احراز هویت برقرار نشد. لطفاً اتصال اینترنت یا تنظیمات Supabase را بررسی کنید.';
  }

  if (lower.includes('same password') || lower.includes('different from the old password')) {
    return 'رمز عبور جدید باید با رمز عبور فعلی متفاوت باشد.';
  }

  if (lower.includes('weak_password') || lower.includes('password should be')) {
    return 'رمز عبور انتخاب‌شده به اندازه کافی ایمن نیست. از ترکیب حروف، عدد و نشانه استفاده کنید.';
  }

  return 'در پردازش درخواست خطایی رخ داد. لطفاً دوباره تلاش کنید.';
}

export function formatPersianDateTime(isoString: string | null | undefined): string {
  if (!isoString) {
    return '—';
  }
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return '—';
  }
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(parsed);
  } catch {
    return parsed.toISOString().slice(0, 16).replace('T', ' ');
  }
}
