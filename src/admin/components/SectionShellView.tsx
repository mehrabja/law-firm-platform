import { AlertCircle, Info, RefreshCw } from 'lucide-react';
import { toPersianDigits } from '@/lib/formatters';
import { formatPersianDateTime } from '../authUtils';
import { getRoleLabelFa, getSectionMeta } from '../config';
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
  readonly preview: SectionPreviewData | null;
  readonly loading: boolean;
  readonly error: string | null;
  readonly onRetry: () => void;
}

function getToneClass(tone: 'published' | 'review' | 'draft' | 'neutral'): string {
  switch (tone) {
    case 'published':
      return 'text-primary font-medium';
    case 'review':
      return 'text-accent font-medium';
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
  preview,
  loading,
  error,
  onRetry,
}: SectionShellViewProps) {
  const meta = getSectionMeta(sectionId);
  const roleNote =
    meta.roleNotes[profile.role] ??
    `دسترسی مجاز مطابق نقش ${getRoleLabelFa(profile.role)}.`;
  const countDisplay = formatTotalCount(preview?.totalCount);

  return (
    <div className="space-y-6">
      {/* Section Header */}
      <div className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-3.5">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center border border-border bg-surface text-primary">
            <AdminIcon name={meta.icon} className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-ink">{meta.labelFa}</h1>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-ink-muted">
              {meta.descriptionFa}
            </p>
          </div>
        </div>

        <div className="text-left sm:text-left">
          <p className="text-xs text-ink-soft">تعداد رکوردهای قابل مشاهده</p>
          <p
            className={`mt-0.5 text-xl font-bold tabular-nums ${
              loading && !preview ? 'text-ink-soft' : countDisplay.className
            }`}
          >
            {loading && !preview ? '...' : countDisplay.text}
          </p>
        </div>
      </div>

      {/* Role Authority & Phase Boundary Note */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="border border-border bg-surface px-5 py-4">
          <p className="text-xs font-semibold text-primary">
            محدوده دسترسی نقش {getRoleLabelFa(profile.role)}
          </p>
          <p className="mt-1.5 text-xs leading-6 text-ink-muted">{roleNote}</p>
          {preview?.scopeNotice && (
            <p className="mt-2 border-t border-border pt-2 text-[11px] leading-5 text-ink-soft">
              {preview.scopeNotice}
            </p>
          )}
        </div>

        <div className="flex items-start gap-3 border border-border bg-surface-subtle/65 px-5 py-4">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
          <div>
            <p className="text-xs font-semibold text-ink">پوسته عملیاتی فاز ۵</p>
            <p className="mt-1 text-xs leading-6 text-ink-muted">
              {meta.roadmapPhaseFa} در این فاز، اتصال زنده با Supabase و کنترل دسترسی نقش‌محور
              (RLS) برای این بخش برقرار شده است.
            </p>
          </div>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-3 border border-red-900/25 bg-red-50 px-5 py-4 sm:flex-row sm:items-center"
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
            onClick={onRetry}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 border border-red-900/30 bg-surface px-3 py-1 text-xs font-medium text-red-900 hover:bg-red-100"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>تلاش مجدد</span>
          </button>
        </div>
      )}

      {/* Live RLS-Scoped Preview Table */}
      <section className="border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 className="text-sm font-semibold text-ink">
            آخرین رکوردهای ثبت‌شده در پایگاه داده
          </h2>
          {preview?.fetchedAt && (
            <span className="text-[11px] tabular-nums text-ink-soft">
              به‌روزرسانی: {formatPersianDateTime(preview.fetchedAt)}
            </span>
          )}
        </div>

        {loading && !preview ? (
          <div className="divide-y divide-border px-5" aria-hidden="true">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="flex items-center justify-between py-4">
                <div className="h-3.5 w-52 bg-surface-subtle" />
                <div className="h-3 w-24 bg-surface-subtle" />
              </div>
            ))}
          </div>
        ) : error && !preview ? (
          <div className="px-6 py-10 text-center text-xs leading-6 text-red-800">
            اطلاعات این بخش به دلیل خطای ارتباطی یا محدودیت دسترسی بارگذاری نشد.
          </div>
        ) : preview?.totalCount.status === 'restricted' ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm font-medium text-ink">دسترسی به داده‌های این بخش محدود است</p>
            <p className="mt-1.5 text-xs leading-6 text-ink-muted">
              {preview.totalCount.reason}
            </p>
          </div>
        ) : !preview || preview.records.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-ink">
              رکوردی در بخش «{meta.labelFa}» یافت نشد
            </p>
            <p className="mt-1.5 text-xs leading-6 text-ink-muted">
              جدول مرتبط در پایگاه داده برای سطح دسترسی فعلی خالی است. پس از تکمیل ابزارهای
              ایجاد و ویرایش محتوا در فاز ۶، رکوردهای جدید در این فهرست نمایش داده خواهند شد.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-right text-sm">
              <thead>
                <tr className="border-b border-border bg-canvas/55 text-xs text-ink-muted">
                  <th scope="col" className="px-5 py-3 font-medium">
                    عنوان / نام
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    شناسه یا جزئیات
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    وضعیت
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    آخرین تغییر
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {preview.records.map((record) => (
                  <tr key={record.id} className="hover:bg-canvas/40">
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
        )}
      </section>
    </div>
  );
}
