import type { TypedSupabaseClient } from '@/lib/supabase/client';
import type { AppRole, Json, PublicationStatus } from '@/types/supabase';
import type { AdminUserProfile } from './types';

export const PUBLIC_MEDIA_ALLOWED_MIME = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
] as const;

export const PRIVATE_DOCUMENT_ALLOWED_MIME = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'application/pdf',
] as const;

export const PUBLIC_MEDIA_MAX_BYTES = 5 * 1024 * 1024; // 5 MB (matches Migration 004)
export const PRIVATE_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024; // 10 MB (matches Migration 004)

const PERSIAN_TO_LATIN_DIGITS: Readonly<Record<string, string>> = {
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

export function toAsciiDigits(input: string): string {
  return input.replace(/[۰-۹٠-٩]/g, (ch) => PERSIAN_TO_LATIN_DIGITS[ch] ?? ch);
}

/**
 * Produces a clean URL-safe slug supporting both lowercase Latin and Persian characters.
 */
export function slugifyText(input: string): string {
  return toAsciiDigits(input)
    .trim()
    .toLowerCase()
    .replace(/[\u200C\u200D]/g, '-')
    .replace(/[^a-z0-9\u0600-\u06FF\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

export function isValidCmsSlug(slug: string): boolean {
  const trimmed = slug.trim();
  if (trimmed.length < 2 || trimmed.length > 120) return false;
  return /^[a-z0-9\u0600-\u06FF]+(?:-[a-z0-9\u0600-\u06FF]+)*$/.test(trimmed);
}

export interface FileValidationResult {
  readonly valid: boolean;
  readonly error: string | null;
}

/**
 * Validates uploaded files against Migration 004 Supabase Storage bucket rules.
 */
export function validateMediaUploadFile(
  file: { readonly name: string; readonly type: string; readonly size: number },
  bucket: 'public-media' | 'private-documents',
): FileValidationResult {
  if (!file.name.trim()) {
    return { valid: false, error: 'نام فایل معتبر نیست.' };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'فایل انتخاب‌شده خالی است.' };
  }

  const maxBytes =
    bucket === 'public-media' ? PUBLIC_MEDIA_MAX_BYTES : PRIVATE_DOCUMENT_MAX_BYTES;
  const maxMb = bucket === 'public-media' ? '۵' : '۱۰';

  if (file.size > maxBytes) {
    return {
      valid: false,
      error: `حجم فایل بیش از حد مجاز (${maxMb} مگابایت) است.`,
    };
  }

  const allowedMimes: readonly string[] =
    bucket === 'public-media'
      ? PUBLIC_MEDIA_ALLOWED_MIME
      : PRIVATE_DOCUMENT_ALLOWED_MIME;

  if (!allowedMimes.includes(file.type)) {
    return {
      valid: false,
      error:
        bucket === 'public-media'
          ? 'فقط فرمت‌های تصویری JPG، PNG، WebP و AVIF برای رسانه‌های عمومی مجاز هستند.'
          : 'فقط فرمت‌های تصویری یا PDF برای اسناد خصوصی مجاز هستند.',
    };
  }

  return { valid: true, error: null };
}

export function buildStorageObjectPath(
  bucket: 'public-media' | 'private-documents',
  userId: string,
  originalFileName: string,
): string {
  const dotIdx = originalFileName.lastIndexOf('.');
  const rawExt = dotIdx > 0 ? originalFileName.slice(dotIdx + 1).toLowerCase() : 'bin';
  const safeExt = rawExt.replace(/[^a-z0-9]/g, '').slice(0, 8) || 'bin';
  const rawBase = dotIdx > 0 ? originalFileName.slice(0, dotIdx) : originalFileName;
  const safeBase =
    rawBase
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'file';

  const now = new Date();
  const ym = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const randomSuffix = Math.random().toString(36).slice(2, 10);
  const safeUserPrefix = userId.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 36) || 'staff';

  if (bucket === 'private-documents') {
    return `${safeUserPrefix}/${ym}/${Date.now()}-${randomSuffix}-${safeBase}.${safeExt}`;
  }
  return `uploads/${ym}/${Date.now()}-${randomSuffix}-${safeBase}.${safeExt}`;
}

export function formatFileSizeFa(bytes: number): string {
  if (bytes < 1024) return `${bytes} بایت`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} کیلوبایت`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} مگابایت`;
}

/**
 * Returns the exact publication statuses a role is legally permitted to save,
 * strictly enforcing Phase 4.1 Migration 005 (only `admin` may publish or archive).
 */
export function getAllowedTargetStatuses(role: AppRole): readonly PublicationStatus[] {
  switch (role) {
    case 'admin':
      return ['draft', 'in_review', 'published', 'archived'];
    case 'editor':
    case 'lawyer':
      return ['draft', 'in_review'];
    case 'reviewer':
      return [];
  }
}

export type CmsEntityKind =
  | 'article'
  | 'blog'
  | 'video'
  | 'practice_area'
  | 'lawyer'
  | 'category'
  | 'tag'
  | 'faq'
  | 'testimonial'
  | 'page'
  | 'media'
  | 'settings';

export interface EntityPermissionContext {
  readonly status?: PublicationStatus;
  readonly createdBy?: string | null;
  readonly authorLawyerId?: string | null;
  readonly presenterLawyerId?: string | null;
  readonly profileId?: string | null;
  readonly isApproved?: boolean;
  readonly bucketId?: 'public-media' | 'private-documents';
  readonly uploadedBy?: string | null;
}

/**
 * UI-level permission helper strictly mirroring Migration 005 RLS policies.
 * Never replaces database RLS — prevents futile write attempts and guides staff clearly.
 */
export function canProfileCreateEntity(
  profile: AdminUserProfile,
  entity: CmsEntityKind,
): boolean {
  const { role } = profile;
  if (role === 'admin') return true;
  if (role === 'reviewer') return false;

  if (role === 'editor') {
    return entity !== 'settings';
  }

  // role === 'lawyer'
  return entity === 'article' || entity === 'blog' || entity === 'video' || entity === 'media';
}

export function canProfileEditEntity(
  profile: AdminUserProfile,
  entity: CmsEntityKind,
  ctx: EntityPermissionContext = {},
): boolean {
  const { role } = profile;
  if (role === 'admin') return true;
  if (role === 'reviewer') return false;

  if (entity === 'settings') {
    return false;
  }

  if (entity === 'category' || entity === 'tag') {
    return role === 'editor';
  }

  if (entity === 'media') {
    if (role === 'editor') {
      return ctx.bucketId === 'public-media';
    }
    if (role === 'lawyer') {
      return ctx.uploadedBy === profile.id;
    }
    return false;
  }

  const isMutableStatus = !ctx.status || ctx.status === 'draft' || ctx.status === 'in_review';
  if (!isMutableStatus) {
    // Migration 005: only admin may edit published/archived content
    return false;
  }

  if (role === 'editor') {
    if (entity === 'testimonial' && ctx.isApproved) {
      return false;
    }
    return true;
  }

  // role === 'lawyer'
  if (entity === 'article' || entity === 'blog') {
    return (
      ctx.createdBy === profile.id ||
      (Boolean(profile.lawyerId) && ctx.authorLawyerId === profile.lawyerId)
    );
  }
  if (entity === 'video') {
    return (
      ctx.createdBy === profile.id ||
      (Boolean(profile.lawyerId) && ctx.presenterLawyerId === profile.lawyerId)
    );
  }
  if (entity === 'lawyer') {
    return ctx.profileId === profile.id;
  }

  return false;
}

export function canProfileDeleteEntity(
  profile: AdminUserProfile,
  _entity: CmsEntityKind,
): boolean {
  // Migration 003/005: DELETE policies across content/media/taxonomy tables are admin-only.
  return profile.role === 'admin';
}

export function canProfilePublishOrArchive(profile: AdminUserProfile): boolean {
  return profile.role === 'admin';
}

export function jsonToStringArray(value: Json | null | undefined): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
}

export function linesToStringArray(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

export function stringArrayToLines(items: readonly string[]): string {
  return items.join('\n');
}

export function jsonObjectRecord(value: Json | null | undefined): Record<string, Json> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, Json>;
  }
  return {};
}

/**
 * Appends an audit trail entry to `public.activity_logs` strictly with the
 * authenticated staff member's own `actor_profile_id` (matching RLS).
 */
export async function logAdminActivity(
  client: TypedSupabaseClient,
  actorProfileId: string,
  action: string,
  entityType: string,
  entityId: string | null,
  metadata: Record<string, Json> = {},
): Promise<void> {
  try {
    await client.from('activity_logs').insert({
      actor_profile_id: actorProfileId,
      action,
      entity_type: entityType,
      entity_id: entityId,
      metadata,
    });
  } catch {
    // Non-blocking audit log best effort; primary write already succeeded.
  }
}
