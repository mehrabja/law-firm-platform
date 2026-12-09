import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, RefreshCw, ShieldCheck } from 'lucide-react';
import { toPersianDigits } from '@/lib/formatters';
import type { TypedSupabaseClient } from '@/lib/supabase/client';
import { formatPersianDateTime, mapAuthErrorToPersian } from '../authUtils';
import { getRoleLabelFa, getSectionMeta } from '../config';
import { AdminSessionExpiredError, fetchSectionPreview } from '../dashboardData';
import type {
  AdminSectionId,
  AdminUserProfile,
  MetricState,
  SectionPreviewData,
} from '../types';
import { AdminIcon } from './AdminIcon';

interface SectionShellViewProps {
  readonly sectionId: Exclude<AdminSectionId, 'dashboard'>;
  readonly profile: AdminUserProfile;
  readonly client?: TypedSupabaseClient | null;
  readonly preview?: SectionPreviewData | null;
  readonly loading?: boolean;
  readonly error?: string | null;
  readonly onRetry?: () => void;
  readonly onReturnDashboard?: () => void;
  readonly onSessionExpired?: () => void;
}

function getToneClass(tone: 'published' | 'review' | 'draft' | 'neutral'): string {
  switch (tone) {
    case 'published':
      return 'text-primary font-semibold';
    case 'review':
      return 'text-accent font-semibold';
    case 'draft':
      return 'text-ink-muted';
    case 'neutral':
      return 'text-ink-soft';
  }
}

function formatTotalCount(metric: MetricState | undefined): {
  readonly text: string;
  readonly className: string;
} {
  if (!metric) {
    return { text: '—', className: 'text-ink-soft' };
  }
  switch (metric.status) {
    case 'ok':
      return { text: toPersianDigits(metric.value), className: 'text-ink' };
    case 'restricted':
      return { text: 'محدود', className: 'text-ink-soft' };
    case 'unknown':
      return { text: 'نامشخص', className: 'text-ink-soft' };
    case 'error':
      return { text: 'خطا', className: 'text-red-800' };
  }
}

