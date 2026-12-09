import { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  FileEdit,
  FileText,
  Inbox,
  Loader2,
  Newspaper,
  RefreshCw,
  Rocket,
  Video,
} from 'lucide-react';
import { toPersianDigits } from '@/lib/formatters';
import type { TypedSupabaseClient } from '@/lib/supabase/client';
import { formatPersianDateTime } from '../authUtils';
import {
  getRoleDescriptionFa,
  getRoleLabelFa,
  getVisibleSectionsForRole,
} from '../config';
import { notifyAdminPublishTrigger } from '../publishClient';
import type { ToastTone } from './cms/ToastRegion';
import type {
  AdminSectionId,
  AdminUserProfile,
  DashboardOverviewData,
  MetricState,
} from '../types';

interface DashboardOverviewProps {
  readonly profile: AdminUserProfile;
  readonly client: TypedSupabaseClient | null;
  readonly data: DashboardOverviewData | null;
  readonly loading: boolean;
  readonly error: string | null;
  readonly onRetry: () => void;
  readonly onSelectSection: (section: AdminSectionId) => void;
  readonly onToast?: (tone: ToastTone, title: string, detail?: string) => void;
}

function formatMetricDisplay(
  metric: MetricState | undefined,
  defaultHelper: string,
): {
  readonly displayValue: string;
  readonly helperText: string;
  readonly tone: 'default' | 'accent' | 'muted' | 'error';
  readonly interactive: boolean;
} {
  if (!metric) {
    return {
      displayValue: '—',
      helperText: defaultHelper,
      tone: 'muted',
      interactive: false,
    };
  }

  switch (metric.status) {
    case 'ok':
      return {
        displayValue: toPersianDigits(metric.value),
        helperText: defaultHelper,
        tone: 'default',
        interactive: true,
      };
    case 'restricted':
      return {
        displayValue: 'محدود',
        helperText: metric.reason,
        tone: 'muted',
        interactive: false,
      };
    case 'unknown':
      return {
        displayValue: 'نامشخص',
        helperText: metric.reason,
        tone: 'muted',
        interactive: false,
      };
    case 'error':
      return {
        displayValue: 'خطا',
        helperText: metric.message,
        tone: 'error',
        interactive: false,
      };
  }
}

