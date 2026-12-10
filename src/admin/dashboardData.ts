import type { TypedSupabaseClient } from '@/lib/supabase/client';
import { canRoleAccessSection, getPublicationStatusLabelFa } from './config';
import { isSessionExpiredError, mapAuthErrorToPersian } from './authUtils';
import type {
  ActivityFeedItem,
  AdminNotificationItem,
  AdminSectionId,
  AdminUserProfile,
  DashboardOverviewData,
  MetricState,
  SectionPreviewData,
  SectionPreviewRecord,
} from './types';

export class AdminSessionExpiredError extends Error {
  constructor() {
    super('ADMIN_SESSION_EXPIRED');
    this.name = 'AdminSessionExpiredError';
  }
}

function assertNotExpired(error: unknown): void {
  if (error && isSessionExpiredError(error)) {
    throw new AdminSessionExpiredError();
  }
}

function isPermissionDeniedError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const record = error as Record<string, unknown>;
  const code = typeof record.code === 'string' ? record.code : '';
  const status = typeof record.status === 'number' ? record.status : 0;
  const message = typeof record.message === 'string' ? record.message.toLowerCase() : '';
  return (
    code === '42501' ||
    status === 403 ||
    message.includes('permission denied') ||
    message.includes('row-level security')
  );
}

function mapDataErrorToPersian(error: unknown): string {
  if (isPermissionDeniedError(error)) {
    return 'دسترسی به این بخش توسط سیاست‌های امنیتی پایگاه داده محدود شده است.';
  }
  return mapAuthErrorToPersian(error);
}

export interface CountResponseLike {
  readonly count: number | null;
  readonly error: unknown;
}

/**
 * Converts a Supabase count query response into a strict `MetricState`.
 * Guarantees that errors, permission denials, or missing counts NEVER silently
 * become `0`. Only a successful response with a finite numeric count yields `ok`.
 */
export function resolveCountMetric(response: CountResponseLike): MetricState {
  if (response.error) {
    assertNotExpired(response.error);
    if (isPermissionDeniedError(response.error)) {
      return {
        status: 'restricted',
        reason: 'دسترسی به این شاخص برای نقش شما محدود شده است.',
      };
    }
    return {
      status: 'error',
      message: mapDataErrorToPersian(response.error),
    };
  }

  if (typeof response.count !== 'number' || !Number.isFinite(response.count)) {
    return {
      status: 'unknown',
      reason: 'تعداد دقیق رکوردها از سرور دریافت نشد.',
    };
  }

  return {
    status: 'ok',
    value: response.count,
  };
}

/**
 * Aggregates multiple `MetricState` components without masking errors or
 * unknown counts behind a fake `0` sum.
 */
export function combineCountMetrics(metrics: readonly MetricState[]): MetricState {
  let sum = 0;
  for (const metric of metrics) {
    if (metric.status === 'error') {
      return metric;
    }
    if (metric.status === 'unknown') {
      return metric;
    }
    if (metric.status === 'restricted') {
      return metric;
    }
    sum += metric.value;
  }
  return { status: 'ok', value: sum };
}

/**
 * Builds the exact PostgREST `or(...)` ownership filter for a lawyer's content
 * strictly using real schema columns:
 * - `legal_articles`: `created_by` (profiles.id) OR `author_lawyer_id` (lawyers.id)
 * - `blog_posts`: `created_by` (profiles.id) OR `author_lawyer_id` (lawyers.id)
 * - `educational_videos`: `created_by` (profiles.id) OR `presenter_lawyer_id` (lawyers.id)
 */
export function buildLawyerOwnershipFilter(
  profileId: string,
  lawyerId: string | null,
  lawyerColumn: 'author_lawyer_id' | 'presenter_lawyer_id',
): string {
  if (lawyerId) {
    return `created_by.eq.${profileId},${lawyerColumn}.eq.${lawyerId}`;
  }
  return `created_by.eq.${profileId}`;
}

export function buildLawyerMediaScopeFilter(profileId: string): string {
  return `and(bucket_id.eq.public-media,visibility.eq.public),and(bucket_id.eq.private-documents,uploaded_by.eq.${profileId})`;
}

