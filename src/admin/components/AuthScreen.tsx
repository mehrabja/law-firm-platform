import { useState, type SyntheticEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import {
  validateEmailAddress,
  validateLoginInput,
  validatePasswordUpdate,
} from '../authUtils';
import type { AuthScreenMode } from '../types';

interface AuthScreenProps {
  readonly mode: AuthScreenMode;
  readonly busy: boolean;
  readonly errorMessage: string | null;
  readonly infoMessage: string | null;
  readonly configError: string | null;
  readonly brandName?: string;
  readonly onSwitchMode: (mode: AuthScreenMode) => void;
  readonly onLogin: (input: {
    readonly email: string;
    readonly password: string;
    readonly remember: boolean;
  }) => Promise<void>;
  readonly onRequestPasswordReset: (email: string) => Promise<void>;
  readonly onCompletePasswordRecovery: (newPassword: string) => Promise<void>;
}

const AUTH_INPUT_CLASS =
  'w-full min-h-[44px] rounded-[var(--radius-sm)] border border-border-strong bg-canvas/45 py-2.5 text-base text-ink placeholder:text-ink-soft focus:border-primary focus:bg-surface focus:outline-none sm:text-sm';

export function AuthScreen({
  mode,
  busy,
  errorMessage,
  infoMessage,
  configError,
  brandName,
  onSwitchMode,
  onLogin,
  onRequestPasswordReset,
  onCompletePasswordRecovery,
}: AuthScreenProps) {
  const displayBrand = brandName?.trim() || 'سامانه مدیریت محتوا';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    readonly email?: string;
    readonly password?: string;
    readonly confirmPassword?: string;
  }>({});

  async function handleLoginSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateLoginInput(email, password);
    if (!validation.isValid) {
      setFieldErrors({
        email: validation.emailError ?? undefined,
        password: validation.passwordError ?? undefined,
      });
      return;
    }
    setFieldErrors({});
    await onLogin({ email: email.trim(), password, remember });
  }

  async function handleForgotSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const emailErr = validateEmailAddress(email);
    if (emailErr) {
      setFieldErrors({ email: emailErr });
      return;
    }
    setFieldErrors({});
    await onRequestPasswordReset(email.trim());
  }

  async function handleRecoverySubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validatePasswordUpdate(password, confirmPassword);
    if (!validation.isValid) {
      setFieldErrors({
        password: validation.passwordError ?? undefined,
        confirmPassword: validation.confirmError ?? undefined,
      });
      return;
    }
    setFieldErrors({});
    await onCompletePasswordRecovery(password);
  }

  return (
    <div
      data-admin-shell
      className="relative flex min-h-screen flex-col justify-between bg-canvas bg-arch-grid px-4 py-8 sm:px-6"
    >
      {/* Top Bar Back Link */}
      <div className="mx-auto flex w-full max-w-[460px] items-center justify-between">
        <a
          href="/"
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--radius-sm)] px-2 text-xs font-medium text-ink-muted hover:bg-surface-subtle hover:text-primary"
        >
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          <span>بازگشت به وب‌سایت عمومی</span>
        </a>
        <span className="text-[11px] font-medium text-ink-soft">
          اتصال رمزنگاری‌شده
        </span>
      </div>

      {/* Main Centered Architectural Auth Card */}
      <main className="mx-auto my-8 w-full max-w-[460px]">
        <div className="admin-enter overflow-hidden rounded-[var(--radius-md)] border border-border bg-surface shadow-elevated">
          {/* Dark Institutional Header Strip */}
          <div className="relative border-b border-border-deep bg-surface-deep px-6 py-6 text-ink-inverse sm:px-8">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-accent-gold/40 bg-white/[0.06] text-accent-gold-bright">
                <Scale className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-accent-gold">
                  {displayBrand}
                </p>
                <h1 className="mt-0.5 font-display text-xl font-bold text-ink-inverse">
                  {mode === 'login' && 'ورود به پنل مدیریت'}
                  {mode === 'forgot-password' && 'بازیابی رمز عبور'}
                  {mode === 'reset-password' && 'تعیین رمز عبور جدید'}
                </h1>
              </div>
            </div>
            <p className="mt-3 text-xs leading-6 text-ink-inverse/75">
              {mode === 'login' &&
                'دسترسی اختصاصی مدیران، دبیران تحریریه، وکلا و بازبین‌های محتوا.'}
              {mode === 'forgot-password' &&
                'نشانی ایمیل سازمانی خود را وارد کنید تا پیوند بازیابی ارسال شود.'}
              {mode === 'reset-password' &&
                'لطفاً برای ادامه دسترسی به پنل، رمز عبور ایمن و جدیدی انتخاب کنید.'}
            </p>
          </div>

          <div className="p-6 sm:p-8">
            {configError && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-[var(--radius-sm)] border border-amber-300 bg-amber-50 px-4 py-3 text-xs leading-6 text-amber-950"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" aria-hidden="true" />
                <div>
                  <p className="font-semibold">پیکربندی محیطی تکمیل نشده است</p>
                  <p className="mt-0.5">{configError}</p>
                </div>
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-[var(--radius-sm)] border border-red-200 bg-red-50 px-4 py-3 text-xs leading-6 text-red-900"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
                <span>{errorMessage}</span>
              </div>
            )}

            {infoMessage && (
              <div
                role="status"
                className="mb-5 flex items-start gap-2.5 rounded-[var(--radius-sm)] border border-primary/25 bg-primary/8 px-4 py-3 text-xs leading-6 text-primary"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <span>{infoMessage}</span>
              </div>
            )}

            {mode === 'login' && (
              <form onSubmit={(e) => void handleLoginSubmit(e)} noValidate className="space-y-4">
                <div>
                  <label
                    htmlFor="admin-login-email"
                    className="mb-1.5 block text-xs font-semibold text-ink"
                  >
                    ایمیل سازمانی
                  </label>
                  <div className="relative">
                    <Mail
                      className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft"
                      aria-hidden="true"
                    />
                    <input
                      id="admin-login-email"
                      type="email"
                      autoComplete="email"
                      dir="ltr"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@domain.ir"
                      disabled={busy || Boolean(configError)}
                      aria-invalid={Boolean(fieldErrors.email)}
                      className={`${AUTH_INPUT_CLASS} bidi-ltr ps-10 pe-3.5 text-start`}
                    />
                  </div>
                  {fieldErrors.email && (
                    <p className="mt-1.5 text-xs text-red-700">{fieldErrors.email}</p>
                  )}
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label
                      htmlFor="admin-login-password"
                      className="block text-xs font-semibold text-ink"
                    >
                      رمز عبور
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setFieldErrors({});
                        onSwitchMode('forgot-password');
                      }}
                      className="text-xs font-medium text-accent hover:text-primary"
                    >
                      فراموشی رمز عبور؟
                    </button>
                  </div>
                  <div className="relative">
                    <Lock
                      className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft"
                      aria-hidden="true"
                    />
                    <input
                      id="admin-login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      dir="ltr"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      disabled={busy || Boolean(configError)}
                      aria-invalid={Boolean(fieldErrors.password)}
                      className={`${AUTH_INPUT_CLASS} bidi-ltr ps-10 pe-11 text-start`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
                      className="absolute end-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-[var(--radius-sm)] text-ink-soft hover:bg-surface-subtle hover:text-ink"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <p className="mt-1.5 text-xs text-red-700">{fieldErrors.password}</p>
                  )}
                </div>

                <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-xs text-ink-secondary">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    disabled={busy}
                    className="h-4 w-4 rounded-[3px] border-border-strong accent-primary"
                  />
                  <span>مرا در این مرورگر به خاطر بسپار</span>
                </label>

                <button
                  type="submit"
                  disabled={busy || Boolean(configError)}
                  className="btn-luxe mt-2 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-primary px-5 py-3 text-sm font-semibold text-ink-inverse hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>{busy ? 'در حال احراز هویت...' : 'ورود به میز کار مدیریت'}</span>
                </button>
              </form>
            )}

            {mode === 'forgot-password' && (
              <form onSubmit={(e) => void handleForgotSubmit(e)} noValidate className="space-y-4">
                <div>
                  <label
                    htmlFor="admin-forgot-email"
                    className="mb-1.5 block text-xs font-semibold text-ink"
                  >
                    ایمیل ثبت‌شده در سامانه
                  </label>
                  <div className="relative">
                    <Mail
                      className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft"
                      aria-hidden="true"
                    />
                    <input
                      id="admin-forgot-email"
                      type="email"
                      autoComplete="email"
                      dir="ltr"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@domain.ir"
                      disabled={busy || Boolean(configError)}
                      className={`${AUTH_INPUT_CLASS} bidi-ltr ps-10 pe-3.5 text-start`}
                    />
                  </div>
                  {fieldErrors.email && (
                    <p className="mt-1.5 text-xs text-red-700">{fieldErrors.email}</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={busy || Boolean(configError)}
                  className="btn-luxe flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-primary px-5 py-3 text-sm font-semibold text-ink-inverse hover:bg-primary-hover disabled:opacity-55"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>ارسال لینک بازنشانی رمز عبور</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFieldErrors({});
                    onSwitchMode('login');
                  }}
                  className="flex min-h-[42px] w-full items-center justify-center rounded-[var(--radius-sm)] border border-border px-4 py-2 text-xs font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink"
                >
                  بازگشت به صفحه ورود
                </button>
              </form>
            )}

            {mode === 'reset-password' && (
              <form onSubmit={(e) => void handleRecoverySubmit(e)} noValidate className="space-y-4">
                <div>
                  <label
                    htmlFor="admin-recovery-password"
                    className="mb-1.5 block text-xs font-semibold text-ink"
                  >
                    رمز عبور جدید (حداقل ۸ نویسه)
                  </label>
                  <div className="relative">
                    <KeyRound
                      className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft"
                      aria-hidden="true"
                    />
                    <input
                      id="admin-recovery-password"
                      type="password"
                      autoComplete="new-password"
                      dir="ltr"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={busy}
                      className={`${AUTH_INPUT_CLASS} bidi-ltr ps-10 pe-3.5 text-start`}
                    />
                  </div>
                  {fieldErrors.password && (
                    <p className="mt-1.5 text-xs text-red-700">{fieldErrors.password}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="admin-recovery-confirm"
                    className="mb-1.5 block text-xs font-semibold text-ink"
                  >
                    تکرار رمز عبور جدید
                  </label>
                  <input
                    id="admin-recovery-confirm"
                    type="password"
                    autoComplete="new-password"
                    dir="ltr"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    disabled={busy}
                    className={`${AUTH_INPUT_CLASS} bidi-ltr px-3.5 text-start`}
                  />
                  {fieldErrors.confirmPassword && (
                    <p className="mt-1.5 text-xs text-red-700">
                      {fieldErrors.confirmPassword}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="btn-luxe flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-primary px-5 py-3 text-sm font-semibold text-ink-inverse hover:bg-primary-hover disabled:opacity-55"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>ثبت رمز عبور جدید و ورود</span>
                </button>
              </form>
            )}

            <div className="mt-6 flex items-start gap-2.5 border-t border-border pt-4 text-[11px] leading-5 text-ink-muted">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <span>
                ثبت‌نام عمومی در این بخش غیرفعال است. برای ایجاد حساب جدید یا تنظیم سطح دسترسی با مدیر سامانه تماس بگیرید.
              </span>
            </div>
          </div>
        </div>
      </main>

      <footer className="mx-auto w-full max-w-[460px] text-center text-[11px] text-ink-soft">
        {displayBrand} — پنل مدیریت تخصصی
      </footer>
    </div>
  );
}
