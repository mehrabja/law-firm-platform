import { useEffect, useState, type SyntheticEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Scale,
} from 'lucide-react';
import { SITE_CONFIG } from '@/data/site';
import type { PublicSupabaseEnvStatus } from '@/lib/supabase/env';
import {
  mapAuthErrorToPersian,
  validateEmailAddress,
  validateLoginInput,
  validatePasswordUpdate,
} from '../authUtils';
import type { AuthScreenMode } from '../types';

interface AuthScreenProps {
  readonly initialMode?: AuthScreenMode;
  readonly isSupabaseConfigured: boolean;
  readonly supabaseConfigStatus?: PublicSupabaseEnvStatus;
  readonly initialNotice?: string;
  readonly onSignIn: (credentials: {
    readonly email: string;
    readonly password: string;
    readonly rememberSession: boolean;
  }) => Promise<void>;
  readonly onRequestPasswordReset: (email: string) => Promise<void>;
  readonly onUpdateRecoveredPassword: (newPassword: string) => Promise<void>;
  readonly onCancelRecovery?: () => void;
}

function getSafeSupabaseIssueSummary(status?: PublicSupabaseEnvStatus): {
  readonly title: string;
  readonly detail: string;
} {
  switch (status?.issue) {
    case 'invalid_key_format':
      return {
        title: 'فرمت کلید عمومی Supabase معتبر نیست',
        detail:
          'متغیرهای PUBLIC_SUPABASE_URL و PUBLIC_SUPABASE_PUBLISHABLE_KEY در مرورگر دریافت شده‌اند، اما مقدار PUBLIC_SUPABASE_PUBLISHABLE_KEY با پیشوند استاندارد sb_publishable_ شروع نمی‌شود.',
      };
    case 'secret_key_in_public':
      return {
        title: 'کلید محرمانه در متغیر عمومی قرار گرفته است',
        detail:
          'مقدار sb_secret_ هرگز نباید در PUBLIC_SUPABASE_PUBLISHABLE_KEY قرار بگیرد. از کلید عمومی sb_publishable_ استفاده کنید.',
      };
    case 'legacy_jwt_key':
      return {
        title: 'کلید قدیمی JWT پشتیبانی نمی‌شود',
        detail:
          'به‌جای کلید قدیمی anon JWT، کلید مدرن sb_publishable_ را از بخش Project Settings -> API Keys جایگزین کنید.',
      };
    case 'invalid_url':
      return {
        title: 'نشانی PUBLIC_SUPABASE_URL نامعتبر است',
        detail:
          'مقدار PUBLIC_SUPABASE_URL دریافت شده اما قالب معتبر https:// ندارد.',
      };
    case 'missing_key':
      return {
        title: 'کلید عمومی PUBLIC_SUPABASE_PUBLISHABLE_KEY تنظیم نشده است',
        detail:
          'نشانی PUBLIC_SUPABASE_URL معتبر است، اما PUBLIC_SUPABASE_PUBLISHABLE_KEY در محیط مرورگر یافت نشد.',
      };
    case 'missing_url':
      return {
        title: 'نشانی PUBLIC_SUPABASE_URL تنظیم نشده است',
        detail:
          'کلید عمومی شناسایی شد، اما PUBLIC_SUPABASE_URL در محیط مرورگر یافت نشد.',
      };
    default:
      return {
        title: 'پیکربندی محیط Supabase تکمیل نشده است',
        detail:
          'مقادیر PUBLIC_SUPABASE_URL و PUBLIC_SUPABASE_PUBLISHABLE_KEY (با پیشوند sb_publishable_) در محیط اجرای مرورگر در دسترس نیستند.',
      };
  }
}