const ENTITY_LABELS_FA: Readonly<
  Record<string, { readonly label: string; readonly section: AdminSectionId }>
> = {
  legal_articles: { label: 'مقالات حقوقی', section: 'articles' },
  blog_posts: { label: 'وبلاگ', section: 'blog' },
  educational_videos: { label: 'ویدئوهای آموزشی', section: 'videos' },
  practice_areas: { label: 'حوزه‌های تخصصی', section: 'practice-areas' },
  lawyers: { label: 'وکلا', section: 'lawyers' },
  pages: { label: 'صفحات سایت', section: 'pages' },
  consultation_requests: { label: 'درخواست‌های مشاوره', section: 'consultations' },
  comments: { label: 'نظرات', section: 'comments' },
  site_settings: { label: 'تنظیمات', section: 'settings' },
  profiles: { label: 'کاربران', section: 'users' },
  media_metadata: { label: 'رسانه‌ها', section: 'media' },
};

const ACTION_LABELS_FA: Readonly<Record<string, string>> = {
  create: 'ایجاد رکورد جدید',
  update: 'به‌روزرسانی محتوا',
  publish: 'انتشار محتوا',
  archive: 'بایگانی محتوا',
  delete: 'حذف رکورد',
  submit_review: 'ارسال برای بازبینی',
  approve_comment: 'تأیید دیدگاه',
  assign_consultation: 'ارجاع درخواست مشاوره',
  update_settings: 'تغییر تنظیمات سایت',
};

export function mapActivityActionFa(action: string): string {
  return ACTION_LABELS_FA[action] ?? action;
}

export function mapEntityMetaFa(entityType: string): {
  readonly label: string;
  readonly section: AdminSectionId;
} {
  return ENTITY_LABELS_FA[entityType] ?? { label: entityType, section: 'dashboard' };
}

/**
 * Loads the authenticated staff user's authoritative profile & role from `public.profiles`.
 * For users with role `lawyer`, also resolves their linked `public.lawyers.id`
 * via the schema foreign key `lawyers.profile_id = profiles.id`.
 */
export async function fetchAdminProfile(
  client: TypedSupabaseClient,
  userId: string,
): Promise<AdminUserProfile | null> {
  const { data, error } = await client
    .from('profiles')
    .select('id, full_name, email, role, is_active, avatar_url')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    assertNotExpired(error);
    throw error;
  }

  if (!data) {
    return null;
  }

  let lawyerId: string | null = null;
  if (data.role === 'lawyer' && data.is_active) {
    const lawyerRes = await client
      .from('lawyers')
      .select('id')
      .eq('profile_id', data.id)
      .maybeSingle();

    if (lawyerRes.error) {
      assertNotExpired(lawyerRes.error);
      throw lawyerRes.error;
    }
    lawyerId = lawyerRes.data?.id ?? null;
  }

  return {
    id: data.id,
    fullName: data.full_name || data.email,
    email: data.email,
    role: data.role,
    isActive: data.is_active,
    avatarUrl: data.avatar_url,
    lawyerId,
  };
}

/**
 * Fetches live, role- and ownership-scoped overview metrics and recent activity
 * from Supabase. Every query reinforces the exact schema & RLS policies, and
 * query errors or access restrictions NEVER silently turn into `0`.
 */
