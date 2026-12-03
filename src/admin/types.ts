import type { AppRole } from '@/types/supabase';

export type AdminSectionId =
  | 'dashboard'
  | 'articles'
  | 'blog'
  | 'videos'
  | 'practice-areas'
  | 'lawyers'
  | 'categories'
  | 'tags'
  | 'comments'
  | 'consultations'
  | 'pages'
  | 'media'
  | 'users'
  | 'settings';

export type AdminSectionGroupId = 'overview' | 'editorial' | 'engagement' | 'system';

export type AdminIconKey =
  | 'layout-dashboard'
  | 'file-text'
  | 'newspaper'
  | 'video'
  | 'scale'
  | 'users'
  | 'folder-tree'
  | 'tags'
  | 'message-square'
  | 'inbox'
  | 'panels-top-left'
  | 'image'
  | 'shield-check'
  | 'settings';

export interface AdminSectionMeta {
  readonly id: AdminSectionId;
  readonly labelFa: string;
  readonly group: AdminSectionGroupId;
  readonly icon: AdminIconKey;
  readonly descriptionFa: string;
  readonly allowedRoles: readonly AppRole[];
  readonly roadmapPhaseFa: string;
  readonly roleNotes: Readonly<Partial<Record<AppRole, string>>>;
}

export interface AdminUserProfile {
  readonly id: string;
  readonly fullName: string;
  readonly email: string;
  readonly role: AppRole;
  readonly isActive: boolean;
  readonly avatarUrl: string | null;
}

export interface ActivityFeedItem {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly entityLabel: string;
  readonly timestamp: string;
  readonly sectionTarget: AdminSectionId;
}

export interface AdminNotificationItem {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly count: number;
  readonly sectionTarget: AdminSectionId;
  readonly tone: 'accent' | 'primary';
}

export interface DashboardOverviewData {
  readonly publishedArticlesCount: number;
  readonly draftArticlesCount: number;
  readonly blogPostsCount: number;
  readonly publishedVideosCount: number;
  readonly pendingReviewsCount: number;
  readonly consultationRequestsCount: number | null;
  readonly newConsultationRequestsCount: number | null;
  readonly activities: readonly ActivityFeedItem[];
  readonly activitySource: 'audit_log' | 'content_updates';
  readonly notifications: readonly AdminNotificationItem[];
  readonly fetchedAt: string;
}

export interface SectionPreviewRecord {
  readonly id: string;
  readonly title: string;
  readonly meta: string;
  readonly statusLabel: string | null;
  readonly statusTone: 'published' | 'review' | 'draft' | 'neutral';
  readonly timestamp: string;
}

export interface SectionPreviewData {
  readonly totalCount: number;
  readonly records: readonly SectionPreviewRecord[];
  readonly fetchedAt: string;
}

export type AuthScreenMode = 'login' | 'forgot-password' | 'reset-password';

export type AdminBootstrapState =
  | { readonly status: 'loading' }
  | { readonly status: 'unconfigured' }
  | { readonly status: 'unauthenticated'; readonly notice?: string }
  | { readonly status: 'recovery' }
  | {
      readonly status: 'inactive_account';
      readonly email: string;
      readonly reason: 'inactive' | 'missing_profile';
    }
  | {
      readonly status: 'authenticated';
      readonly profile: AdminUserProfile;
    };