export function AuthScreen({
  initialMode = 'login',
  isSupabaseConfigured,
  supabaseConfigStatus,
  initialNotice,
  onSignIn,
  onRequestPasswordReset,
  onUpdateRecoveredPassword,
  onCancelRecovery,
}: AuthScreenProps) {
  const configDiagnostic = getSafeSupabaseIssueSummary(supabaseConfigStatus);
  const [mode, setMode] = useState<AuthScreenMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [rememberSession, setRememberSession] = useState(true);

  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  function clearFeedback() {
    setEmailError(null);
    setPasswordError(null);
    setConfirmError(null);
    setFormError(null);
    setSuccessMessage(null);
  }

  function switchMode(nextMode: AuthScreenMode) {
    clearFeedback();
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setMode(nextMode);
  }

  async function handleLoginSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    clearFeedback();

    const validation = validateLoginInput(email, password);
    if (!validation.isValid) {
      setEmailError(validation.emailError);
      setPasswordError(validation.passwordError);
      return;
    }

    if (!isSupabaseConfigured) {
      setFormError(`${configDiagnostic.title}: ${configDiagnostic.detail}`);
      return;
    }

    setSubmitting(true);
    try {
      await onSignIn({
        email: email.trim(),
        password,
        rememberSession,
      });
    } catch (error) {
      setFormError(mapAuthErrorToPersian(error));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    clearFeedback();

    const validationError = validateEmailAddress(email);
    if (validationError) {
      setEmailError(validationError);
      return;
    }

    if (!isSupabaseConfigured) {
      setFormError(
        'ارسال پیوند بازیابی رمز عبور نیازمند پیکربندی متغیرهای Supabase در فایل محیطی است.',
      );
      return;
    }

    setSubmitting(true);
    try {
      await onRequestPasswordReset(email.trim());
      setSuccessMessage(
        'در صورت وجود حساب سازمانی با این نشانی، پیوند امن بازیابی رمز عبور به ایمیل شما ارسال شد. لطفاً صندوق ورودی و پوشه هرزنامه خود را بررسی کنید.',
      );
    } catch (error) {
      setFormError(mapAuthErrorToPersian(error));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    clearFeedback();

    const validation = validatePasswordUpdate(password, confirmPassword);
    if (!validation.isValid) {
      setPasswordError(validation.passwordError);
      setConfirmError(validation.confirmError);
      return;
    }

    setSubmitting(true);
    try {
      await onUpdateRecoveredPassword(password);
      setSuccessMessage('رمز عبور جدید با موفقیت ثبت شد. اکنون می‌توانید با رمز تازه وارد شوید.');
      setPassword('');
      setConfirmPassword('');
    } catch (error) {
      setFormError(mapAuthErrorToPersian(error));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-canvas text-ink lg:grid lg:grid-cols-12">
      {/* Institutional Archival Column */}
      <aside className="flex flex-col justify-between bg-surface-deep px-6 py-8 text-ink-inverse sm:px-10 lg:col-span-5 lg:px-12 lg:py-14">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center border border-accent-gold/40 bg-primary text-accent-gold">
              <Scale className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-base font-semibold tracking-tight text-ink-inverse">
                {SITE_CONFIG.brandName}
              </p>
              <p
                lang="en"
                dir="ltr"
                className="font-display-en text-xs tracking-[0.18em] text-accent-gold uppercase"
              >
                {SITE_CONFIG.brandEnglish}
              </p>
            </div>
          </div>

          <div className="mt-10 border-t border-white/12 pt-8 lg:mt-16">
            <p className="text-xs font-medium tracking-[0.06em] text-accent-gold">
              سامانه داخلی مدیریت محتوا و پرونده‌های مشاوره
            </p>
            <h1 className="mt-3 text-2xl font-bold leading-snug text-ink-inverse sm:text-3xl">
              ورود اعضای مجاز پنل مدیریت
            </h1>
            <p className="mt-4 max-w-md text-sm leading-7 text-ink-inverse/80">
              این بخش منحصراً برای مدیران، سردبیران، وکلا و بازبینان محتوای{' '}
              {SITE_CONFIG.brandName} طراحی شده است. ثبت‌نام عمومی در این درگاه غیرفعال
              است و دسترسی تمامی نقش‌ها در سطح پایگاه داده کنترل می‌شود.
            </p>
          </div>
        </div>

        <div className="mt-10 border-t border-white/12 pt-6">
          <dl className="grid grid-cols-1 gap-4 text-xs text-ink-inverse/75 sm:grid-cols-2">
            <div>
              <dt className="font-medium text-ink-inverse">ساختار نقش‌محور</dt>
              <dd className="mt-1 leading-6">
                تفکیک دقیق اختیارات مدیر، سردبیر، وکیل و بازبین محتوا
              </dd>
            </div>
            <div>
              <dt className="font-medium text-ink-inverse">احراز هویت امن</dt>
              <dd className="mt-1 leading-6">
                مدیریت نشست از طریق Supabase Auth بدون کلید خصوصی در مرورگر
              </dd>
            </div>
          </dl>

          <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-5 text-xs">
            <a
              href="/"
              className="inline-flex items-center gap-2 text-ink-inverse/85 transition-colors hover:text-accent-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-gold"
            >
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              <span>بازگشت به وب‌سایت عمومی</span>
            </a>
            <span className="text-ink-inverse/55">دسترسی محرمانه</span>
          </div>
        </div>
      </aside>

      {/* Authentication Form Column */}
      <section className="flex items-center justify-center px-4 py-10 sm:px-8 lg:col-span-7 lg:px-14 lg:py-16">
        <div className="w-full max-w-md border border-border bg-surface p-6 shadow-subtle sm:p-9">
          <div className="border-b border-border pb-5">
            <p className="text-xs font-medium text-accent">
              {mode === 'login'
                ? 'احراز هویت سازمانی'
                : mode === 'forgot-password'
                  ? 'بازیابی دسترسی حساب'
                  : 'تعیین رمز عبور جدید'}
            </p>
            <h2 className="mt-1.5 text-xl font-bold text-ink">
              {mode === 'login'
                ? 'ورود به پنل مدیریت'
                : mode === 'forgot-password'
                  ? 'فراموشی رمز عبور'
                  : 'ثبت رمز عبور جدید'}
            </h2>
            <p className="mt-1.5 text-xs leading-6 text-ink-muted">
              {mode === 'login'
                ? 'نشانی ایمیل سازمانی و رمز عبور خود را برای ورود به میز کار وارد کنید.'
                : mode === 'forgot-password'
                  ? 'ایمیل سازمانی ثبت‌شده را وارد کنید تا پیوند امن بازیابی رمز عبور ارسال شود.'
                  : 'رمز عبور جدید خود را با حداقل ۱۰ نویسه و ترکیب ایمن وارد کنید.'}
            </p>
          </div>

          {!isSupabaseConfigured && (
            <div
              role="status"
              className="mt-5 flex items-start gap-3 border border-accent/35 bg-accent-soft/55 px-4 py-3 text-xs leading-6 text-ink"
            >
              <Info
                className="mt-0.5 h-4 w-4 shrink-0 text-accent"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold text-ink">{configDiagnostic.title}</p>
                <p className="mt-0.5 text-ink-muted">{configDiagnostic.detail}</p>
                <p className="mt-1.5 text-[11px] text-ink-soft">
                  وضعیت دریافت در مرورگر:{' '}
                  <code dir="ltr" className="font-mono text-ink">
                    PUBLIC_SUPABASE_URL
                  </code>{' '}
                  ({supabaseConfigStatus?.urlValid ? 'معتبر' : supabaseConfigStatus?.hasUrl ? 'نامعتبر' : 'ناموجود'})
                  {' · '}
                  <code dir="ltr" className="font-mono text-ink">
                    PUBLIC_SUPABASE_PUBLISHABLE_KEY
                  </code>{' '}
                  (
                  {supabaseConfigStatus?.publishableKeyValidFormat
                    ? 'معتبر'
                    : supabaseConfigStatus?.hasPublishableKey
                      ? 'فرمت نامعتبر — نیازمند sb_publishable_'
                      : 'ناموجود'}
                  )
                </p>
              </div>
            </div>
          )}

          {initialNotice && !formError && !successMessage && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-3 border border-accent/40 bg-accent-soft/45 px-4 py-3 text-xs leading-6 text-ink"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-accent"
                aria-hidden="true"
              />
              <span>{initialNotice}</span>
            </div>
          )}

          {formError && (
            <div
              role="alert"
              aria-live="assertive"
              className="mt-5 flex items-start gap-3 border border-red-900/25 bg-red-50 px-4 py-3 text-xs leading-6 text-red-900"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-red-700"
                aria-hidden="true"
              />
              <span>{formError}</span>
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              aria-live="polite"
              className="mt-5 flex items-start gap-3 border border-primary/30 bg-primary/5 px-4 py-3 text-xs leading-6 text-primary"
            >
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span>{successMessage}</span>
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLoginSubmit} noValidate className="mt-6 space-y-5">
              <div>
                <label
                  htmlFor="admin-email"
                  className="block text-xs font-medium text-ink"
                >
                  نشانی ایمیل سازمانی
                </label>
                <div className="relative mt-1.5">
                  <Mail
                    className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft"
                    aria-hidden="true"
                  />
                  <input
                    id="admin-email"
                    name="email"
                    type="email"
                    dir="ltr"
                    autoComplete="email"
                    inputMode="email"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      if (emailError) setEmailError(null);
                    }}
                    placeholder="name@mizanlaw.ir"
                    aria-invalid={emailError !== null}
                    aria-describedby={emailError ? 'admin-email-error' : undefined}
                    className="w-full border border-border-strong bg-canvas/40 py-2.5 pr-10 pl-3 text-left text-base text-ink placeholder:text-ink-soft/70 focus:border-primary focus:bg-surface focus:outline-none sm:text-sm"
                  />
                </div>
                {emailError && (
                  <p
                    id="admin-email-error"
                    role="alert"
                    className="mt-1.5 text-xs text-red-800"
                  >
                    {emailError}
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="admin-password"
                    className="block text-xs font-medium text-ink"
                  >
                    رمز عبور
                  </label>
                  <button
                    type="button"
                    onClick={() => switchMode('forgot-password')}
                    className="text-xs font-medium text-primary underline-offset-4 transition-colors hover:text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    فراموشی رمز عبور؟
                  </button>
                </div>

                <div className="relative mt-1.5">
                  <Lock
                    className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft"
                    aria-hidden="true"
                  />
                  <input
                    id="admin-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      if (passwordError) setPasswordError(null);
                    }}
                    placeholder="••••••••••"
                    aria-invalid={passwordError !== null}
                    aria-describedby={passwordError ? 'admin-password-error' : undefined}
                    className="w-full border border-border-strong bg-canvas/40 py-2.5 pr-10 pl-11 text-left text-base text-ink placeholder:text-ink-soft/70 focus:border-primary focus:bg-surface focus:outline-none sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
                    aria-pressed={showPassword}
                    className="absolute left-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center text-ink-muted transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {passwordError && (
                  <p
                    id="admin-password-error"
                    role="alert"
                    className="mt-1.5 text-xs text-red-800"
                  >
                    {passwordError}
                  </p>
                )}
              </div>

              <div className="flex items-start gap-2.5">
                <input
                  id="admin-remember-session"
                  name="rememberSession"
                  type="checkbox"
                  checked={rememberSession}
                  onChange={(event) => setRememberSession(event.target.checked)}
                  className="mt-0.5 h-4 w-4 cursor-pointer accent-primary"
                />
                <label
                  htmlFor="admin-remember-session"
                  className="cursor-pointer text-xs leading-5 text-ink-muted"
                >
                  <span className="font-medium text-ink">مرا به خاطر بسپار</span>
                  <span className="block text-[11px] text-ink-soft">
                    در صورت غیرفعال بودن، نشست شما پس از بستن مرورگر پایان می‌یابد.
                  </span>
                </label>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 bg-primary px-5 py-2.5 text-sm font-medium text-ink-inverse transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-65 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>در حال بررسی و ورود...</span>
                  </>
                ) : (
                  <span>ورود به پنل مدیریت</span>
                )}
              </button>
            </form>
          )}

          {mode === 'forgot-password' && (
            <form onSubmit={handleForgotSubmit} noValidate className="mt-6 space-y-5">
              <div>
                <label
                  htmlFor="reset-email"
                  className="block text-xs font-medium text-ink"
                >
                  نشانی ایمیل سازمانی
                </label>
                <div className="relative mt-1.5">
                  <Mail
                    className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft"
                    aria-hidden="true"
                  />
                  <input
                    id="reset-email"
                    name="email"
                    type="email"
                    dir="ltr"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      if (emailError) setEmailError(null);
                    }}
                    placeholder="name@mizanlaw.ir"
                    aria-invalid={emailError !== null}
                    aria-describedby={emailError ? 'reset-email-error' : undefined}
                    className="w-full border border-border-strong bg-canvas/40 py-2.5 pr-10 pl-3 text-left text-base text-ink placeholder:text-ink-soft/70 focus:border-primary focus:bg-surface focus:outline-none sm:text-sm"
                  />
                </div>
                {emailError && (
                  <p
                    id="reset-email-error"
                    role="alert"
                    className="mt-1.5 text-xs text-red-800"
                  >
                    {emailError}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 bg-primary px-5 py-2.5 text-sm font-medium text-ink-inverse transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-65 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>در حال ارسال پیوند بازیابی...</span>
                  </>
                ) : (
                  <>
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                    <span>ارسال پیوند بازیابی رمز عبور</span>
                  </>
                )}
              </button>

              <div className="border-t border-border pt-4 text-center">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="text-xs font-medium text-primary transition-colors hover:text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  بازگشت به صفحه ورود
                </button>
              </div>
            </form>
          )}

          {mode === 'reset-password' && (
            <form onSubmit={handleResetSubmit} noValidate className="mt-6 space-y-5">
              <div>
                <label
                  htmlFor="new-password"
                  className="block text-xs font-medium text-ink"
                >
                  رمز عبور جدید
                </label>
                <div className="relative mt-1.5">
                  <Lock
                    className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft"
                    aria-hidden="true"
                  />
                  <input
                    id="new-password"
                    name="newPassword"
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    autoComplete="new-password"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      if (passwordError) setPasswordError(null);
                    }}
                    placeholder="حداقل ۱۰ نویسه"
                    aria-invalid={passwordError !== null}
                    aria-describedby={passwordError ? 'new-password-error' : undefined}
                    className="w-full border border-border-strong bg-canvas/40 py-2.5 pr-10 pl-11 text-left text-base text-ink placeholder:text-ink-soft/70 focus:border-primary focus:bg-surface focus:outline-none sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'پنهان کردن رمز عبور جدید' : 'نمایش رمز عبور جدید'}
                    className="absolute left-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center text-ink-muted hover:text-primary"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {passwordError && (
                  <p
                    id="new-password-error"
                    role="alert"
                    className="mt-1.5 text-xs text-red-800"
                  >
                    {passwordError}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="confirm-password"
                  className="block text-xs font-medium text-ink"
                >
                  تکرار رمز عبور جدید
                </label>
                <div className="relative mt-1.5">
                  <Lock
                    className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft"
                    aria-hidden="true"
                  />
                  <input
                    id="confirm-password"
                    name="confirmPassword"
                    type={showConfirmPassword ? 'text' : 'password'}
                    dir="ltr"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => {
                      setConfirmPassword(event.target.value);
                      if (confirmError) setConfirmError(null);
                    }}
                    placeholder="تکرار رمز عبور"
                    aria-invalid={confirmError !== null}
                    aria-describedby={confirmError ? 'confirm-password-error' : undefined}
                    className="w-full border border-border-strong bg-canvas/40 py-2.5 pr-10 pl-11 text-left text-base text-ink placeholder:text-ink-soft/70 focus:border-primary focus:bg-surface focus:outline-none sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={
                      showConfirmPassword
                        ? 'پنهان کردن تکرار رمز عبور'
                        : 'نمایش تکرار رمز عبور'
                    }
                    className="absolute left-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center text-ink-muted hover:text-primary"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {confirmError && (
                  <p
                    id="confirm-password-error"
                    role="alert"
                    className="mt-1.5 text-xs text-red-800"
                  >
                    {confirmError}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 bg-primary px-5 py-2.5 text-sm font-medium text-ink-inverse transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-65"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>در حال ذخیره رمز عبور جدید...</span>
                  </>
                ) : (
                  <span>ذخیره رمز عبور جدید</span>
                )}
              </button>

              {onCancelRecovery && (
                <div className="border-t border-border pt-4 text-center">
                  <button
                    type="button"
                    onClick={onCancelRecovery}
                    className="text-xs font-medium text-primary hover:text-accent hover:underline"
                  >
                    انصراف و بازگشت به ورود
                  </button>
                </div>
              )}
            </form>
          )}

          <div className="mt-7 border-t border-border pt-4 text-[11px] leading-6 text-ink-soft">
            حساب کاربری اعضای پنل تنها توسط مدیر سامانه تعریف می‌شود. در صورت نیاز به
            ایجاد یا فعال‌سازی دسترسی، با واحد مدیریت موسسه تماس بگیرید.
          </div>
        </div>
      </section>
    </div>
  );
}
