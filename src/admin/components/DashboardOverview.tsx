import {
  AlertCircle,
  ArrowLeft,
  Clock,
  FileEdit,
  FileText,
  Inbox,
  Newspaper,
  RefreshCw,
  Video,
} from 'lucide-react';
import { toPersianDigits } from '@/lib/formatters';
import { formatPersianDateTime } from '../authUtils';
import {
  getRoleDescriptionFa,
  getRoleLabelFa,
  getVisibleSectionsForRole,
} from '../config';
import type {
  AdminSectionId,
  AdminUserProfile,
  DashboardOverviewData,
} from '../types';

interface DashboardOverviewProps {
  readonly profile: AdminUserProfile;
  readonly data: DashboardOverviewData | null;
  readonly loading: boolean;
  readonly error: string | null;
  readonly onRetry: () => void;
  readonly onSelectSection: (section: AdminSectionId) => void;
}

export function DashboardOverview({
  profile,
  data,
  loading,
  error,
  onRetry,
  onSelectSection,
}: DashboardOverviewProps) {
  const visibleSections = getVisibleSectionsForRole(profile.role);

  return (
    <div className="space-y-8">
      {/* Page Title & Role Scope Bar */}
      <div className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-accent">
            خوش آمدید، {profile.fullName}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink">
            داشبورد مدیریت محتوا
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            سطح دسترسی فعال: <span className="font-medium text-ink">{getRoleLabelFa(profile.role)}</span>{' '}
            · {getRoleDescriptionFa(profile.role)}
          </p>
        </div>

        {data?.fetchedAt && (
          <p className="text-xs tabular-nums text-ink-soft">
            آخرین همگام‌سازی: {formatPersianDateTime(data.fetchedAt)}
          </p>
        )}
      </div>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-4 border border-red-900/25 bg-red-50 px-5 py-4 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3 text-sm text-red-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
            <div>
              <p className="font-semibold">بارگذاری آمار زنده از پایگاه داده انجام نشد</p>
              <p className="mt-0.5 text-xs text-red-800">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 border border-red-900/30 bg-surface px-3.5 py-1.5 text-xs font-medium text-red-900 transition-colors hover:bg-red-100"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>تلاش مجدد</span>
          </button>
        </div>
      )}

      {/* Real-Data Metric Grid (6 canonical Phase 5 indicators) */}
      <section aria-label="شاخص‌های زنده سامانه">
        {loading && !data ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div
                key={index}
                className="border border-border bg-surface p-5"
                aria-hidden="true"
              >
                <div className="h-3.5 w-28 bg-surface-subtle" />
                <div className="mt-4 h-8 w-16 bg-surface-subtle" />
                <div className="mt-3 h-3 w-40 bg-surface-subtle" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <MetricCard
              label="مقالات منتشرشده"
              value={data ? toPersianDigits(data.publishedArticlesCount) : '—'}
              helper="مقالات دارای وضعیت منتشرشده در Supabase"
              icon={<FileText className="h-4 w-4 text-primary" aria-hidden="true" />}
              onClick={() => onSelectSection('articles')}
            />
            <MetricCard
              label="پیش‌نویس مقالات"
              value={data ? toPersianDigits(data.draftArticlesCount) : '—'}
              helper="مقالات در حال نگارش پیش از ارسال برای بازبینی"
              icon={<FileEdit className="h-4 w-4 text-ink-muted" aria-hidden="true" />}
              onClick={() => onSelectSection('articles')}
            />
            <MetricCard
              label="مطالب وبلاگ"
              value={data ? toPersianDigits(data.blogPostsCount) : '—'}
              helper="کل مطالب وبلاگ قابل مشاهده برای نقش شما"
              icon={<Newspaper className="h-4 w-4 text-primary" aria-hidden="true" />}
              onClick={() => onSelectSection('blog')}
            />
            <MetricCard
              label="ویدئوهای منتشرشده"
              value={data ? toPersianDigits(data.publishedVideosCount) : '—'}
              helper="ویدئوهای آموزشی دارای وضعیت انتشار عمومی"
              icon={<Video className="h-4 w-4 text-primary" aria-hidden="true" />}
              onClick={() => onSelectSection('videos')}
            />
            <MetricCard
              label="در انتظار بازبینی"
              value={data ? toPersianDigits(data.pendingReviewsCount) : '—'}
              helper="مجموع مقالات، وبلاگ، ویدئو و صفحات در صف بازبینی"
              icon={<Clock className="h-4 w-4 text-accent" aria-hidden="true" />}
              highlight={Boolean(data && data.pendingReviewsCount > 0)}
              onClick={() => onSelectSection('articles')}
            />
            <MetricCard
              label="درخواست‌های مشاوره"
              value={
                data
                  ? data.consultationRequestsCount !== null
                    ? toPersianDigits(data.consultationRequestsCount)
                    : 'محدود'
                  : '—'
              }
              helper={
                data && data.consultationRequestsCount === null
                  ? 'مشاهده پرونده‌های مشاوره فقط برای مدیر و وکیل ارجاع‌شده مجاز است.'
                  : data && data.newConsultationRequestsCount
                    ? `${toPersianDigits(data.newConsultationRequestsCount)} مورد جدید در انتظار بررسی`
                    : 'کل درخواست‌های مشاوره قابل دسترس برای نقش شما'
              }
              icon={<Inbox className="h-4 w-4 text-accent" aria-hidden="true" />}
              disabled={Boolean(data && data.consultationRequestsCount === null)}
              onClick={
                data && data.consultationRequestsCount !== null
                  ? () => onSelectSection('consultations')
                  : undefined
              }
            />
          </div>
        )}
      </section>

      {/* Lower Two-Column Layout: Latest Activities + Authorized Workspace Overview */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Latest Activities */}
        <section
          aria-label="آخرین فعالیت‌ها"
          className="border border-border bg-surface xl:col-span-8"
        >
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-ink">آخرین فعالیت‌ها</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                {data?.activitySource === 'audit_log'
                  ? 'رویدادهای ثبت‌شده در جدول activity_logs پایگاه داده'
                  : 'تازه‌ترین به‌روزرسانی‌های محتوای قابل مشاهده برای نقش شما'}
              </p>
            </div>
          </div>

          {loading && !data ? (
            <div className="divide-y divide-border px-5" aria-hidden="true">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="flex items-center justify-between py-4">
                  <div className="space-y-2">
                    <div className="h-3.5 w-48 bg-surface-subtle" />
                    <div className="h-3 w-32 bg-surface-subtle" />
                  </div>
                  <div className="h-3 w-24 bg-surface-subtle" />
                </div>
              ))}
            </div>
          ) : !data || data.activities.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-ink">هنوز فعالیتی ثبت نشده است</p>
              <p className="mt-1.5 text-xs leading-6 text-ink-muted">
                پس از ایجاد، ویرایش یا انتشار محتوا در پایگاه داده، گزارش زنده فعالیت‌ها
                در این بخش نمایش داده می‌شود.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {data.activities.map((activity) => (
                <li
                  key={activity.id}
                  className="flex flex-col gap-2 px-5 py-3.5 transition-colors hover:bg-canvas/60 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">
                      {activity.title}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      <span>{activity.entityLabel}</span>
                      <span className="mx-1.5 text-border-strong">·</span>
                      <span>{activity.subtitle}</span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3 text-xs text-ink-soft">
                    <span className="tabular-nums">
                      {formatPersianDateTime(activity.timestamp)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Role Scope & Quick Section Access */}
        <aside
          aria-label="بخش‌های مجاز میز کار"
          className="border border-border bg-surface xl:col-span-4"
        >
          <div className="border-b border-border px-5 py-4">
            <h2 className="text-base font-semibold text-ink">بخش‌های در دسترس شما</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              {toPersianDigits(visibleSections.length)} بخش مطابق سیاست‌های RLS برای نقش{' '}
              {getRoleLabelFa(profile.role)}
            </p>
          </div>

          <ul className="divide-y divide-border">
            {visibleSections
              .filter((section) => section.id !== 'dashboard')
              .slice(0, 6)
              .map((section) => (
                <li key={section.id}>
                  <button
                    type="button"
                    onClick={() => onSelectSection(section.id)}
                    className="flex w-full items-center justify-between gap-3 px-5 py-3 text-right text-sm text-ink transition-colors hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-accent"
                  >
                    <span className="font-medium">{section.labelFa}</span>
                    <ArrowLeft className="h-3.5 w-3.5 text-ink-soft" aria-hidden="true" />
                  </button>
                </li>
              ))}
          </ul>

          <div className="border-t border-border bg-canvas/55 px-5 py-4 text-xs leading-6 text-ink-muted">
            سیاست انتشار نهایی و بایگانی محتوا در پایگاه داده منحصراً برای نقش مدیر سامانه
            فعال است.
          </div>
        </aside>
      </div>
    </div>
  );
}

interface MetricCardProps {
  readonly label: string;
  readonly value: string;
  readonly helper: string;
  readonly icon: React.ReactNode;
  readonly highlight?: boolean;
  readonly disabled?: boolean;
  readonly onClick?: () => void;
}

function MetricCard({
  label,
  value,
  helper,
  icon,
  highlight = false,
  disabled = false,
  onClick,
}: MetricCardProps) {
  const baseClass = `flex flex-col justify-between border bg-surface p-5 text-right transition-colors ${
    highlight ? 'border-accent/55' : 'border-border'
  } ${
    onClick && !disabled
      ? 'cursor-pointer hover:border-primary/45 hover:bg-canvas/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
      : ''
  }`;

  const content = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-ink-muted">{label}</span>
        {icon}
      </div>
      <p
        className={`mt-3 text-2xl font-bold tabular-nums ${
          disabled ? 'text-ink-soft' : highlight ? 'text-accent' : 'text-ink'
        }`}
      >
        {value}
      </p>
      <p className="mt-2 text-[11px] leading-5 text-ink-soft">{helper}</p>
    </>
  );

  if (onClick && !disabled) {
    return (
      <button type="button" onClick={onClick} className={baseClass}>
        {content}
      </button>
    );
  }

  return <div className={baseClass}>{content}</div>;
}