export function SectionShellView({
  sectionId,
  profile,
  client = null,
  preview: previewProp,
  loading: loadingProp,
  error: errorProp,
  onRetry: onRetryProp,
  onReturnDashboard,
  onSessionExpired,
}: SectionShellViewProps) {
  const [localPreview, setLocalPreview] = useState<SectionPreviewData | null>(null);
  const [localLoading, setLocalLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const usesControlledData = previewProp !== undefined;

  const loadPreview = useCallback(async () => {
    if (usesControlledData || !client) return;
    setLocalLoading(true);
    setLocalError(null);
    try {
      const result = await fetchSectionPreview(client, sectionId, profile);
      setLocalPreview(result);
    } catch (err) {
      if (err instanceof AdminSessionExpiredError) {
        onSessionExpired?.();
        return;
      }
      setLocalError(mapAuthErrorToPersian(err));
    } finally {
      setLocalLoading(false);
    }
  }, [client, onSessionExpired, profile, sectionId, usesControlledData]);

  useEffect(() => {
    if (!usesControlledData && client) {
      void loadPreview();
    }
  }, [client, loadPreview, usesControlledData]);

  const preview = usesControlledData ? previewProp : localPreview;
  const loading = usesControlledData ? Boolean(loadingProp) : localLoading;
  const error = usesControlledData ? (errorProp ?? null) : localError;
  const handleRetry = onRetryProp ?? (() => void loadPreview());

  const meta = getSectionMeta(sectionId);
  const roleNote =
    meta.roleNotes[profile.role] ??
    `دسترسی مجاز مطابق نقش ${getRoleLabelFa(profile.role)}.`;
  const countDisplay = formatTotalCount(preview?.totalCount);

  return (
    <div className="space-y-6">
      {/* Section Header */}
      <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-3.5">
          <div className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-border bg-surface text-primary shadow-subtle">
            <AdminIcon name={meta.icon} className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-ink sm:text-2xl">
              {meta.labelFa}
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-6 text-ink-muted sm:text-sm">
              {meta.descriptionFa}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="rounded-[var(--radius-sm)] border border-border bg-surface px-4 py-2 text-start sm:text-end">
            <p className="text-[11px] text-ink-soft">تعداد کل رکوردها</p>
            <p
              className={`mt-0.5 text-lg font-bold tabular-nums ${
                loading && !preview ? 'text-ink-soft' : countDisplay.className
              }`}
            >
              {loading && !preview ? '...' : countDisplay.text}
            </p>
          </div>

          {onReturnDashboard && (
            <button
              type="button"
              onClick={onReturnDashboard}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-border-strong bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-subtle"
            >
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              <span>داشبورد</span>
            </button>
          )}
        </div>
      </div>

      {/* Role Policy & Directory Security Card */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="admin-card-surface border border-border bg-surface px-5 py-4">
          <p className="text-xs font-semibold text-primary">
            محدوده دسترسی نقش {getRoleLabelFa(profile.role)}
          </p>
          <p className="mt-1.5 text-xs leading-6 text-ink-muted">{roleNote}</p>
          {preview?.scopeNotice && (
            <p className="mt-2.5 border-t border-border pt-2 text-[11px] leading-5 text-ink-soft">
              {preview.scopeNotice}
            </p>
          )}
        </div>

        <div className="admin-card-surface flex items-start gap-3 border border-border bg-surface-subtle/70 px-5 py-4">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
          <div>
            <p className="text-xs font-semibold text-ink">
              ساختار کنترل دسترسی و مدیریت کاربران
            </p>
            <p className="mt-1 text-xs leading-6 text-ink-muted">
              {sectionId === 'users'
                ? 'فهرست حساب‌های فعال همکاران از جدول پروفایل‌های Supabase با اعمال سیاست‌های RLS نمایش داده می‌شود. تعریف یا ارتقای حساب جدید منحصراً از کنسول احراز هویت امن Supabase انجام می‌پذیرد.'
                : 'داده‌های این بخش مستقیماً از پایگاه داده و مطابق با سطح دسترسی تعریف‌شده برای نقش شما بارگذاری می‌شوند.'}
            </p>
          </div>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-3 rounded-[var(--radius-md)] border border-red-200 bg-red-50 px-5 py-4 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-2.5 text-xs leading-6 text-red-900">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-red-700"
              aria-hidden="true"
            />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] border border-red-300 bg-surface px-3 py-1 text-xs font-medium text-red-900 hover:bg-red-100"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>تلاش مجدد</span>
          </button>
        </div>
      )}

      {/* Live RLS-Scoped Preview Directory */}
      <section className="admin-card-surface overflow-hidden border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-canvas/45 px-5 py-4">
          <h3 className="font-display text-sm font-bold text-ink">
            {sectionId === 'users' ? 'فهرست کارکنان و حساب‌های سازمانی' : 'فهرست رکوردهای زنده'}
          </h3>
          <div className="flex items-center gap-3">
            {preview?.fetchedAt && (
              <span className="text-[11px] tabular-nums text-ink-soft">
                به‌روزرسانی: {formatPersianDateTime(preview.fetchedAt)}
              </span>
            )}
            <button
              type="button"
              onClick={handleRetry}
              disabled={loading}
              aria-label="به‌روزرسانی فهرست"
              className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-border bg-surface text-ink-muted hover:text-primary disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
          </div>
        </div>

        {loading && !preview ? (
          <div className="divide-y divide-border px-5" aria-hidden="true">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="flex items-center justify-between py-4">
                <div className="admin-skeleton h-3.5 w-52 rounded-[4px]" />
                <div className="admin-skeleton h-3 w-24 rounded-[4px]" />
              </div>
            ))}
          </div>
        ) : error && !preview ? (
          <div className="px-6 py-10 text-center text-xs leading-6 text-red-800">
            اطلاعات این بخش به دلیل خطای ارتباطی یا محدودیت دسترسی بارگذاری نشد.
          </div>
        ) : preview?.totalCount.status === 'restricted' ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm font-semibold text-ink">دسترسی به داده‌های این بخش محدود است</p>
            <p className="mt-1.5 text-xs leading-6 text-ink-muted">
              {preview.totalCount.reason}
            </p>
          </div>
        ) : !preview || preview.records.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-semibold text-ink">
              رکوردی در بخش «{meta.labelFa}» یافت نشد
            </p>
            <p className="mt-1.5 text-xs leading-6 text-ink-muted">
              جدول مرتبط در پایگاه داده برای سطح دسترسی فعلی خالی است.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="divide-y divide-border md:hidden">
              {preview.records.map((record) => (
                <div key={record.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-ink">{record.title}</p>
                    {record.statusLabel && (
                      <span className={`text-xs ${getToneClass(record.statusTone)}`}>
                        {record.statusLabel}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-ink-muted bidi-ltr text-start">{record.meta}</p>
                  <p className="text-[11px] tabular-nums text-ink-soft">
                    {formatPersianDateTime(record.timestamp)}
                  </p>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-start text-sm">
                <thead>
                  <tr className="border-b border-border bg-canvas/55 text-xs text-ink-muted">
                    <th scope="col" className="px-5 py-3.5 text-start font-semibold">
                      عنوان / نام
                    </th>
                    <th scope="col" className="px-5 py-3.5 text-start font-semibold">
                      شناسه یا جزئیات
                    </th>
                    <th scope="col" className="px-5 py-3.5 text-start font-semibold">
                      وضعیت
                    </th>
                    <th scope="col" className="px-5 py-3.5 text-start font-semibold">
                      آخرین تغییر
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {preview.records.map((record) => (
                    <tr key={record.id} className="transition-colors hover:bg-canvas/45">
                      <td className="px-5 py-3.5 font-medium text-ink">{record.title}</td>
                      <td className="px-5 py-3.5 text-xs text-ink-muted">{record.meta}</td>
                      <td className="px-5 py-3.5 text-xs">
                        {record.statusLabel ? (
                          <span className={getToneClass(record.statusTone)}>
                            {record.statusLabel}
                          </span>
                        ) : (
                          <span className="text-ink-soft">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-xs tabular-nums text-ink-soft">
                        {formatPersianDateTime(record.timestamp)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
