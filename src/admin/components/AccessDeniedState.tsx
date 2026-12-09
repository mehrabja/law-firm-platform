import { ArrowRight, LogOut, ShieldAlert } from 'lucide-react';
import type { AppRole } from '@/types/supabase';
import { getRoleLabelFa } from '../config';

interface AccessDeniedStateProps {
  readonly kind: 'inactive_account' | 'forbidden_section';
  readonly email?: string;
  readonly role?: AppRole;
  readonly sectionTitle?: string;
  readonly onReturnDashboard?: () => void;
  readonly onSignOut: () => void;
}

export function AccessDeniedState({
  kind,
  email,
  role,
  sectionTitle,
  onReturnDashboard,
  onSignOut,
}: AccessDeniedStateProps) {
  const isInactive = kind === 'inactive_account';

  const content = (
    <div className="admin-enter mx-auto w-full max-w-lg rounded-[var(--radius-md)] border border-border bg-surface p-7 shadow-elevated sm:p-9">
      <div className="flex h-12 w-12 items-center justify-center rounded-[var(--radius-sm)] border border-red-200 bg-red-50 text-red-700">
        <ShieldAlert className="h-6 w-6" aria-hidden="true" />
      </div>

      <h2 className="mt-5 font-display text-xl font-bold text-ink">
        {isInactive ? 'دسترسی حساب کاربری غیرفعال است' : 'عدم دسترسی به این بخش'}
      </h2>

      <p className="mt-2.5 text-sm leading-7 text-ink-muted">
        {isInactive
          ? 'نشست شما معتبر است، اما حساب کاربری شما در جدول پروفایل کارکنان وجود ندارد یا توسط مدیر سامانه غیرفعال شده است.'
          : `نقش کاربری شما (${role ? getRoleLabelFa(role) : 'نامشخص'}) مجوز مشاهده یا تغییر در بخش «${sectionTitle ?? 'درخواستی'}» را ندارد.`}
      </p>

      {email && (
        <div className="mt-4 rounded-[var(--radius-sm)] border border-border bg-surface-subtle px-3.5 py-2.5 text-xs text-ink-secondary">
          حساب جاری: <span className="bidi-ltr font-medium text-ink">{email}</span>
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        {!isInactive && onReturnDashboard && (
          <button
            type="button"
            onClick={onReturnDashboard}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-[var(--radius-sm)] bg-primary px-4 py-2 text-xs font-semibold text-ink-inverse hover:bg-primary-hover"
          >
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
            <span>بازگشت به داشبورد مجاز</span>
          </button>
        )}

        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-[var(--radius-sm)] border border-border-strong bg-surface px-4 py-2 text-xs font-medium text-ink hover:bg-surface-subtle"
        >
          <LogOut className="h-4 w-4 text-ink-soft" aria-hidden="true" />
          <span>خروج از حساب کاربری</span>
        </button>
      </div>
    </div>
  );

  if (isInactive) {
    return (
      <div
        data-admin-shell
        className="flex min-h-screen items-center justify-center bg-canvas bg-arch-grid p-4"
      >
        {content}
      </div>
    );
  }

  return <div className="py-12">{content}</div>;
}
