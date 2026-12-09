import { useCallback, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastTone = 'success' | 'error' | 'info';

export interface ToastItem {
  readonly id: string;
  readonly tone: ToastTone;
  readonly title: string;
  readonly detail?: string;
  readonly description?: string;
}

export type ToastMessage = ToastItem;

export function useToasts() {
  const [toasts, setToasts] = useState<readonly ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (tone: ToastTone, title: string, detail?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, tone, title, detail, description: detail }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 5500);
    },
    [],
  );

  return { toasts, pushToast, dismissToast };
}

interface ToastRegionProps {
  readonly toasts: readonly ToastItem[];
  readonly onDismiss: (id: string) => void;
}

export function ToastRegion({ toasts, onDismiss }: ToastRegionProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-label="اعلان‌های سیستم"
      className="pointer-events-none fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] end-5 z-50 flex w-[min(92vw,390px)] flex-col gap-2.5"
    >
      {toasts.map((toast) => {
        const isError = toast.tone === 'error';
        const isSuccess = toast.tone === 'success';
        const bodyText = toast.detail ?? toast.description;

        return (
          <div
            key={toast.id}
            role={isError ? 'alert' : 'status'}
            aria-live={isError ? 'assertive' : 'polite'}
            className={`admin-toast-enter pointer-events-auto flex items-start justify-between gap-3 rounded-[var(--radius-md)] border px-4 py-3.5 shadow-elevated ${
              isError
                ? 'border-red-200 bg-red-50 text-red-950'
                : isSuccess
                  ? 'border-primary/35 bg-surface text-ink'
                  : 'border-accent/35 bg-surface text-ink'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {isError ? (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
              ) : isSuccess ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              ) : (
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              )}
              <div className="text-xs leading-5">
                <p className="font-semibold">{toast.title}</p>
                {bodyText && (
                  <p className="mt-0.5 text-[11px] opacity-85">{bodyText}</p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="بستن اعلان"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] opacity-70 transition-opacity hover:bg-black/5 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
