import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  FileEdit,
  FileText,
  FolderTree,
  Inbox,
  Loader2,
  Newspaper,
  PlusCircle,
  RefreshCw,
  Rocket,
  Scale,
  ShieldCheck,
  Users,
  Video,
} from 'lucide-react';
import { toPersianDigits } from '@/lib/formatters';
import type { TypedSupabaseClient } from '@/lib/supabase/client';
import { formatPersianDateTime } from '../authUtils';
import {
  canRoleAccessSection,
  getRoleDescriptionFa,
  getRoleLabelFa,
  getVisibleSectionsForRole,
} from '../config';
import { notifyAdminPublishTrigger } from '../publishClient';
import { AdminIcon } from './AdminIcon';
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
  readonly brandName?: string;
  readonly data?: DashboardOverviewData | null;
  readonly overview?: DashboardOverviewData | null;
  readonly loading: boolean;
  readonly error?: string | null;
  readonly onRetry?: () => void;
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

function formatFullPersianToday(): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date());
  } catch {
    return '';
  }
}

export function DashboardOverview({
  profile,
  client,
  brandName,
  data: dataProp,
  overview: overviewProp,
  loading,
  error = null,
  onRetry,
  onSelectSection,
  onToast,
}: DashboardOverviewProps) {
  const data = dataProp ?? overviewProp ?? null;
  const visibleSections = useMemo(
    () => getVisibleSectionsForRole(profile.role),
    [profile.role],
  );
  const quickActionSections = useMemo(
    () =>
      visibleSections
        .filter((s) =>
          ['articles', 'blog', 'videos', 'consultations', 'comments', 'settings'].includes(s.id),
        )
        .slice(0, 5),
    [visibleSections],
  );
  const fullTodayLabel = useMemo(() => formatFullPersianToday(), []);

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
      ? 'درخواست‌های مشاوره ارجاع‌شده به پرونده شما'
      : 'کل درخواست‌های مشاوره قابل دسترس برای نقش شما';
  })();

  const publishedArticlesDisplay = formatMetricDisplay(
    data?.publishedArticles,
    profile.role === 'lawyer'
      ? 'مقالات منتشرشده متعلق به شما در پایگاه داده'
      : 'مقالات دارای وضعیت منتشرشده عمومی',
  );
  const draftArticlesDisplay = formatMetricDisplay(
    data?.draftArticles,
    profile.role === 'lawyer'
      ? 'پیش‌نویس مقالات متعلق به شما پیش از ارسال'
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
  const practiceAreasDisplay = formatMetricDisplay(
    data?.practiceAreas,
    profile.role === 'reviewer'
      ? 'حوزه‌های تخصصی در انتظار بازبینی یا منتشرشده'
      : 'کل حوزه‌های تخصصی حقوقی ثبت‌شده در پایگاه داده',
  );
  const lawyersDisplay = formatMetricDisplay(
    data?.lawyers,
    profile.role === 'lawyer'
      ? 'پروفایل وکیل متصل به حساب کاربری شما'
      : 'کل پرونده‌های وکلا و همکاران حقوقی',
  );
  const taxonomyDisplay = (() => {
    const cats = data?.categories;
    const tags = data?.tags;
    if (!cats || !tags) {
      return formatMetricDisplay(undefined, 'ساختار دسته‌بندی و برچسب‌های موضوعی');
    }
    if (cats.status === 'ok' && tags.status === 'ok') {
      return {
        displayValue: `${toPersianDigits(cats.value)} / ${toPersianDigits(tags.value)}`,
        helperText: `${toPersianDigits(cats.value)} دسته‌بندی · ${toPersianDigits(tags.value)} برچسب موضوعی`,
        tone: 'default' as const,
        interactive: canRoleAccessSection(profile.role, 'categories'),
      };
    }
    if (cats.status === 'restricted') {
      return formatMetricDisplay(cats, cats.reason);
    }
    if (cats.status === 'error') {
      return formatMetricDisplay(cats, cats.message);
    }
    if (tags.status === 'error') {
      return formatMetricDisplay(tags, tags.message);
    }
    return formatMetricDisplay(
      cats.status !== 'ok' ? cats : tags,
      'وضعیت دریافت ساختار موضوعی',
    );
  })();

  const isEmptyDatabase = useMemo(() => {
    if (loading || error || !data || data.hasPartialErrors) {
      return false;
    }
    const coreMetrics: MetricState[] = [
      data.publishedArticles,
      data.draftArticles,
      data.blogPosts,
      data.publishedVideos,
      data.pendingReviews,
      data.practiceAreas,
      data.lawyers,
      data.consultationRequests,
    ];
    const verified = coreMetrics.filter(
      (m): m is { readonly status: 'ok'; readonly value: number } => m.status === 'ok',
    );
    return verified.length > 0 && verified.every((m) => m.value === 0);
  }, [data, error, loading]);

  // Real-data content distribution chart segments (ONLY strictly verified ok numbers)
  const distributionSegments = useMemo(() => {
    if (!data) return [];
    const candidates: ReadonlyArray<{
      readonly id: string;
      readonly label: string;
      readonly metric: MetricState;
      readonly barClass: string;
      readonly dotClass: string;
      readonly section: AdminSectionId;
    }> = [
      {
        id: 'publishedArticles',
        label: 'مقالات منتشرشده',
        metric: data.publishedArticles,
        barClass: 'bg-primary',
        dotClass: 'bg-primary',
        section: 'articles',
      },
      {
        id: 'draftArticles',
        label: 'پیش‌نویس مقالات',
        metric: data.draftArticles,
        barClass: 'bg-border-strong',
        dotClass: 'bg-border-strong',
        section: 'articles',
      },
      {
        id: 'blogPosts',
        label: 'مطالب وبلاگ',
        metric: data.blogPosts,
        barClass: 'bg-primary-hover',
        dotClass: 'bg-primary-hover',
        section: 'blog',
      },
      {
        id: 'publishedVideos',
        label: 'ویدئوهای منتشرشده',
        metric: data.publishedVideos,
        barClass: 'bg-accent',
        dotClass: 'bg-accent',
        section: 'videos',
      },
      {
        id: 'pendingReviews',
        label: 'در صف بازبینی',
        metric: data.pendingReviews,
        barClass: 'bg-accent-gold',
        dotClass: 'bg-accent-gold',
        section: 'articles',
      },
    ];

    return candidates
      .filter((item): item is typeof item & { readonly metric: { readonly status: 'ok'; readonly value: number } } => item.metric.status === 'ok')
      .map((item) => ({
        id: item.id,
        label: item.label,
        value: item.metric.value,
        barClass: item.barClass,
        dotClass: item.dotClass,
        section: item.section,
      }));
  }, [data]);

  const totalDistributionCount = useMemo(
    () => distributionSegments.reduce((sum, item) => sum + item.value, 0),
    [distributionSegments],
  );

  return (
    <div className="space-y-6">
      {/* Executive Welcome & Command Banner */}
      <section className="admin-card-surface overflow-hidden border border-border bg-surface">
        <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span className="font-semibold text-accent">
                خوش آمدید، {profile.fullName}
              </span>
              {fullTodayLabel && (
                <>
                  <span className="text-border-strong" aria-hidden="true">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-ink-muted">
                    <Calendar className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                    <span>{fullTodayLabel}</span>
                  </span>
                </>
              )}
            </div>

            <h2 className="font-display text-xl font-bold text-ink sm:text-2xl">
              {brandName
                ? `نمای کلی سامانه مدیریت ${brandName}`
                : 'نمای کلی سامانه مدیریت محتوا و خدمات حقوقی'}
            </h2>

            <p className="max-w-2xl text-xs leading-6 text-ink-muted sm:text-sm">
              نقش فعال:{' '}
              <span className="font-semibold text-ink">
                {getRoleLabelFa(profile.role)}
              </span>{' '}
              — {getRoleDescriptionFa(profile.role)}
            </p>
          </div>

          <div className="flex flex-col items-start gap-2.5 lg:items-end">
            {profile.role === 'admin' && client && (
              <button
                type="button"
                onClick={() => void handleManualSiteRebuild()}
                disabled={rebuilding}
                className="btn-luxe inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] bg-primary px-5 py-2.5 text-xs font-semibold text-ink-inverse shadow-subtle transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
              >
                {rebuilding ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Rocket className="h-4 w-4 text-accent-gold-bright" aria-hidden="true" />
                )}
                <span>
                  {rebuilding ? 'در حال ارسال دستور بازسازی...' : 'انتشار و بازسازی وب‌سایت'}
                </span>
              </button>
            )}

            {data?.fetchedAt && (
              <p className="tabular-nums text-[11px] text-ink-soft">
                آخرین همگام‌سازی زنده: {formatPersianDateTime(data.fetchedAt)}
              </p>
            )}
          </div>
        </div>

        {/* Role-Scoped Quick Action Strip */}
        {quickActionSections.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-border bg-canvas/50 px-5 py-3 sm:px-6">
            <span className="text-[11px] font-semibold text-ink-soft">دسترسی سریع:</span>
            {quickActionSections.map((section) => (
              <button
                key={section.id}
                type="button"
                onClick={() => onSelectSection(section.id)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-primary/40 hover:bg-surface-subtle hover:text-primary"
              >
                <AdminIcon name={section.icon} className="h-3.5 w-3.5 text-accent" />
                <span>{section.labelFa}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      {rebuildFeedback && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2.5 rounded-[var(--radius-md)] border border-primary/25 bg-surface px-5 py-3.5 text-xs leading-6 text-ink-secondary shadow-subtle"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span>{rebuildFeedback}</span>
        </div>
      )}

      {/* Global or Partial Error Banner */}
      {(error || data?.hasPartialErrors) && (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-4 rounded-[var(--radius-md)] border border-red-200 bg-red-50 px-5 py-4 sm:flex-row sm:items-center"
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
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] border border-red-300 bg-surface px-3.5 py-1.5 text-xs font-medium text-red-900 transition-colors hover:bg-red-100"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>تلاش مجدد</span>
            </button>
          )}
        </div>
      )}

      {/* Empty Database Onboarding CTA */}
      {isEmptyDatabase && (
        <section
          aria-label="راهنمای ایجاد اولین رکورد"
          className="admin-card-surface border border-accent/40 bg-surface p-5 sm:p-6"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-accent">
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                <span>پایگاه داده آماده راه‌اندازی است</span>
              </div>
              <h3 className="font-display text-base font-bold text-ink">
                هنوز رکورد محتوایی در پایگاه داده ثبت نشده است
              </h3>
              <p className="max-w-2xl text-xs leading-6 text-ink-muted">
                وب‌سایت عمومی مستقیماً از داده‌های ذخیره‌شده در این پنل تغذیه می‌شود. برای نمایش
                محتوا در صفحات عمومی، اولین رکوردها را ایجاد و پس از بررسی با وضعیت «منتشرشده» ثبت کنید.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canRoleAccessSection(profile.role, 'settings') && (
                <button
                  type="button"
                  onClick={() => onSelectSection('settings')}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-border-strong bg-surface px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle"
                >
                  <span>تکمیل تنظیمات برند</span>
                </button>
              )}
              {canRoleAccessSection(profile.role, 'practice-areas') && (
                <button
                  type="button"
                  onClick={() => onSelectSection('practice-areas')}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-border-strong bg-surface px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle"
                >
                  <span>ایجاد حوزه تخصصی</span>
                </button>
              )}
              {canRoleAccessSection(profile.role, 'lawyers') && (
                <button
                  type="button"
                  onClick={() => onSelectSection('lawyers')}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-border-strong bg-surface px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle"
                >
                  <span>ثبت پروفایل وکیل</span>
                </button>
              )}
              {canRoleAccessSection(profile.role, 'articles') && (
                <button
                  type="button"
                  onClick={() => onSelectSection('articles')}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--radius-sm)] bg-primary px-4 py-2 text-xs font-semibold text-ink-inverse transition-colors hover:bg-primary-hover"
                >
                  <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>ایجاد اولین مقاله</span>
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Real-Data KPI Metric Grid (9 Live Metrics) */}
      <section aria-label="شاخص‌های زنده سامانه">
        {loading && !data ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 9 }).map((_, index) => (
              <div
                key={index}
                className="admin-card-surface border border-border bg-surface p-5"
                aria-hidden="true"
              >
                <div className="flex items-center justify-between">
                  <div className="admin-skeleton h-3.5 w-28 rounded-[4px]" />
                  <div className="admin-skeleton h-8 w-8 rounded-[var(--radius-sm)]" />
                </div>
                <div className="admin-skeleton mt-4 h-8 w-16 rounded-[4px]" />
                <div className="admin-skeleton mt-3 h-3 w-44 rounded-[4px]" />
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
              tone={
                data?.newConsultationRequests.status === 'ok' &&
                data.newConsultationRequests.value > 0
                  ? 'accent'
                  : consultationsDisplay.tone
              }
              highlight={
                data?.newConsultationRequests.status === 'ok' &&
                data.newConsultationRequests.value > 0
              }
              icon={<Inbox className="h-4 w-4 text-accent" aria-hidden="true" />}
              onClick={
                consultationsDisplay.interactive
                  ? () => onSelectSection('consultations')
                  : undefined
              }
            />
            <MetricCard
              label="حوزه‌های تخصصی"
              value={practiceAreasDisplay.displayValue}
              helper={practiceAreasDisplay.helperText}
              tone={practiceAreasDisplay.tone}
              icon={<Scale className="h-4 w-4 text-primary" aria-hidden="true" />}
              onClick={
                practiceAreasDisplay.interactive &&
                canRoleAccessSection(profile.role, 'practice-areas')
                  ? () => onSelectSection('practice-areas')
                  : undefined
              }
            />
            <MetricCard
              label={profile.role === 'lawyer' ? 'پرونده وکیل شما' : 'وکلا و همکاران'}
              value={lawyersDisplay.displayValue}
              helper={lawyersDisplay.helperText}
              tone={lawyersDisplay.tone}
              icon={<Users className="h-4 w-4 text-primary" aria-hidden="true" />}
              onClick={
                lawyersDisplay.interactive && canRoleAccessSection(profile.role, 'lawyers')
                  ? () => onSelectSection('lawyers')
                  : undefined
              }
            />
            <MetricCard
              label="دسته‌بندی‌ها / برچسب‌ها"
              value={taxonomyDisplay.displayValue}
              helper={taxonomyDisplay.helperText}
              tone={taxonomyDisplay.tone}
              icon={<FolderTree className="h-4 w-4 text-accent" aria-hidden="true" />}
              onClick={
                taxonomyDisplay.interactive
                  ? () => onSelectSection('categories')
                  : undefined
              }
            />
          </div>
        )}
      </section>

      {/* Real-Data Content Portfolio Visualization Panel */}
      {distributionSegments.length > 0 && (
        <section
          aria-label="توزیع کمی محتوای قابل دسترس"
          className="admin-card-surface border border-border bg-surface p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-ink">
                ترکیب محتوای زنده سامانه
              </h3>
              <p className="mt-0.5 text-xs text-ink-muted">
                مقایسه نسبت شاخص‌های عددی معتبر در پایگاه داده برای نقش{' '}
                {getRoleLabelFa(profile.role)}
              </p>
            </div>
            <span className="tabular-nums text-xs font-semibold text-ink-secondary">
              مجموع شاخص‌های عددی: {toPersianDigits(totalDistributionCount)}
            </span>
          </div>

          {totalDistributionCount === 0 ? (
            <div className="mt-4 rounded-[var(--radius-sm)] border border-dashed border-border bg-canvas/50 px-4 py-5 text-center text-xs text-ink-muted">
              هنوز رکوردی در بخش‌های شمارش‌شده ثبت نشده است. با ثبت اولین مقاله یا مطلب وبلاگ، نمودار توزیع به‌صورت خودکار ترسیم می‌شود.
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <div
                className="flex h-3 w-full overflow-hidden rounded-[var(--radius-sm)] bg-surface-subtle"
                role="img"
                aria-label="نمودار توزیع نسبی محتوا"
              >
                {distributionSegments.map((seg) => {
                  if (seg.value <= 0) return null;
                  const pct = (seg.value / totalDistributionCount) * 100;
                  return (
                    <div
                      key={seg.id}
                      style={{ width: `${pct}%` }}
                      title={`${seg.label}: ${toPersianDigits(seg.value)}`}
                      className={`${seg.barClass} h-full border-e border-surface last:border-e-0 transition-all duration-500`}
                    />
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
                {distributionSegments.map((seg) => {
                  const sharePct =
                    totalDistributionCount > 0
                      ? Math.round((seg.value / totalDistributionCount) * 100)
                      : 0;

                  return (
                    <button
                      key={seg.id}
                      type="button"
                      onClick={() => onSelectSection(seg.section)}
                      className="flex flex-col rounded-[var(--radius-sm)] border border-border bg-canvas/40 px-3 py-2.5 text-start transition-colors hover:border-primary/35 hover:bg-surface-subtle"
                    >
                      <span className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                        <span className={`h-2 w-2 rounded-full ${seg.dotClass}`} aria-hidden="true" />
                        <span className="truncate">{seg.label}</span>
                      </span>
                      <span className="mt-1.5 flex items-baseline justify-between gap-2 tabular-nums">
                        <span className="text-sm font-bold text-ink">
                          {toPersianDigits(seg.value)}
                        </span>
                        <span className="text-[11px] text-ink-soft">
                          {toPersianDigits(sharePct)}٪
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Lower Two-Column Layout: Clickable Latest Activities + Authorized Workspace Rail */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Latest Activities */}
        <section
          aria-label="آخرین فعالیت‌ها"
          className="admin-card-surface overflow-hidden border border-border bg-surface xl:col-span-8"
        >
          <div className="flex items-center justify-between border-b border-border bg-canvas/45 px-5 py-4">
            <div>
              <h3 className="font-display text-base font-bold text-ink">آخرین فعالیت‌ها</h3>
              <p className="mt-0.5 text-xs text-ink-muted">
                {data?.activitySource === 'audit_log'
                  ? 'رویدادهای ممیزی ثبت‌شده در سامانه — برای رفتن به بخش مرتبط کلیک کنید'
                  : 'تازه‌ترین به‌روزرسانی‌های محتوای قابل مشاهده برای نقش شما'}
              </p>
            </div>
          </div>

          {loading && !data ? (
            <div className="divide-y divide-border px-5" aria-hidden="true">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="flex items-center justify-between py-4">
                  <div className="space-y-2">
                    <div className="admin-skeleton h-3.5 w-48 rounded-[4px]" />
                    <div className="admin-skeleton h-3 w-32 rounded-[4px]" />
                  </div>
                  <div className="admin-skeleton h-3 w-24 rounded-[4px]" />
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
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="mt-4 inline-flex min-h-[36px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-border-strong px-4 py-1.5 text-xs font-medium text-ink hover:bg-surface-subtle"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>تلاش مجدد</span>
                </button>
              )}
            </div>
          ) : !data || data.activities.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-semibold text-ink">هنوز فعالیتی ثبت نشده است</p>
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
                  className="border-b border-red-200 bg-red-50 px-5 py-2.5 text-xs text-red-900"
                >
                  بخشی از داده‌های فعالیت بارگذاری نشد: {data.activitiesError}
                </div>
              )}
              <ul className="divide-y divide-border">
                {data.activities.map((activity) => (
                  <li key={activity.id}>
                    <button
                      type="button"
                      onClick={() => onSelectSection(activity.sectionTarget)}
                      className="group flex w-full flex-col gap-2 px-5 py-3.5 text-start transition-colors hover:bg-canvas/65 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink transition-colors group-hover:text-primary">
                          {activity.title}
                        </p>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          <span className="font-medium text-accent">{activity.entityLabel}</span>
                          <span className="mx-1.5 text-border-strong">·</span>
                          <span>{activity.subtitle}</span>
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2 text-xs text-ink-soft">
                        <span className="tabular-nums">
                          {formatPersianDateTime(activity.timestamp)}
                        </span>
                        <ArrowLeft
                          className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100 text-primary"
                          aria-hidden="true"
                        />
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        {/* Authorized Workspace Navigation & Policy Rail */}
        <aside
          aria-label="بخش‌های مجاز میز کار"
          className="admin-card-surface flex flex-col overflow-hidden border border-border bg-surface xl:col-span-4"
        >
          <div className="border-b border-border bg-canvas/45 px-5 py-4">
            <h3 className="font-display text-base font-bold text-ink">
              بخش‌های در دسترس شما
            </h3>
            <p className="mt-0.5 text-xs text-ink-muted">
              {toPersianDigits(visibleSections.length)} بخش فعال برای نقش{' '}
              {getRoleLabelFa(profile.role)}
            </p>
          </div>

          <ul className="flex-1 divide-y divide-border">
            {visibleSections
              .filter((section) => section.id !== 'dashboard')
              .slice(0, 7)
              .map((section) => (
                <li key={section.id}>
                  <button
                    type="button"
                    onClick={() => onSelectSection(section.id)}
                    className="group flex w-full items-center justify-between gap-3 px-5 py-3 text-start text-sm text-ink transition-colors hover:bg-canvas/65 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-accent"
                  >
                    <span className="flex items-center gap-2.5 font-medium">
                      <AdminIcon
                        name={section.icon}
                        className="h-4 w-4 text-ink-soft transition-colors group-hover:text-primary"
                      />
                      <span>{section.labelFa}</span>
                    </span>
                    <ArrowLeft
                      className="h-3.5 w-3.5 text-ink-soft transition-transform group-hover:-translate-x-0.5 group-hover:text-primary"
                      aria-hidden="true"
                    />
                  </button>
                </li>
              ))}
          </ul>

          <div className="flex items-start gap-2.5 border-t border-border bg-canvas/55 px-5 py-4 text-xs leading-6 text-ink-muted">
            <ShieldCheck className="mt-1 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            <span>
              انتشار نهایی و بایگانی محتوا در پایگاه داده منحصراً در اختیار مدیر سامانه است.
            </span>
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
      ? 'border-red-300'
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

  const baseClass = `admin-card-surface flex flex-col justify-between border bg-surface p-5 text-start ${borderClass} ${
    onClick
      ? 'admin-card-interactive cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
      : ''
  }`;

  const content = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-ink-muted">{label}</span>
        <span className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-border bg-canvas/70">
          {icon}
        </span>
      </div>
      <p className={`mt-3 text-2xl font-bold tabular-nums sm:text-3xl ${valueClass}`}>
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