export function DashboardOverview({
  profile,
  client,
  data,
  loading,
  error,
  onRetry,
  onSelectSection,
  onToast,
}: DashboardOverviewProps) {
  const visibleSections = getVisibleSectionsForRole(profile.role);
  const [rebuilding, setRebuilding] = useState(false);
  const [rebuildFeedback, setRebuildFeedback] = useState<string | null>(null);

  async function handleManualSiteRebuild() {
    if (!client || profile.role !== 'admin' || rebuilding) return;
    setRebuilding(true);
    setRebuildFeedback(null);
    try {
      const result = await notifyAdminPublishTrigger({
        client,
        role: profile.role,
        targetStatus: 'rebuild_only',
        reason: 'انتشار و بازسازی دستی از داشبورد مدیریت',
        showLocalUnavailableNotice: true,
        onToast: onToast ?? (() => {}),
      });
      if (result) {
        setRebuildFeedback(result.message);
      }
    } finally {
      setRebuilding(false);
    }
  }

  const consultationsHelper = (() => {
    const newMetric = data?.newConsultationRequests;
    if (newMetric) {
      switch (newMetric.status) {
        case 'ok':
          if (newMetric.value > 0) {
            return `${toPersianDigits(newMetric.value)} مورد جدید در انتظار بررسی`;
          }
          break;
        case 'error':
          return `خطا در دریافت تعداد درخواست‌های جدید: ${newMetric.message}`;
        case 'unknown':
          return `تعداد درخواست‌های جدید نامشخص است: ${newMetric.reason}`;
        case 'restricted':
          return `شمارش درخواست‌های جدید محدود است: ${newMetric.reason}`;
      }
    }
    return profile.role === 'lawyer'
      ? 'درخواست‌های مشاوره ارجاع‌شده به پرونده وکیل شما'
      : 'کل درخواست‌های مشاوره قابل دسترس برای نقش شما';
  })();

  const publishedArticlesDisplay = formatMetricDisplay(
    data?.publishedArticles,
    profile.role === 'lawyer'
      ? 'مقالات منتشرشده متعلق به شما در پایگاه داده'
      : 'مقالات دارای وضعیت منتشرشده در Supabase',
  );
  const draftArticlesDisplay = formatMetricDisplay(
    data?.draftArticles,
    profile.role === 'lawyer'
      ? 'پیش‌نویس مقالات متعلق به شما پیش از ارسال برای بازبینی'
      : 'مقالات در حال نگارش پیش از ارسال برای بازبینی',
  );
  const blogPostsDisplay = formatMetricDisplay(
    data?.blogPosts,
    profile.role === 'lawyer'
      ? 'مطالب وبلاگ متعلق به شما در پایگاه داده'
      : 'کل مطالب وبلاگ قابل مشاهده برای نقش شما',
  );
  const publishedVideosDisplay = formatMetricDisplay(
    data?.publishedVideos,
    profile.role === 'lawyer'
      ? 'ویدئوهای منتشرشده ارائه‌شده یا ثبت‌شده توسط شما'
      : 'ویدئوهای آموزشی دارای وضعیت انتشار عمومی',
  );
  const pendingReviewsDisplay = formatMetricDisplay(
    data?.pendingReviews,
    profile.role === 'lawyer'
      ? 'مجموع مقالات، وبلاگ و ویدئوهای شما در صف بازبینی'
      : 'مجموع مقالات، وبلاگ، ویدئو و صفحات در صف بازبینی',
  );
  const consultationsDisplay = formatMetricDisplay(
    data?.consultationRequests,
    consultationsHelper,
  );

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
            سطح دسترسی فعال:{' '}
            <span className="font-medium text-ink">
              {getRoleLabelFa(profile.role)}
            </span>{' '}
            · {getRoleDescriptionFa(profile.role)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {profile.role === 'admin' && client && (
            <button
              type="button"
              onClick={() => void handleManualSiteRebuild()}
              disabled={rebuilding}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 border border-primary bg-primary px-4 py-2 text-xs font-semibold text-ink-inverse transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {rebuilding ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Rocket className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{rebuilding ? 'در حال ارسال دستور بازسازی...' : 'انتشار و بازسازی سایت'}</span>
            </button>
          )}
          {data?.fetchedAt && (
            <p className="text-xs tabular-nums text-ink-soft">
              آخرین همگام‌سازی: {formatPersianDateTime(data.fetchedAt)}
            </p>
          )}
        </div>
      </div>

      {rebuildFeedback && (
        <div
          role="status"
          aria-live="polite"
          className="border border-primary/25 bg-surface px-5 py-3.5 text-xs leading-6 text-ink-secondary"
        >
          {rebuildFeedback}
        </div>
      )}

      {/* Global or Partial Error Banner */}
      {(error || data?.hasPartialErrors) && (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-4 border border-red-900/25 bg-red-50 px-5 py-4 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3 text-sm text-red-900">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-red-700"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">
                {error
                  ? 'بارگذاری آمار زنده از پایگاه داده انجام نشد'
                  : 'برخی شاخص‌ها با خطای دریافت یا عدم قطعیت مواجه شدند'}
              </p>
              <p className="mt-0.5 text-xs text-red-800">
                {error ??
                  'شاخص‌های دارای خطا با وضعیت «خطا» یا «نامشخص» علامت‌گذاری شده‌اند و هرگز به‌صورت عدد صفر نمایش داده نمی‌شوند.'}
              </p>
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
              value={publishedArticlesDisplay.displayValue}
              helper={publishedArticlesDisplay.helperText}
              tone={publishedArticlesDisplay.tone}
              icon={<FileText className="h-4 w-4 text-primary" aria-hidden="true" />}
              onClick={
                publishedArticlesDisplay.interactive
                  ? () => onSelectSection('articles')
                  : undefined
              }
            />
            <MetricCard
              label="پیش‌نویس مقالات"
              value={draftArticlesDisplay.displayValue}
              helper={draftArticlesDisplay.helperText}
              tone={draftArticlesDisplay.tone}
              icon={<FileEdit className="h-4 w-4 text-ink-muted" aria-hidden="true" />}
              onClick={
                draftArticlesDisplay.interactive
                  ? () => onSelectSection('articles')
                  : undefined
              }
            />
            <MetricCard
              label="مطالب وبلاگ"
              value={blogPostsDisplay.displayValue}
              helper={blogPostsDisplay.helperText}
              tone={blogPostsDisplay.tone}
              icon={<Newspaper className="h-4 w-4 text-primary" aria-hidden="true" />}
              onClick={
                blogPostsDisplay.interactive
                  ? () => onSelectSection('blog')
                  : undefined
              }
            />
            <MetricCard
              label="ویدئوهای منتشرشده"
              value={publishedVideosDisplay.displayValue}
              helper={publishedVideosDisplay.helperText}
              tone={publishedVideosDisplay.tone}
              icon={<Video className="h-4 w-4 text-primary" aria-hidden="true" />}
              onClick={
                publishedVideosDisplay.interactive
                  ? () => onSelectSection('videos')
                  : undefined
              }
            />
            <MetricCard
              label="در انتظار بازبینی"
              value={pendingReviewsDisplay.displayValue}
              helper={pendingReviewsDisplay.helperText}
              tone={
                data?.pendingReviews.status === 'ok' && data.pendingReviews.value > 0
                  ? 'accent'
                  : pendingReviewsDisplay.tone
              }
              highlight={
                data?.pendingReviews.status === 'ok' && data.pendingReviews.value > 0
              }
              icon={<Clock className="h-4 w-4 text-accent" aria-hidden="true" />}
              onClick={
                pendingReviewsDisplay.interactive
                  ? () => onSelectSection('articles')
                  : undefined
              }
            />
            <MetricCard
              label="درخواست‌های مشاوره"
              value={consultationsDisplay.displayValue}
              helper={consultationsDisplay.helperText}
              tone={consultationsDisplay.tone}
              icon={<Inbox className="h-4 w-4 text-accent" aria-hidden="true" />}
              onClick={
                consultationsDisplay.interactive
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
          ) : data?.activitiesError && data.activities.length === 0 ? (
            <div role="alert" className="px-6 py-10 text-center">
              <p className="text-sm font-semibold text-red-900">
                دریافت فهرست فعالیت‌ها با خطا مواجه شد
              </p>
              <p className="mt-1.5 text-xs leading-6 text-red-800">
                {data.activitiesError}
              </p>
              <button
                type="button"
                onClick={onRetry}
                className="mt-4 inline-flex min-h-[36px] items-center gap-1.5 border border-border-strong px-4 py-1.5 text-xs font-medium text-ink hover:bg-surface-subtle"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>تلاش مجدد</span>
              </button>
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
            <>
              {data.activitiesError && (
                <div
                  role="alert"
                  className="border-b border-red-900/20 bg-red-50 px-5 py-2.5 text-xs text-red-900"
                >
                  بخشی از داده‌های فعالیت بارگذاری نشد: {data.activitiesError}
                </div>
              )}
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
            </>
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
                    className="flex w-full items-center justify-between gap-3 px-5 py-3 text-start text-sm text-ink transition-colors hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-accent"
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
  readonly tone: 'default' | 'accent' | 'muted' | 'error';
  readonly icon: React.ReactNode;
  readonly highlight?: boolean;
  readonly onClick?: () => void;
}

function MetricCard({
  label,
  value,
  helper,
  tone,
  icon,
  highlight = false,
  onClick,
}: MetricCardProps) {
  const borderClass =
    tone === 'error'
      ? 'border-red-900/30'
      : highlight
        ? 'border-accent/55'
        : 'border-border';

  const valueClass =
    tone === 'error'
      ? 'text-red-800'
      : tone === 'muted'
        ? 'text-ink-soft'
        : tone === 'accent'
          ? 'text-accent'
          : 'text-ink';

  const baseClass = `flex flex-col justify-between border bg-surface p-5 text-start transition-colors ${borderClass} ${
    onClick
      ? 'cursor-pointer hover:border-primary/45 hover:bg-canvas/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
      : ''
  }`;

  const content = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-ink-muted">{label}</span>
        {icon}
      </div>
      <p className={`mt-3 text-2xl font-bold tabular-nums ${valueClass}`}>
        {value}
      </p>
      <p
        className={`mt-2 text-[11px] leading-5 ${
          tone === 'error' ? 'text-red-800' : 'text-ink-soft'
        }`}
      >
        {helper}
      </p>
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={baseClass}>
        {content}
      </button>
    );
  }

  return <div className={baseClass}>{content}</div>;
}
