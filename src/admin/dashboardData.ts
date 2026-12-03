import type { TypedSupabaseClient } from '@/lib/supabase/client';
import type { AppRole } from '@/types/supabase';
import { getPublicationStatusLabelFa } from './config';
import { isSessionExpiredError } from './authUtils';
import type {
  ActivityFeedItem,
  AdminNotificationItem,
  AdminSectionId,
  AdminUserProfile,
  DashboardOverviewData,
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

const ENTITY_LABELS_FA: Readonly<Record<string, { readonly label: string; readonly section: AdminSectionId }>> = {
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
 * Loads the authenticated staff user's authoritative profile & role from public.profiles.
 * RLS enforces that non-admin users can read only their own row.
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

  return {
    id: data.id,
    fullName: data.full_name || data.email,
    email: data.email,
    role: data.role,
    isActive: data.is_active,
    avatarUrl: data.avatar_url,
  };
}

/**
 * Fetches live, RLS-governed overview counts and recent activity from Supabase.
 * Zero hardcoded metrics are used anywhere.
 */
export async function fetchDashboardOverview(
  client: TypedSupabaseClient,
  role: AppRole,
): Promise<DashboardOverviewData> {
  const canReadConsultations = role === 'admin' || role === 'lawyer';
  const canReadAuditLogs = role === 'admin';

  const [
    publishedArticlesRes,
    draftArticlesRes,
    blogPostsRes,
    publishedVideosRes,
    reviewArticlesRes,
    reviewBlogRes,
    reviewVideosRes,
    reviewPagesRes,
    consultationsTotalRes,
    consultationsNewRes,
  ] = await Promise.all([
    client
      .from('legal_articles')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'published'),
    client
      .from('legal_articles')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'draft'),
    client.from('blog_posts').select('id', { count: 'exact', head: true }),
    client
      .from('educational_videos')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'published'),
    client
      .from('legal_articles')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'in_review'),
    client
      .from('blog_posts')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'in_review'),
    client
      .from('educational_videos')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'in_review'),
    client
      .from('pages')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'in_review'),
    canReadConsultations
      ? client
          .from('consultation_requests')
          .select('id', { count: 'exact', head: true })
      : Promise.resolve({ count: null, error: null }),
    canReadConsultations
      ? client
          .from('consultation_requests')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'new')
      : Promise.resolve({ count: null, error: null }),
  ]);

  const errors = [
    publishedArticlesRes.error,
    draftArticlesRes.error,
    blogPostsRes.error,
    publishedVideosRes.error,
    reviewArticlesRes.error,
    reviewBlogRes.error,
    reviewVideosRes.error,
    reviewPagesRes.error,
    consultationsTotalRes.error,
    consultationsNewRes.error,
  ].filter(Boolean);

  if (errors.length > 0) {
    for (const err of errors) {
      assertNotExpired(err);
    }
    throw errors[0];
  }

  let activities: ActivityFeedItem[] = [];
  let activitySource: 'audit_log' | 'content_updates' = 'content_updates';

  if (canReadAuditLogs) {
    const logsRes = await client
      .from('activity_logs')
      .select('id, action, entity_type, entity_id, created_at')
      .order('created_at', { ascending: false })
      .limit(8);

    if (logsRes.error) {
      assertNotExpired(logsRes.error);
      throw logsRes.error;
    }

    activitySource = 'audit_log';
    activities = (logsRes.data ?? []).map((row) => {
      const entity = mapEntityMetaFa(row.entity_type);
      return {
        id: row.id,
        title: mapActivityActionFa(row.action),
        subtitle: row.entity_id ? `شناسه رکورد: ${row.entity_id.slice(0, 8)}` : 'عملیات سیستمی',
        entityLabel: entity.label,
        timestamp: row.created_at,
        sectionTarget: entity.section,
      };
    });
  } else {
    const [recentArticlesRes, recentBlogRes] = await Promise.all([
      client
        .from('legal_articles')
        .select('id, title, status, updated_at')
        .order('updated_at', { ascending: false })
        .limit(4),
      client
        .from('blog_posts')
        .select('id, title, status, updated_at')
        .order('updated_at', { ascending: false })
        .limit(4),
    ]);

    if (recentArticlesRes.error) {
      assertNotExpired(recentArticlesRes.error);
    }
    if (recentBlogRes.error) {
      assertNotExpired(recentBlogRes.error);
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

  const pendingReviewsCount =
    (reviewArticlesRes.count ?? 0) +
    (reviewBlogRes.count ?? 0) +
    (reviewVideosRes.count ?? 0) +
    (reviewPagesRes.count ?? 0);

  const notifications: AdminNotificationItem[] = [];
  if (pendingReviewsCount > 0) {
    notifications.push({
      id: 'pending-reviews',
      title: 'محتوای در انتظار بازبینی',
      description: 'موارد ارسال‌شده به صف بازبینی نیازمند بررسی تحریریه یا تأیید مدیر هستند.',
      count: pendingReviewsCount,
      sectionTarget: 'articles',
      tone: 'accent',
    });
  }

  const newConsultations = consultationsNewRes.count ?? 0;
  if (canReadConsultations && newConsultations > 0) {
    notifications.push({
      id: 'new-consultations',
      title: 'درخواست‌های مشاوره جدید',
      description: 'درخواست‌های جدید در صف بررسی و پاسخ‌گویی حقوقی ثبت شده‌اند.',
      count: newConsultations,
      sectionTarget: 'consultations',
      tone: 'primary',
    });
  }

  return {
    publishedArticlesCount: publishedArticlesRes.count ?? 0,
    draftArticlesCount: draftArticlesRes.count ?? 0,
    blogPostsCount: blogPostsRes.count ?? 0,
    publishedVideosCount: publishedVideosRes.count ?? 0,
    pendingReviewsCount,
    consultationRequestsCount: canReadConsultations ? (consultationsTotalRes.count ?? 0) : null,
    newConsultationRequestsCount: canReadConsultations ? newConsultations : null,
    activities,
    activitySource,
    notifications,
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Fetches live RLS-scoped count + latest 5 records for a section shell view.
 * Keeps Phase 5 strictly read-only while confirming real Supabase wiring per section.
 */
export async function fetchSectionPreview(
  client: TypedSupabaseClient,
  sectionId: Exclude<AdminSectionId, 'dashboard'>,
): Promise<SectionPreviewData> {
  const fetchedAt = new Date().toISOString();

  switch (sectionId) {
    case 'articles': {
      const { data, count, error } = await client
        .from('legal_articles')
        .select('id, title, slug, status, updated_at', { count: 'exact' })
        .order('updated_at', { ascending: false })
        .limit(5);
      if (error) {
        assertNotExpired(error);
        throw error;
      }
      return {
        totalCount: count ?? 0,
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
      const { data, count, error } = await client
        .from('blog_posts')
        .select('id, title, slug, status, updated_at', { count: 'exact' })
        .order('updated_at', { ascending: false })
        .limit(5);
      if (error) {
        assertNotExpired(error);
        throw error;
      }
      return {
        totalCount: count ?? 0,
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
      const { data, count, error } = await client
        .from('educational_videos')
        .select('id, title, duration_display, status, updated_at', { count: 'exact' })
        .order('updated_at', { ascending: false })
        .limit(5);
      if (error) {
        assertNotExpired(error);
        throw error;
      }
      return {
        totalCount: count ?? 0,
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
      const { data, count, error } = await client
        .from('practice_areas')
        .select('id, title, slug, status, updated_at', { count: 'exact' })
        .order('display_order', { ascending: true })
        .limit(5);
      if (error) {
        assertNotExpired(error);
        throw error;
      }
      return {
        totalCount: count ?? 0,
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
      const { data, count, error } = await client
        .from('lawyers')
        .select('id, full_name, role_title, status, updated_at', { count: 'exact' })
        .order('updated_at', { ascending: false })
        .limit(5);
      if (error) {
        assertNotExpired(error);
        throw error;
      }
      return {
        totalCount: count ?? 0,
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
        totalCount: count ?? 0,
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
        totalCount: count ?? 0,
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
        totalCount: count ?? 0,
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
      const { data, count, error } = await client
        .from('consultation_requests')
        .select('id, full_name, practice_area_slug, status, created_at', { count: 'exact' })
        .order('created_at', { ascending: false })
        .limit(5);
      if (error) {
        assertNotExpired(error);
        throw error;
      }
      return {
        totalCount: count ?? 0,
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
        fetchedAt,
      };
    }

    case 'pages': {
      const { data, count, error } = await client
        .from('pages')
        .select('id, title, slug, status, updated_at', { count: 'exact' })
        .order('updated_at', { ascending: false })
        .limit(5);
      if (error) {
        assertNotExpired(error);
        throw error;
      }
      return {
        totalCount: count ?? 0,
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
      const { data, count, error } = await client
        .from('media_metadata')
        .select('id, file_name, bucket_id, visibility, created_at', { count: 'exact' })
        .order('created_at', { ascending: false })
        .limit(5);
      if (error) {
        assertNotExpired(error);
        throw error;
      }
      return {
        totalCount: count ?? 0,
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
        totalCount: count ?? 0,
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
        totalCount: count ?? 0,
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
