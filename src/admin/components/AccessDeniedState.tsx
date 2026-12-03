import { ArrowRight, LogOut, ShieldAlert } from 'lucide-react';

interface AccessDeniedStateProps {
  readonly title: string;
  readonly description: string;
  readonly detail?: string;
  readonly actionLabel: string;
  readonly actionType: 'back-dashboard' | 'sign-out';
  readonly onAction: () => void;
}

export function AccessDeniedState({
  title,
  description,
  detail,
  actionLabel,
  actionType,
  onAction,
}: AccessDeniedStateProps) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg border border-border bg-surface p-7 sm:p-9">
        <div className="flex h-11 w-11 items-center justify-center border border-accent/35 bg-accent-soft/50 text-accent">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="mt-5 text-xl font-bold text-ink">{title}</h1>
        <p className="mt-2.5 text-sm leading-7 text-ink-muted">{description}</p>
        {detail && (
          <p className="mt-3 border-t border-border pt-3 text-xs leading-6 text-ink-soft">
            {detail}
          </p>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onAction}
            className="inline-flex min-h-[42px] items-center gap-2 bg-primary px-5 py-2 text-sm font-medium text-ink-inverse transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {actionType === 'sign-out' ? (
              <LogOut className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{actionLabel}</span>
          </button>

          <a
            href="/"
            className="inline-flex min-h-[42px] items-center border border-border-strong px-4 py-2 text-sm text-ink transition-colors hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            بازگشت به وب‌سایت
          </a>
        </div>
      </div>
    </div>
  );
}