export async function fetchDashboardOverview(
  client: TypedSupabaseClient,
  profile: AdminUserProfile,
): Promise<DashboardOverviewData> {
  const { role } = profile;
  const isAdmin = role === 'admin';
  const isLawyer = role === 'lawyer';
  const isReviewer = role === 'reviewer';

  const articleOwnerFilter = isLawyer
    ? buildLawyerOwnershipFilter(profile.id, profile.lawyerId, 'author_lawyer_id')
    : null;
  const blogOwnerFilter = isLawyer
    ? buildLawyerOwnershipFilter(profile.id, profile.lawyerId, 'author_lawyer_id')
    : null;
  const videoOwnerFilter = isLawyer
    ? buildLawyerOwnershipFilter(profile.id, profile.lawyerId, 'presenter_lawyer_id')
    : null;

  // 1. Published Articles
  let publishedArticlesQuery = client
    .from('legal_articles')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'published');
  if (articleOwnerFilter) {
    publishedArticlesQuery = publishedArticlesQuery.or(articleOwnerFilter);
  }

  // 2. Draft Articles (reviewers cannot read draft rows under Migration 005 RLS)
  let draftArticlesPromise: Promise<MetricState>;
  if (isReviewer) {
    draftArticlesPromise = Promise.resolve({
      status: 'restricted',
      reason: 'نقش بازبین فقط به محتوای در انتظار بازبینی و منتشرشده دسترسی دارد.',
    });
  } else {
    let draftQuery = client
      .from('legal_articles')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'draft');
    if (articleOwnerFilter) {
      draftQuery = draftQuery.or(articleOwnerFilter);
    }
    draftArticlesPromise = Promise.resolve(draftQuery).then(resolveCountMetric);
  }

  // 3. Blog Posts
  let blogPostsQuery = client
    .from('blog_posts')
    .select('id', { count: 'exact', head: true });
  if (blogOwnerFilter) {
    blogPostsQuery = blogPostsQuery.or(blogOwnerFilter);
  } else if (isReviewer) {
    blogPostsQuery = blogPostsQuery.in('status', ['in_review', 'published']);
  }

  // 4. Published Videos
  let publishedVideosQuery = client
    .from('educational_videos')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'published');
  if (videoOwnerFilter) {
    publishedVideosQuery = publishedVideosQuery.or(videoOwnerFilter);
  }

  // 5. Pending Reviews (strictly scoped per role)
  let reviewArticlesQuery = client
    .from('legal_articles')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'in_review');
  if (articleOwnerFilter) {
    reviewArticlesQuery = reviewArticlesQuery.or(articleOwnerFilter);
  }

  let reviewBlogQuery = client
    .from('blog_posts')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'in_review');
  if (blogOwnerFilter) {
    reviewBlogQuery = reviewBlogQuery.or(blogOwnerFilter);
  }

  let reviewVideosQuery = client
    .from('educational_videos')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'in_review');
  if (videoOwnerFilter) {
    reviewVideosQuery = reviewVideosQuery.or(videoOwnerFilter);
  }

  // Lawyers do not have `pages` access in the admin workspace.
  const reviewPagesPromise: Promise<MetricState | null> = isLawyer
    ? Promise.resolve(null)
    : Promise.resolve(
        client
          .from('pages')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'in_review'),
      ).then(resolveCountMetric);

  // 5b. Practice Areas (reviewer restricted to in_review/published)
  let practiceAreasQuery = client
    .from('practice_areas')
    .select('id', { count: 'exact', head: true });
  if (isReviewer) {
    practiceAreasQuery = practiceAreasQuery.in('status', ['in_review', 'published']);
  }

  // 5c. Lawyers (lawyer sees only linked profile_id row; reviewer sees in_review/published)
  let lawyersQuery = client
    .from('lawyers')
    .select('id', { count: 'exact', head: true });
  if (isLawyer) {
    lawyersQuery = lawyersQuery.eq('profile_id', profile.id);
  } else if (isReviewer) {
    lawyersQuery = lawyersQuery.in('status', ['in_review', 'published']);
  }

  // 5d. Taxonomies (admin & editor only in workspace UI)
  const canManageTaxonomy = canRoleAccessSection(role, 'categories');
  const categoriesPromise: Promise<MetricState> = canManageTaxonomy
    ? Promise.resolve(
        client.from('categories').select('id', { count: 'exact', head: true }),
      ).then(resolveCountMetric)
    : Promise.resolve({
        status: 'restricted',
        reason: 'مدیریت دسته‌بندی‌ها فقط در اختیار مدیر و دبیر تحریریه است.',
      });
  const tagsPromise: Promise<MetricState> = canManageTaxonomy
    ? Promise.resolve(
        client.from('tags').select('id', { count: 'exact', head: true }),
      ).then(resolveCountMetric)
    : Promise.resolve({
        status: 'restricted',
        reason: 'مدیریت برچسب‌ها فقط در اختیار مدیر و دبیر تحریریه است.',
      });

  // 6. Consultation Requests (admin sees all; lawyer sees ONLY assigned_lawyer_id = profile.lawyerId)
  let consultationsTotalPromise: Promise<MetricState>;
  let consultationsNewPromise: Promise<MetricState>;

  if (isAdmin) {
    consultationsTotalPromise = Promise.resolve(
      client
        .from('consultation_requests')
        .select('id', { count: 'exact', head: true }),
    ).then(resolveCountMetric);
    consultationsNewPromise = Promise.resolve(
      client
        .from('consultation_requests')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'new'),
    ).then(resolveCountMetric);
  } else if (isLawyer) {
    if (!profile.lawyerId) {
      const unlinkedState: MetricState = {
        status: 'restricted',
        reason: 'پرونده وکیل شما هنوز به این حساب کاربری متصل نشده است.',
      };
      consultationsTotalPromise = Promise.resolve(unlinkedState);
      consultationsNewPromise = Promise.resolve(unlinkedState);
    } else {
      consultationsTotalPromise = Promise.resolve(
        client
          .from('consultation_requests')
          .select('id', { count: 'exact', head: true })
          .eq('assigned_lawyer_id', profile.lawyerId),
      ).then(resolveCountMetric);
      consultationsNewPromise = Promise.resolve(
        client
          .from('consultation_requests')
          .select('id', { count: 'exact', head: true })
          .eq('assigned_lawyer_id', profile.lawyerId)
          .eq('status', 'new'),
      ).then(resolveCountMetric);
    }
  } else {
    const restrictedConsultations: MetricState = {
      status: 'restricted',
      reason: 'مشاهده پرونده‌های مشاوره فقط برای مدیر و وکیل ارجاع‌شده مجاز است.',
    };
    consultationsTotalPromise = Promise.resolve(restrictedConsultations);
    consultationsNewPromise = Promise.resolve(restrictedConsultations);
  }

  const [
    publishedArticles,
    draftArticles,
    blogPosts,
    publishedVideos,
    reviewArticles,
    reviewBlog,
    reviewVideos,
    reviewPages,
    practiceAreas,
    lawyers,
    categories,
    tags,
    consultationRequests,
    newConsultationRequests,
  ] = await Promise.all([
    Promise.resolve(publishedArticlesQuery).then(resolveCountMetric),
    draftArticlesPromise,
    Promise.resolve(blogPostsQuery).then(resolveCountMetric),
    Promise.resolve(publishedVideosQuery).then(resolveCountMetric),
    Promise.resolve(reviewArticlesQuery).then(resolveCountMetric),
    Promise.resolve(reviewBlogQuery).then(resolveCountMetric),
    Promise.resolve(reviewVideosQuery).then(resolveCountMetric),
    reviewPagesPromise,
    Promise.resolve(practiceAreasQuery).then(resolveCountMetric),
    Promise.resolve(lawyersQuery).then(resolveCountMetric),
    categoriesPromise,
    tagsPromise,
    consultationsTotalPromise,
    consultationsNewPromise,
  ]);

  const reviewParts: MetricState[] = [reviewArticles, reviewBlog, reviewVideos];
  if (reviewPages !== null) {
    reviewParts.push(reviewPages);
  }
  const pendingReviews = combineCountMetrics(reviewParts);

  // 7. Recent Activities (strictly scoped, never swallowing errors into an empty state)
  let activities: ActivityFeedItem[] = [];
  let activitiesError: string | null = null;
  const activitySource: 'audit_log' | 'content_updates' = isAdmin
    ? 'audit_log'
    : 'content_updates';

  if (isAdmin) {
    const logsRes = await client
      .from('activity_logs')
      .select('id, action, entity_type, entity_id, created_at')
      .order('created_at', { ascending: false })
      .limit(8);

    if (logsRes.error) {
      assertNotExpired(logsRes.error);
      activitiesError = mapDataErrorToPersian(logsRes.error);
    } else {
      activities = (logsRes.data ?? []).map((row) => {
        const entity = mapEntityMetaFa(row.entity_type);
        return {
          id: row.id,
          title: mapActivityActionFa(row.action),
          subtitle: row.entity_id
            ? `شناسه رکورد: ${row.entity_id.slice(0, 8)}`
            : 'عملیات سیستمی',
          entityLabel: entity.label,
          timestamp: row.created_at,
          sectionTarget: entity.section,
        };
      });
    }
  } else {
    let recentArticlesQuery = client
      .from('legal_articles')
      .select('id, title, status, updated_at')
      .order('updated_at', { ascending: false })
      .limit(4);
    let recentBlogQuery = client
      .from('blog_posts')
      .select('id, title, status, updated_at')
      .order('updated_at', { ascending: false })
      .limit(4);

    if (articleOwnerFilter && blogOwnerFilter) {
      recentArticlesQuery = recentArticlesQuery.or(articleOwnerFilter);
      recentBlogQuery = recentBlogQuery.or(blogOwnerFilter);
    } else if (isReviewer) {
      recentArticlesQuery = recentArticlesQuery.in('status', ['in_review', 'published']);
      recentBlogQuery = recentBlogQuery.in('status', ['in_review', 'published']);
    }

    const [recentArticlesRes, recentBlogRes] = await Promise.all([
      recentArticlesQuery,
      recentBlogQuery,
    ]);

    if (recentArticlesRes.error) {
      assertNotExpired(recentArticlesRes.error);
    }
    if (recentBlogRes.error) {
      assertNotExpired(recentBlogRes.error);
    }

    if (recentArticlesRes.error && recentBlogRes.error) {
      activitiesError = mapDataErrorToPersian(recentArticlesRes.error);
    } else {
      if (recentArticlesRes.error || recentBlogRes.error) {
        activitiesError = mapDataErrorToPersian(
          recentArticlesRes.error ?? recentBlogRes.error,
        );
      }

      const merged: ActivityFeedItem[] = [
        ...(recentArticlesRes.data ?? []).map((item) => ({
          id: `article-${item.id}`,
          title: item.title,
          subtitle: `وضعیت: ${getPublicationStatusLabelFa(item.status).label}`,
          entityLabel: 'مقالات حقوقی',
          timestamp: item.updated_at,
          sectionTarget: 'articles' as const,
        })),
        ...(recentBlogRes.data ?? []).map((item) => ({
          id: `blog-${item.id}`,
          title: item.title,
          subtitle: `وضعیت: ${getPublicationStatusLabelFa(item.status).label}`,
          entityLabel: 'وبلاگ',
          timestamp: item.updated_at,
          sectionTarget: 'blog' as const,
        })),
      ];

      merged.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
      activities = merged.slice(0, 6);
    }
  }

  const notifications: AdminNotificationItem[] = [];
  if (pendingReviews.status === 'ok' && pendingReviews.value > 0) {
    notifications.push({
      id: 'pending-reviews',
      title: 'محتوای در انتظار بازبینی',
      description:
        'موارد ارسال‌شده به صف بازبینی نیازمند بررسی تحریریه یا تأیید مدیر هستند.',
      count: pendingReviews.value,
      sectionTarget: 'articles',
      tone: 'accent',
    });
  }

  if (newConsultationRequests.status === 'ok' && newConsultationRequests.value > 0) {
    notifications.push({
      id: 'new-consultations',
      title: 'درخواست‌های مشاوره جدید',
      description: 'درخواست‌های جدید در صف بررسی و پاسخ‌گویی حقوقی ثبت شده‌اند.',
      count: newConsultationRequests.value,
      sectionTarget: 'consultations',
      tone: 'primary',
    });
  }

  const allMetrics: readonly MetricState[] = [
    publishedArticles,
    draftArticles,
    blogPosts,
    publishedVideos,
    pendingReviews,
    practiceAreas,
    lawyers,
    categories,
    tags,
    consultationRequests,
    newConsultationRequests,
  ];
  const hasPartialErrors =
    activitiesError !== null ||
    allMetrics.some((metric) => metric.status === 'error' || metric.status === 'unknown');

  return {
    publishedArticles,
    draftArticles,
    blogPosts,
    publishedVideos,
    pendingReviews,
    practiceAreas,
    lawyers,
    categories,
    tags,
    consultationRequests,
    newConsultationRequests,
    activities,
    activitiesError,
    activitySource,
    notifications,
    hasPartialErrors,
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Fetches live role- and ownership-scoped count + latest 5 records for a section
 * shell view. Verifies section authorization before querying, applies exact
 * schema filters for `lawyer`, `reviewer`, and `editor`, and preserves exact
 * `MetricState` without converting errors or null counts into `0`.
 */
export async function fetchSectionPreview(
  client: TypedSupabaseClient,
  sectionId: Exclude<AdminSectionId, 'dashboard'>,
  profile: AdminUserProfile,
): Promise<SectionPreviewData> {
  if (!canRoleAccessSection(profile.role, sectionId)) {
    throw new Error('FORBIDDEN_SECTION_ACCESS');
  }

  const fetchedAt = new Date().toISOString();
  const isLawyer = profile.role === 'lawyer';
  const isReviewer = profile.role === 'reviewer';
  const isEditor = profile.role === 'editor';

  switch (sectionId) {
    case 'articles': {
      let query = client
        .from('legal_articles')
        .select('id, title, slug, status, updated_at', { count: 'exact' })
        .order('updated_at', { ascending: false })
        .limit(5);

      if (isLawyer) {
        query = query.or(
          buildLawyerOwnershipFilter(profile.id, profile.lawyerId, 'author_lawyer_id'),
        );
      } else if (isReviewer) {
        query = query.in('status', ['in_review', 'published']);
      }

      const { data, count, error } = await query;
      if (error) {
        assertNotExpired(error);
        throw error;
      }
      return {
        totalCount: resolveCountMetric({ count, error: null }),
        records: (data ?? []).map((row) => {
          const st = getPublicationStatusLabelFa(row.status);
          return {
            id: row.id,
            title: row.title,
            meta: row.slug,
            statusLabel: st.label,
            statusTone: st.tone,
            timestamp: row.updated_at,
          };
        }),
        fetchedAt,
      };
    }

    case 'blog': {
      let query = client
        .from('blog_posts')
        .select('id, title, slug, status, updated_at', { count: 'exact' })
        .order('updated_at', { ascending: false })
        .limit(5);

      if (isLawyer) {
        query = query.or(
          buildLawyerOwnershipFilter(profile.id, profile.lawyerId, 'author_lawyer_id'),
        );
      } else if (isReviewer) {
        query = query.in('status', ['in_review', 'published']);
      }

      const { data, count, error } = await query;
      if (error) {
        assertNotExpired(error);
        throw error;
      }
      return {
        totalCount: resolveCountMetric({ count, error: null }),
        records: (data ?? []).map((row) => {
          const st = getPublicationStatusLabelFa(row.status);
          return {
            id: row.id,
            title: row.title,
            meta: row.slug,
            statusLabel: st.label,
            statusTone: st.tone,
            timestamp: row.updated_at,
          };
        }),
        fetchedAt,
      };
    }

    case 'videos': {
      let query = client
        .from('educational_videos')
        .select('id, title, duration_display, status, updated_at', { count: 'exact' })
        .order('updated_at', { ascending: false })
        .limit(5);

      if (isLawyer) {
        query = query.or(
          buildLawyerOwnershipFilter(profile.id, profile.lawyerId, 'presenter_lawyer_id'),
        );
      } else if (isReviewer) {
        query = query.in('status', ['in_review', 'published']);
      }

      const { data, count, error } = await query;
      if (error) {
        assertNotExpired(error);
        throw error;
      }
      return {
        totalCount: resolveCountMetric({ count, error: null }),
        records: (data ?? []).map((row) => {
          const st = getPublicationStatusLabelFa(row.status);
          return {
            id: row.id,
            title: row.title,
            meta: row.duration_display || 'مدت نامشخص',
            statusLabel: st.label,
            statusTone: st.tone,
            timestamp: row.updated_at,
          };
        }),
        fetchedAt,
      };
    }

    case 'practice-areas': {
      let query = client
        .from('practice_areas')
        .select('id, title, slug, status, updated_at', { count: 'exact' })
        .order('display_order', { ascending: true })
        .limit(5);

      if (isReviewer) {
        query = query.in('status', ['in_review', 'published']);
      }

      const { data, count, error } = await query;
      if (error) {
        assertNotExpired(error);
        throw error;
      }
      return {
        totalCount: resolveCountMetric({ count, error: null }),
        records: (data ?? []).map((row) => {
          const st = getPublicationStatusLabelFa(row.status);
          return {
            id: row.id,
            title: row.title,
            meta: row.slug,
            statusLabel: st.label,
            statusTone: st.tone,
            timestamp: row.updated_at,
          };
        }),
        fetchedAt,
      };
    }

    case 'lawyers': {
      let query = client
        .from('lawyers')
        .select('id, full_name, role_title, status, updated_at', { count: 'exact' })
        .order('updated_at', { ascending: false })
        .limit(5);

      if (isLawyer) {
        query = query.eq('profile_id', profile.id);
      } else if (isReviewer) {
        query = query.in('status', ['in_review', 'published']);
      }

      const { data, count, error } = await query;
      if (error) {
        assertNotExpired(error);
        throw error;
      }
      return {
        totalCount: resolveCountMetric({ count, error: null }),
        records: (data ?? []).map((row) => {
          const st = getPublicationStatusLabelFa(row.status);
          return {
            id: row.id,
            title: row.full_name,
            meta: row.role_title || 'وکیل پایه یک',
            statusLabel: st.label,
            statusTone: st.tone,
            timestamp: row.updated_at,
          };
        }),
        scopeNotice: isLawyer
          ? 'فقط پرونده معرفی متصل به حساب کاربری شما (lawyers.profile_id) نمایش داده می‌شود.'
          : undefined,
        fetchedAt,
      };
    }

    case 'categories': {
      const { data, count, error } = await client
        .from('categories')
        .select('id, name, scope, updated_at', { count: 'exact' })
        .order('sort_order', { ascending: true })
        .limit(5);
      if (error) {
        assertNotExpired(error);
        throw error;
      }
      return {
        totalCount: resolveCountMetric({ count, error: null }),
        records: (data ?? []).map((row) => ({
          id: row.id,
          title: row.name,
          meta: row.scope,
          statusLabel: null,
          statusTone: 'neutral',
          timestamp: row.updated_at,
        })),
        fetchedAt,
      };
    }

    case 'tags': {
      const { data, count, error } = await client
        .from('tags')
        .select('id, name, slug, updated_at', { count: 'exact' })
        .order('updated_at', { ascending: false })
        .limit(5);
      if (error) {
        assertNotExpired(error);
        throw error;
      }
      return {
        totalCount: resolveCountMetric({ count, error: null }),
        records: (data ?? []).map((row) => ({
          id: row.id,
          title: row.name,
          meta: row.slug,
          statusLabel: null,
          statusTone: 'neutral',
          timestamp: row.updated_at,
        })),
        fetchedAt,
      };
    }

    case 'comments': {
      const { data, count, error } = await client
        .from('comments')
        .select('id, author_name, target_type, status, created_at', { count: 'exact' })
        .order('created_at', { ascending: false })
        .limit(5);
      if (error) {
        assertNotExpired(error);
        throw error;
      }
      return {
        totalCount: resolveCountMetric({ count, error: null }),
        records: (data ?? []).map((row) => {
          const st = getPublicationStatusLabelFa(row.status);
          return {
            id: row.id,
            title: row.author_name,
            meta: `بخش: ${row.target_type}`,
            statusLabel: st.label,
            statusTone: st.tone,
            timestamp: row.created_at,
          };
        }),
        fetchedAt,
      };
    }

    case 'consultations': {
      if (isLawyer && !profile.lawyerId) {
        return {
          totalCount: {
            status: 'restricted',
            reason: 'پرونده وکیل شما هنوز به این حساب کاربری متصل نشده است.',
          },
          records: [],
          scopeNotice:
            'تا پیش از اتصال رکورد شما در جدول lawyers (ستون profile_id)، درخواست مشاوره‌ای قابل نمایش نیست.',
          fetchedAt,
        };
      }

      let query = client
        .from('consultation_requests')
        .select('id, full_name, practice_area_slug, status, created_at', { count: 'exact' })
        .order('created_at', { ascending: false })
        .limit(5);

      if (isLawyer && profile.lawyerId) {
        query = query.eq('assigned_lawyer_id', profile.lawyerId);
      }

      const { data, count, error } = await query;
      if (error) {
        assertNotExpired(error);
        throw error;
      }
      return {
        totalCount: resolveCountMetric({ count, error: null }),
        records: (data ?? []).map((row) => {
          const st = getPublicationStatusLabelFa(row.status);
          return {
            id: row.id,
            title: row.full_name,
            meta: row.practice_area_slug || 'مشاوره عمومی',
            statusLabel: st.label,
            statusTone: st.tone,
            timestamp: row.created_at,
          };
        }),
        scopeNotice: isLawyer
          ? 'فقط درخواست‌های مشاوره‌ای که مستقیماً به شما ارجاع داده شده‌اند نمایش داده می‌شوند.'
          : undefined,
        fetchedAt,
      };
    }

    case 'pages': {
      let query = client
        .from('pages')
        .select('id, title, slug, status, updated_at', { count: 'exact' })
        .order('updated_at', { ascending: false })
        .limit(5);

      if (isReviewer) {
        query = query.in('status', ['in_review', 'published']);
      }

      const { data, count, error } = await query;
      if (error) {
        assertNotExpired(error);
        throw error;
      }
      return {
        totalCount: resolveCountMetric({ count, error: null }),
        records: (data ?? []).map((row) => {
          const st = getPublicationStatusLabelFa(row.status);
          return {
            id: row.id,
            title: row.title,
            meta: `/${row.slug}`,
            statusLabel: st.label,
            statusTone: st.tone,
            timestamp: row.updated_at,
          };
        }),
        fetchedAt,
      };
    }

    case 'media': {
      let query = client
        .from('media_metadata')
        .select('id, file_name, bucket_id, visibility, created_at', { count: 'exact' })
        .order('created_at', { ascending: false })
        .limit(5);

      if (isEditor) {
        query = query.eq('bucket_id', 'public-media').eq('visibility', 'public');
      } else if (isLawyer) {
        query = query.or(buildLawyerMediaScopeFilter(profile.id));
      }

      const { data, count, error } = await query;
      if (error) {
        assertNotExpired(error);
        throw error;
      }
      return {
        totalCount: resolveCountMetric({ count, error: null }),
        records: (data ?? []).map((row): SectionPreviewRecord => ({
          id: row.id,
          title: row.file_name,
          meta: row.bucket_id,
          statusLabel: row.visibility === 'private' ? 'خصوصی' : 'عمومی',
          statusTone: row.visibility === 'private' ? 'review' : 'published',
          timestamp: row.created_at,
        })),
        fetchedAt,
      };
    }

    case 'users': {
      const { data, count, error } = await client
        .from('profiles')
        .select('id, full_name, email, role, is_active, updated_at', { count: 'exact' })
        .order('created_at', { ascending: false })
        .limit(5);
      if (error) {
        assertNotExpired(error);
        throw error;
      }
      return {
        totalCount: resolveCountMetric({ count, error: null }),
        records: (data ?? []).map((row): SectionPreviewRecord => ({
          id: row.id,
          title: row.full_name || row.email,
          meta: row.email,
          statusLabel: row.is_active ? 'فعال' : 'غیرفعال',
          statusTone: row.is_active ? 'published' : 'neutral',
          timestamp: row.updated_at,
        })),
        fetchedAt,
      };
    }

    case 'settings': {
      const { data, count, error } = await client
        .from('site_settings')
        .select('id, brand_name_fa, prelaunch_mode, updated_at', { count: 'exact' })
        .limit(5);
      if (error) {
        assertNotExpired(error);
        throw error;
      }
      return {
        totalCount: resolveCountMetric({ count, error: null }),
        records: (data ?? []).map((row): SectionPreviewRecord => ({
          id: row.id,
          title: row.brand_name_fa,
          meta: row.prelaunch_mode ? 'حالت پیش‌راه‌اندازی فعال' : 'آماده انتشار عمومی',
          statusLabel: row.prelaunch_mode ? 'پیش‌راه‌اندازی' : 'عمومی',
          statusTone: row.prelaunch_mode ? 'review' : 'published',
          timestamp: row.updated_at,
        })),
        fetchedAt,
      };
    }
  }
}
