import { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  BadgeCheck,
  CheckCircle2,
  Eye,
  Loader2,
  Pencil,
  Save,
  Send,
  Trash2,
  UserRound,
} from 'lucide-react';
import type { TypedSupabaseClient } from '@/lib/supabase/client';
import type { PublicationStatus } from '@/types/supabase';
import {
  EMPTY_TIPTAP_DOC,
  normalizeTiptapDoc,
  tiptapDocToJson,
  type TiptapDoc,
} from '@/lib/richText';
import {
  formatPersianDateTime,
  isSessionExpiredError,
  mapAuthErrorToPersian,
} from '../../authUtils';
import { notifyAdminPublishTrigger } from '../../publishClient';
import {
  canProfileCreateEntity,
  canProfileDeleteEntity,
  canProfileEditEntity,
  canProfilePublishOrArchive,
  isValidCmsSlug,
  jsonToStringArray,
  linesToStringArray,
  logAdminActivity,
  slugifyText,
  stringArrayToLines,
} from '../../cmsUtils';
import type { AdminUserProfile } from '../../types';
import {
  CmsDataTable,
  CmsFormSection,
  CmsPageHeader,
  CmsPagination,
  CmsToolbar,
  ConfirmDialog,
  DemoRecordBadge,
  HINT_CLASS,
  INPUT_CLASS,
  LABEL_CLASS,
  StatusIndicator,
  type CmsTableColumn,
} from './CmsPrimitives';
import { MediaPickerModal } from './MediaPickerModal';
import { PersianRichTextEditor } from './PersianRichTextEditor';
import type { ToastTone } from './ToastRegion';

interface LawyersManagerProps {
  readonly client: TypedSupabaseClient;
  readonly profile: AdminUserProfile;
  readonly onToast: (tone: ToastTone, title: string, detail?: string) => void;
  readonly onSessionExpired: () => Promise<void>;
  readonly onDataChanged?: () => void;
}

interface LawyerListRow {
  readonly id: string;
  readonly profile_id: string | null;
  readonly slug: string;
  readonly full_name: string;
  readonly role_title: string;
  readonly verified_credentials: boolean;
  readonly is_demo: boolean;
  readonly status: PublicationStatus;
  readonly featured: boolean;
  readonly updated_at: string;
}

interface LookupOption {
  readonly id: string;
  readonly label: string;
}

interface LawyerFormState {
  id: string | null;
  profileId: string | null;
  fullName: string;
  englishName: string;
  slug: string;
  roleTitle: string;
  seniorityLabel: string;
  shortBio: string;
  fullBioDoc: TiptapDoc;
  focusAreasText: string;
  educationText: string;
  experienceText: string;
  membershipsText: string;
  languagesText: string;
  publicEmail: string;
  publicPhone: string;
  portraitMediaId: string | null;
  portraitPreviewUrl: string | null;
  selectedPracticeAreaIds: string[];
  verifiedCredentials: boolean;
  status: PublicationStatus;
  featured: boolean;
  seoTitle: string;
  seoDescription: string;
  publishedAt: string | null;
}

const PAGE_SIZE = 10;

function createEmptyLawyerForm(): LawyerFormState {
  return {
    id: null,
    profileId: null,
    fullName: '',
    englishName: '',
    slug: '',
    roleTitle: '',
    seniorityLabel: '',
    shortBio: '',
    fullBioDoc: EMPTY_TIPTAP_DOC,
    focusAreasText: '',
    educationText: '',
    experienceText: '',
    membershipsText: '',
    languagesText: '',
    publicEmail: '',
    publicPhone: '',
    portraitMediaId: null,
    portraitPreviewUrl: null,
    selectedPracticeAreaIds: [],
    verifiedCredentials: false,
    status: 'draft',
    featured: false,
    seoTitle: '',
    seoDescription: '',
    publishedAt: null,
  };
}

/**
 * Safely hydrates `lawyers.full_bio` JSONB whether it is a Tiptap document
 * or a legacy array of paragraph strings.
 */
function hydrateBioDoc(raw: unknown): TiptapDoc {
  if (Array.isArray(raw)) {
    const paragraphs = raw
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((text) => ({
        type: 'paragraph' as const,
        content: [{ type: 'text' as const, text }],
      }));
    return paragraphs.length > 0 ? { type: 'doc', content: paragraphs } : EMPTY_TIPTAP_DOC;
  }
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return {
      type: 'doc',
      content: raw
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((text) => ({
          type: 'paragraph' as const,
          content: [{ type: 'text' as const, text }],
        })),
    };
  }
  return normalizeTiptapDoc(raw);
}

export function LawyersManager({
  client,
  profile,
  onToast,
  onSessionExpired,
  onDataChanged,
}: LawyersManagerProps) {
  const [viewMode, setViewMode] = useState<'list' | 'form'>('list');
  const [rows, setRows] = useState<readonly LawyerListRow[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [practiceAreas, setPracticeAreas] = useState<readonly LookupOption[]>([]);
  const [form, setForm] = useState<LawyerFormState>(() => createEmptyLawyerForm());
  const [editorKey, setEditorKey] = useState(0);
  const [loadingRecord, setLoadingRecord] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [mediaPickerMode, setMediaPickerMode] = useState<
    | null
    | { readonly kind: 'portrait' }
    | { readonly kind: 'inline'; readonly onPick: (url: string, alt: string) => void }
  >(null);

  const [deleteTarget, setDeleteTarget] = useState<LawyerListRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canCreate = canProfileCreateEntity(profile, 'lawyer');
  const canPublish = canProfilePublishOrArchive(profile);
  const canDelete = canProfileDeleteEntity(profile, 'lawyer');
  const canVerifyCredentials = profile.role === 'admin';
  const canEditPracticeRelations =
    profile.role === 'admin' || profile.role === 'editor';

  const isFormReadOnly =
    form.id !== null
      ? !canProfileEditEntity(profile, 'lawyer', {
          status: form.status,
          profileId: form.profileId,
        })
      : !canCreate;

  const loadLookups = useCallback(async () => {
    try {
      const { data } = await client
        .from('practice_areas')
        .select('id, title')
        .order('display_order', { ascending: true });
      setPracticeAreas((data ?? []).map((p) => ({ id: p.id, label: p.title })));
    } catch {
      // Non-fatal
    }
  }, [client]);

  const loadLawyers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      let query = client
        .from('lawyers')
        .select(
          'id, profile_id, slug, full_name, role_title, verified_credentials, is_demo, status, featured, updated_at',
          { count: 'exact' },
        )
        .order('updated_at', { ascending: false })
        .range(from, to);

      if (profile.role === 'lawyer') {
        query = query.eq('profile_id', profile.id);
      } else if (profile.role === 'reviewer') {
        query = query.in('status', ['in_review', 'published']);
      }

      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter as PublicationStatus);
      }
      if (search.trim()) {
        const clean = search.trim().replace(/[,%]/g, '');
        query = query.or(
          `full_name.ilike.%${clean}%,role_title.ilike.%${clean}%,slug.ilike.%${clean}%`,
        );
      }

      const { data, count, error: queryError } = await query;
      if (queryError) {
        if (isSessionExpiredError(queryError)) {
          await onSessionExpired();
          return;
        }
        throw queryError;
      }

      setRows(data ?? []);
      setTotalItems(count ?? 0);
    } catch (err) {
      setError(mapAuthErrorToPersian(err));
    } finally {
      setLoading(false);
    }
  }, [client, onSessionExpired, page, profile.id, profile.role, search, statusFilter]);

  useEffect(() => {
    void loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    void loadLawyers();
  }, [loadLawyers]);

  function openCreateForm() {
    setForm(createEmptyLawyerForm());
    setFormError(null);
    setEditorKey((k) => k + 1);
    setViewMode('form');
  }

  async function openEditForm(lawyerId: string) {
    setLoadingRecord(true);
    setFormError(null);
    try {
      const [lawRes, paRes] = await Promise.all([
        client.from('lawyers').select('*').eq('id', lawyerId).single(),
        client
          .from('lawyer_practice_areas')
          .select('practice_area_id')
          .eq('lawyer_id', lawyerId),
      ]);

      if (lawRes.error) {
        if (isSessionExpiredError(lawRes.error)) {
          await onSessionExpired();
          return;
        }
        throw lawRes.error;
      }

      const row = lawRes.data;
      let portraitUrl: string | null = null;
      if (row.portrait_media_id) {
        const mediaRes = await client
          .from('media_metadata')
          .select('storage_path')
          .eq('id', row.portrait_media_id)
          .maybeSingle();
        if (mediaRes.data?.storage_path) {
          portraitUrl = client.storage
            .from('public-media')
            .getPublicUrl(mediaRes.data.storage_path).data.publicUrl;
        }
      }

      setForm({
        id: row.id,
        profileId: row.profile_id,
        fullName: row.full_name,
        englishName: row.english_name,
        slug: row.slug,
        roleTitle: row.role_title,
        seniorityLabel: row.seniority_label,
        shortBio: row.short_bio,
        fullBioDoc: hydrateBioDoc(row.full_bio),
        focusAreasText: stringArrayToLines(jsonToStringArray(row.focus_areas)),
        educationText: stringArrayToLines(jsonToStringArray(row.education)),
        experienceText: stringArrayToLines(jsonToStringArray(row.experience)),
        membershipsText: stringArrayToLines(jsonToStringArray(row.memberships)),
        languagesText: stringArrayToLines(jsonToStringArray(row.languages)),
        publicEmail: row.public_email ?? '',
        publicPhone: row.public_phone ?? '',
        portraitMediaId: row.portrait_media_id,
        portraitPreviewUrl: portraitUrl,
        selectedPracticeAreaIds: (paRes.data ?? []).map((p) => p.practice_area_id),
        verifiedCredentials: row.verified_credentials,
        status: row.status,
        featured: row.featured,
        seoTitle: row.seo_title,
        seoDescription: row.seo_description,
        publishedAt: row.published_at,
      });
      setEditorKey((k) => k + 1);
      setViewMode('form');
    } catch (err) {
      onToast('error', 'خطا در بارگذاری پروفایل وکیل', mapAuthErrorToPersian(err));
    } finally {
      setLoadingRecord(false);
    }
  }

  async function saveLawyer(targetStatus: PublicationStatus) {
    setFormError(null);
    if (isFormReadOnly) {
      setFormError('مجوز ویرایش این پروفایل در وضعیت فعلی برای نقش شما فعال نیست.');
      return;
    }
    if ((targetStatus === 'published' || targetStatus === 'archived') && !canPublish) {
      setFormError('انتشار نهایی یا بایگانی پروفایل وکیل منحصراً در اختیار مدیر سامانه است.');
      return;
    }

    const fullName = form.fullName.trim();
    const slug = (form.slug.trim() || slugifyText(form.englishName || fullName)).trim();
    if (fullName.length < 3) {
      setFormError('نام و نام خانوادگی وکیل باید حداقل ۳ نویسه باشد.');
      return;
    }
    if (!isValidCmsSlug(slug)) {
      setFormError('شناسه نشانی (Slug) معتبر نیست.');
      return;
    }

    const nowIso = new Date().toISOString();
    // Enforce Migration 005 RLS rule: non-admins cannot set verified_credentials = true
    const enforcedVerified = canVerifyCredentials ? form.verifiedCredentials : false;

    setSaving(true);
    try {
      const basePayload = {
        full_name: fullName,
        english_name: form.englishName.trim(),
        slug,
        role_title: form.roleTitle.trim(),
        seniority_label: form.seniorityLabel.trim(),
        short_bio: form.shortBio.trim(),
        full_bio: tiptapDocToJson(form.fullBioDoc),
        focus_areas: linesToStringArray(form.focusAreasText),
        education: linesToStringArray(form.educationText),
        experience: linesToStringArray(form.experienceText),
        memberships: linesToStringArray(form.membershipsText),
        languages: linesToStringArray(form.languagesText),
        public_email: form.publicEmail.trim() || null,
        public_phone: form.publicPhone.trim() || null,
        portrait_media_id: form.portraitMediaId,
        verified_credentials: enforcedVerified,
        status: targetStatus,
        featured: form.featured,
        seo_title: form.seoTitle.trim(),
        seo_description: form.seoDescription.trim(),
        ...(targetStatus === 'published'
          ? { published_at: form.publishedAt ?? nowIso }
          : {}),
      };

      let lawyerId = form.id;
      if (lawyerId) {
        const { error: updateErr } = await client
          .from('lawyers')
          .update({
            ...basePayload,
            ...(targetStatus === 'published'
              ? { reviewed_by: profile.id, reviewed_at: nowIso }
              : {}),
          })
          .eq('id', lawyerId);
        if (updateErr) {
          if (isSessionExpiredError(updateErr)) {
            await onSessionExpired();
            return;
          }
          throw updateErr;
        }
      } else {
        const { data: inserted, error: insertErr } = await client
          .from('lawyers')
          .insert({
            ...basePayload,
            is_demo: false,
            created_by: profile.id,
          })
          .select('id')
          .single();
        if (insertErr) {
          if (isSessionExpiredError(insertErr)) {
            await onSessionExpired();
            return;
          }
          throw insertErr;
        }
        lawyerId = inserted.id;
      }

      // Preserve the saved row identity before syncing relations so retries update,
      // rather than duplicate, the lawyer if a relation operation fails.
      setForm((prev) => ({ ...prev, id: lawyerId, slug }));

      if (canEditPracticeRelations) {
        const { error: deletePracticeAreasError } = await client
          .from('lawyer_practice_areas')
          .delete()
          .eq('lawyer_id', lawyerId);
        if (deletePracticeAreasError) throw deletePracticeAreasError;
        if (form.selectedPracticeAreaIds.length > 0) {
          const { error: lpaErr } = await client.from('lawyer_practice_areas').insert(
            form.selectedPracticeAreaIds.map((paId) => ({
              lawyer_id: lawyerId,
              practice_area_id: paId,
            })),
          );
          if (lpaErr) throw lpaErr;
        }
      }

      await logAdminActivity(
        client,
        profile.id,
        targetStatus === 'published'
          ? 'publish'
          : targetStatus === 'archived'
            ? 'archive'
            : form.id
              ? 'update'
              : 'create',
        'lawyers',
        lawyerId,
        { fullName, status: targetStatus, verifiedCredentials: enforcedVerified },
      );

      setForm((prev) => ({
        ...prev,
        id: lawyerId,
        slug,
        status: targetStatus,
        verifiedCredentials: enforcedVerified,
        publishedAt:
          targetStatus === 'published' ? prev.publishedAt ?? nowIso : prev.publishedAt,
      }));

      onToast(
        'success',
        targetStatus === 'published'
          ? 'پروفایل وکیل تأیید و منتشر شد'
          : targetStatus === 'in_review'
            ? 'پروفایل برای بازبینی ارسال شد'
            : targetStatus === 'archived'
              ? 'پروفایل وکیل بایگانی شد'
              : 'پیش‌نویس پروفایل وکیل ذخیره شد',
      );
      void notifyAdminPublishTrigger({
        client,
        role: profile.role,
        targetStatus,
        entityType: 'lawyers',
        entityId: lawyerId,
        reason: fullName,
        onToast,
      });
      onDataChanged?.();
      await loadLawyers();
    } catch (err) {
      const msg = mapAuthErrorToPersian(err);
      setFormError(msg);
      onToast('error', 'ذخیره پروفایل وکیل انجام نشد', msg);
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || !canDelete) return;
    setDeleting(true);
    try {
      const { error: delErr } = await client
        .from('lawyers')
        .delete()
        .eq('id', deleteTarget.id);
      if (delErr) {
        if (isSessionExpiredError(delErr)) {
          await onSessionExpired();
          return;
        }
        throw delErr;
      }
      await logAdminActivity(client, profile.id, 'delete', 'lawyers', deleteTarget.id, {
        fullName: deleteTarget.full_name,
      });
      onToast('success', 'پروفایل وکیل با موفقیت حذف شد');
      setDeleteTarget(null);
      onDataChanged?.();
      await loadLawyers();
    } catch (err) {
      onToast('error', 'حذف پروفایل وکیل انجام نشد', mapAuthErrorToPersian(err));
    } finally {
      setDeleting(false);
    }
  }

  const columns: readonly CmsTableColumn<LawyerListRow>[] = [
    {
      key: 'name',
      header: 'نام و سمت وکیل',
      render: (row) => (
        <div className="min-w-[200px]">
          <div className="flex items-center gap-1.5">
            <p className="font-medium text-ink">{row.full_name}</p>
            {row.verified_credentials && (
              <span title="مدارک و پروانه وکالت تأییدشده توسط مدیر">
                <BadgeCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              </span>
            )}
            <DemoRecordBadge isDemo={row.is_demo} />
          </div>
          <p className="mt-0.5 text-xs text-ink-soft">
            {row.role_title || 'وکیل پایه یک دادگستری'}
          </p>
        </div>
      ),
    },
    {
      key: 'credentials',
      header: 'تأیید مدارک',
      render: (row) => (
        <span className="text-xs text-ink-muted">
          {row.verified_credentials ? 'تأیید رسمی مدیر' : 'در انتظار تأیید'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'وضعیت',
      render: (row) => <StatusIndicator status={row.status} />,
    },
    {
      key: 'updated',
      header: 'آخرین ویرایش',
      render: (row) => (
        <span className="text-xs tabular-nums text-ink-soft">
          {formatPersianDateTime(row.updated_at)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'عملیات',
      className: 'w-28',
      render: (row) => {
        const editable = canProfileEditEntity(profile, 'lawyer', {
          status: row.status,
          profileId: row.profile_id,
        });
        return (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void openEditForm(row.id)}
              title={editable ? 'ویرایش پروفایل' : 'مشاهده پروفایل'}
              aria-label={editable ? `ویرایش ${row.full_name}` : `مشاهده ${row.full_name}`}
              className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-border text-ink-muted transition-colors hover:border-primary/40 hover:bg-surface-subtle hover:text-primary"
            >
              {editable ? (
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
            {canDelete && (
              <button
                type="button"
                onClick={() => setDeleteTarget(row)}
                title="حذف پروفایل"
                aria-label={`حذف ${row.full_name}`}
                className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-border text-red-700 transition-colors hover:border-red-900/35 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        );
      },
    },
  ];

  // ---------------- FORM VIEW ----------------
  if (viewMode === 'form') {
    return (
      <div className="space-y-6">
        <CmsPageHeader
          title={form.id ? 'ویرایش پروفایل وکیل' : 'ایجاد پروفایل وکیل جدید'}
          backAction={{
            label: 'بازگشت به فهرست وکلا',
            onClick: () => setViewMode('list'),
          }}
          statusBadge={<StatusIndicator status={form.status} />}
        />

        {isFormReadOnly && (
          <div className="rounded-[var(--radius-md)] border border-accent/40 bg-accent-soft/40 px-4 py-3 text-xs leading-6 text-ink">
            این پروفایل در حالت فقط‌خواندنی نمایش داده می‌شود (ویرایش پروفایل‌های منتشرشده یا پروفایل دیگر وکلا تنها توسط مدیر سامانه مجاز است).
          </div>
        )}

        {formError && (
          <div
            role="alert"
            className="rounded-[var(--radius-md)] border border-red-900/25 bg-red-50 px-4 py-3 text-xs text-red-900"
          >
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="space-y-6 xl:col-span-8">
            <CmsFormSection
              title="اطلاعات هویتی و سمت حرفه‌ای"
              description="نام فارسی، نام لاتین، سمت در موسسه و معرفی کوتاه."
            >
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="law-name" className={LABEL_CLASS}>
                      نام و نام خانوادگی *
                    </label>
                    <input
                      id="law-name"
                      type="text"
                      disabled={isFormReadOnly}
                      value={form.fullName}
                      onChange={(e) => setForm((prev) => ({ ...prev, fullName: e.target.value }))}
                      placeholder="مثال: دکتر آرش تهرانی"
                      className={`mt-1.5 ${INPUT_CLASS}`}
                    />
                  </div>
                  <div>
                    <label htmlFor="law-en-name" className={LABEL_CLASS}>
                      نام به لاتین
                    </label>
                    <input
                      id="law-en-name"
                      type="text"
                      dir="ltr"
                      disabled={isFormReadOnly}
                      value={form.englishName}
                      onChange={(e) => {
                        const nextEn = e.target.value;
                        setForm((prev) => ({
                          ...prev,
                          englishName: nextEn,
                          slug: !prev.id && !prev.slug ? slugifyText(nextEn) : prev.slug,
                        }));
                      }}
                      placeholder="Dr. Arash Tehrani"
                      className={`mt-1.5 text-left ${INPUT_CLASS}`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="law-slug" className={LABEL_CLASS}>
                        شناسه نشانی (Slug) *
                      </label>
                      {!isFormReadOnly && (
                        <button
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              slug: slugifyText(prev.englishName || prev.fullName),
                            }))
                          }
                          className="text-[11px] text-primary hover:underline"
                        >
                          ساخت خودکار
                        </button>
                      )}
                    </div>
                    <input
                      id="law-slug"
                      type="text"
                      dir="ltr"
                      disabled={isFormReadOnly}
                      value={form.slug}
                      onChange={(e) => setForm((prev) => ({ ...prev, slug: e.target.value }))}
                      placeholder="lawyer-slug"
                      className={`mt-1.5 text-left ${INPUT_CLASS}`}
                    />
                  </div>
                  <div>
                    <label htmlFor="law-role" className={LABEL_CLASS}>
                      سمت حرفه‌ای
                    </label>
                    <input
                      id="law-role"
                      type="text"
                      disabled={isFormReadOnly}
                      value={form.roleTitle}
                      onChange={(e) => setForm((prev) => ({ ...prev, roleTitle: e.target.value }))}
                      placeholder="شریک ارشد و وکیل پایه یک"
                      className={`mt-1.5 ${INPUT_CLASS}`}
                    />
                  </div>
                  <div>
                    <label htmlFor="law-seniority" className={LABEL_CLASS}>
                      رده / عنوان ارشدیت
                    </label>
                    <input
                      id="law-seniority"
                      type="text"
                      disabled={isFormReadOnly}
                      value={form.seniorityLabel}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, seniorityLabel: e.target.value }))
                      }
                      placeholder="بیش از ۱۵ سال سابقه وکالت"
                      className={`mt-1.5 ${INPUT_CLASS}`}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="law-short-bio" className={LABEL_CLASS}>
                    معرفی کوتاه (نمایش در کارت وکیل)
                  </label>
                  <textarea
                    id="law-short-bio"
                    rows={3}
                    disabled={isFormReadOnly}
                    value={form.shortBio}
                    onChange={(e) => setForm((prev) => ({ ...prev, shortBio: e.target.value }))}
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  />
                </div>
              </div>
            </CmsFormSection>

            <CmsFormSection
              title="زندگی‌نامه حرفه‌ای کامل"
              description="متن کامل بیوگرافی وکیل برای نمایش در صفحه اختصاصی."
            >
              <PersianRichTextEditor
                key={editorKey}
                value={form.fullBioDoc}
                onChange={(nextDoc) => setForm((prev) => ({ ...prev, fullBioDoc: nextDoc }))}
                readOnly={isFormReadOnly}
                placeholder="سوابق حرفه‌ای، پرونده‌های شاخص و حوزه تمرکز تخصصی وکیل را وارد کنید..."
                onOpenMediaPicker={(onPick) =>
                  setMediaPickerMode({ kind: 'inline', onPick })
                }
              />
            </CmsFormSection>

            <CmsFormSection
              title="تحصیلات، سوابق، عضویت‌ها و زبان‌ها"
              description="هر مورد را در یک خط جداگانه وارد کنید."
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="law-edu" className={LABEL_CLASS}>
                    سوابق تحصیلی (هر خط یک مدرک)
                  </label>
                  <textarea
                    id="law-edu"
                    rows={4}
                    disabled={isFormReadOnly}
                    value={form.educationText}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, educationText: e.target.value }))
                    }
                    placeholder={'دکتری حقوق خصوصی، دانشگاه تهران\nکارشناسی ارشد حقوق تجارت بین‌الملل'}
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  />
                </div>
                <div>
                  <label htmlFor="law-exp" className={LABEL_CLASS}>
                    سوابق حرفه‌ای و اجرایی
                  </label>
                  <textarea
                    id="law-exp"
                    rows={4}
                    disabled={isFormReadOnly}
                    value={form.experienceText}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, experienceText: e.target.value }))
                    }
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  />
                </div>
                <div>
                  <label htmlFor="law-focus" className={LABEL_CLASS}>
                    محورهای تمرکز تخصصی
                  </label>
                  <textarea
                    id="law-focus"
                    rows={3}
                    disabled={isFormReadOnly}
                    value={form.focusAreasText}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, focusAreasText: e.target.value }))
                    }
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  />
                </div>
                <div>
                  <label htmlFor="law-memberships" className={LABEL_CLASS}>
                    عضویت در کانون‌ها و انجمن‌ها
                  </label>
                  <textarea
                    id="law-memberships"
                    rows={3}
                    disabled={isFormReadOnly}
                    value={form.membershipsText}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, membershipsText: e.target.value }))
                    }
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="law-langs" className={LABEL_CLASS}>
                    زبان‌های کاری (هر خط یک زبان)
                  </label>
                  <textarea
                    id="law-langs"
                    rows={2}
                    disabled={isFormReadOnly}
                    value={form.languagesText}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, languagesText: e.target.value }))
                    }
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  />
                </div>
              </div>
            </CmsFormSection>

            <CmsFormSection title="اطلاعات تماس عمومی و سئو">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="law-email" className={LABEL_CLASS}>
                    رایانامه عمومی دفتر وکیل
                  </label>
                  <input
                    id="law-email"
                    type="email"
                    dir="ltr"
                    disabled={isFormReadOnly}
                    value={form.publicEmail}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, publicEmail: e.target.value }))
                    }
                    placeholder="name@domain.ir"
                    className={`mt-1.5 text-left ${INPUT_CLASS}`}
                  />
                </div>
                <div>
                  <label htmlFor="law-phone" className={LABEL_CLASS}>
                    تلفن عمومی یا داخلی دفتر
                  </label>
                  <input
                    id="law-phone"
                    type="text"
                    dir="ltr"
                    disabled={isFormReadOnly}
                    value={form.publicPhone}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, publicPhone: e.target.value }))
                    }
                    placeholder="021-........"
                    className={`mt-1.5 text-left ${INPUT_CLASS}`}
                  />
                </div>
                <div>
                  <label htmlFor="law-seo-title" className={LABEL_CLASS}>
                    عنوان سئو (Meta Title)
                  </label>
                  <input
                    id="law-seo-title"
                    type="text"
                    disabled={isFormReadOnly}
                    value={form.seoTitle}
                    onChange={(e) => setForm((prev) => ({ ...prev, seoTitle: e.target.value }))}
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  />
                </div>
                <div>
                  <label htmlFor="law-seo-desc" className={LABEL_CLASS}>
                    توضیحات سئو (Meta Description)
                  </label>
                  <input
                    id="law-seo-desc"
                    type="text"
                    disabled={isFormReadOnly}
                    value={form.seoDescription}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, seoDescription: e.target.value }))
                    }
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  />
                </div>
              </div>
            </CmsFormSection>
          </div>

          {/* Right Sidebar */}
          <div className="space-y-6 xl:col-span-4">
            <CmsFormSection title="گردش کار انتشار و اعتبارسنجی">
              <div className="space-y-2.5">
                {!isFormReadOnly && (
                  <>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void saveLawyer('draft')}
                      className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-border-strong bg-surface px-4 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle disabled:opacity-55"
                    >
                      {saving ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      <span>ذخیره پیش‌نویس</span>
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void saveLawyer('in_review')}
                      className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-accent/50 bg-accent-soft/45 px-4 py-2 text-xs font-medium text-ink transition-colors hover:bg-accent-soft disabled:opacity-55"
                    >
                      <Send className="h-3.5 w-3.5 text-accent" />
                      <span>ارسال برای بازبینی</span>
                    </button>
                    {canPublish && (
                      <>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void saveLawyer('published')}
                          className="btn-luxe flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-primary px-4 py-2 text-xs font-semibold text-ink-inverse shadow-subtle transition-colors hover:bg-primary-hover disabled:opacity-55"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>تأیید و انتشار پروفایل</span>
                        </button>
                        {form.id && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void saveLawyer('archived')}
                            className="flex min-h-[38px] w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-border px-4 py-2 text-xs text-ink-muted transition-colors hover:bg-surface-subtle disabled:opacity-55"
                          >
                            <Archive className="h-3.5 w-3.5" />
                            <span>بایگانی پروفایل</span>
                          </button>
                        )}
                      </>
                    )}
                  </>
                )}

                <div className="mt-3 space-y-2.5 border-t border-border pt-3">
                  <label className="flex items-start gap-2 text-xs text-ink">
                    <input
                      type="checkbox"
                      disabled={!canVerifyCredentials || isFormReadOnly}
                      checked={form.verifiedCredentials}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          verifiedCredentials: e.target.checked,
                        }))
                      }
                      className="mt-0.5 h-4 w-4 accent-primary"
                    />
                    <span>
                      تأیید رسمی پروانه وکالت و مدارک (ویژه مدیر سامانه)
                      {!canVerifyCredentials && (
                        <span className="mt-0.5 block text-[11px] text-ink-soft">
                          مطابق RLS پایگاه داده، این نشان تنها توسط مدیر سامانه فعال می‌شود.
                        </span>
                      )}
                    </span>
                  </label>

                  <label className="flex items-center gap-2 text-xs text-ink">
                    <input
                      type="checkbox"
                      disabled={isFormReadOnly}
                      checked={form.featured}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, featured: e.target.checked }))
                      }
                      className="h-4 w-4 accent-primary"
                    />
                    <span>نمایش در بخش تیم وکلای برگزیده صفحه اصلی</span>
                  </label>
                </div>
              </div>
            </CmsFormSection>

            <CmsFormSection title="تصویر پرتره وکیل">
              {form.portraitPreviewUrl ? (
                <div className="space-y-3">
                  <img
                    src={form.portraitPreviewUrl}
                    alt={form.fullName || 'تصویر وکیل'}
                    className="aspect-[4/5] w-full rounded-[var(--radius-sm)] border border-border object-cover"
                  />
                  {!isFormReadOnly && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setMediaPickerMode({ kind: 'portrait' })}
                        className="flex-1 rounded-[var(--radius-sm)] border border-border-strong px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle"
                      >
                        تغییر پرتره
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            portraitMediaId: null,
                            portraitPreviewUrl: null,
                          }))
                        }
                        className="rounded-[var(--radius-sm)] border border-border px-3 py-1.5 text-xs text-red-800 transition-colors hover:bg-red-50"
                      >
                        حذف
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isFormReadOnly}
                  onClick={() => setMediaPickerMode({ kind: 'portrait' })}
                  className="flex w-full flex-col items-center justify-center gap-2 rounded-[var(--radius-md)] border border-dashed border-border-strong bg-canvas/40 py-8 text-xs text-ink-muted transition-colors hover:border-primary hover:bg-surface-subtle/40 hover:text-primary disabled:opacity-50"
                >
                  <UserRound className="h-6 w-6" aria-hidden="true" />
                  <span>انتخاب یا بارگذاری پرتره وکیل</span>
                </button>
              )}
            </CmsFormSection>

            <CmsFormSection title="حوزه‌های تخصصی وکیل">
              {practiceAreas.length === 0 ? (
                <p className={HINT_CLASS}>هنوز حوزه تخصصی ثبت نشده است.</p>
              ) : (
                <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-[var(--radius-sm)] border border-border bg-canvas/30 p-2.5">
                  {practiceAreas.map((pa) => {
                    const checked = form.selectedPracticeAreaIds.includes(pa.id);
                    return (
                      <label
                        key={pa.id}
                        className="flex cursor-pointer items-center gap-2 text-xs text-ink"
                      >
                        <input
                          type="checkbox"
                          disabled={isFormReadOnly || !canEditPracticeRelations}
                          checked={checked}
                          onChange={() =>
                            setForm((prev) => ({
                              ...prev,
                              selectedPracticeAreaIds: checked
                                ? prev.selectedPracticeAreaIds.filter((id) => id !== pa.id)
                                : [...prev.selectedPracticeAreaIds, pa.id],
                            }))
                          }
                          className="h-3.5 w-3.5 accent-primary"
                        />
                        <span>{pa.label}</span>
                      </label>
                    );
                  })}
                </div>
              )}
              {!canEditPracticeRelations && (
                <p className={HINT_CLASS}>
                  تغییر اتصال حوزه‌های تخصصی از طریق مدیر یا ویراستار انجام می‌شود.
                </p>
              )}
            </CmsFormSection>
          </div>
        </div>

        <MediaPickerModal
          open={mediaPickerMode !== null}
          client={client}
          profile={profile}
          selectedMediaId={
            mediaPickerMode?.kind === 'portrait' ? form.portraitMediaId : null
          }
          onSelect={(picked) => {
            if (mediaPickerMode?.kind === 'portrait') {
              setForm((prev) => ({
                ...prev,
                portraitMediaId: picked.id,
                portraitPreviewUrl: picked.url,
              }));
            } else if (mediaPickerMode?.kind === 'inline') {
              mediaPickerMode.onPick(picked.url, picked.altText);
            }
          }}
          onClose={() => setMediaPickerMode(null)}
        />
      </div>
    );
  }

  // ---------------- LIST VIEW ----------------
  return (
    <div className="space-y-5">
      <CmsPageHeader
        title="وکلا و تیم حقوقی"
        description={
          profile.role === 'lawyer'
            ? 'مشاهده و تکمیل پروفایل حرفه‌ای متصل به حساب شما.'
            : 'مدیریت پروفایل وکلا، سوابق تحصیلی، حوزه‌های تخصصی و تأیید رسمی مدارک.'
        }
        count={totalItems}
        countLabel="وکیل"
        actions={
          loadingRecord ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-primary">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              در حال بارگذاری پروفایل...
            </span>
          ) : undefined
        }
      />

      <CmsToolbar
        searchValue={search}
        onSearchChange={(v) => {
          setSearch(v);
          setPage(1);
        }}
        searchPlaceholder="جستجو در نام وکیل، سمت یا نشانی..."
        filters={[
          {
            label: 'فیلتر وضعیت',
            value: statusFilter,
            onChange: (v) => {
              setStatusFilter(v);
              setPage(1);
            },
            options: [
              { value: 'all', label: 'همه وضعیت‌ها' },
              { value: 'draft', label: 'پیش‌نویس' },
              { value: 'in_review', label: 'در انتظار بازبینی' },
              { value: 'published', label: 'منتشرشده' },
              { value: 'archived', label: 'بایگانی‌شده' },
            ],
          },
        ]}
        onResetFilters={() => {
          setSearch('');
          setStatusFilter('all');
          setPage(1);
        }}
        onRefresh={() => void loadLawyers()}
        loading={loading}
        primaryAction={
          canCreate ? { label: 'پروفایل وکیل جدید', onClick: openCreateForm } : undefined
        }
      />

      <CmsDataTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        loading={loading}
        error={error}
        onRetry={() => void loadLawyers()}
        emptyTitle="پروفایل وکیلی یافت نشد"
        emptyDescription={
          profile.role === 'lawyer'
            ? 'هنوز پروفایل وکیلی به حساب کاربری شما متصل نشده است.'
            : 'هنوز پروفایل وکیلی با فیلترهای فعلی ثبت نشده است.'
        }
        emptyAction={canCreate ? { label: 'ایجاد اولین پروفایل وکیل', onClick: openCreateForm } : undefined}
        renderMobileCard={(row) => {
          const editable = canProfileEditEntity(profile, 'lawyer', {
            status: row.status,
            profileId: row.profile_id,
          });
          return (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate font-bold text-ink">{row.full_name}</p>
                    {row.verified_credentials && (
                      <BadgeCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    )}
                    <DemoRecordBadge isDemo={row.is_demo} />
                  </div>
                  <p className="mt-0.5 text-xs text-ink-soft">
                    {row.role_title || 'وکیل پایه یک دادگستری'}
                  </p>
                </div>
                <StatusIndicator status={row.status} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                <span>{row.verified_credentials ? 'تأیید رسمی مدیر' : 'در انتظار تأیید'}</span>
                <span className="tabular-nums text-[11px] text-ink-soft">
                  {formatPersianDateTime(row.updated_at)}
                </span>
              </div>
              <div className="flex items-center gap-2 border-t border-border pt-2.5">
                <button
                  type="button"
                  onClick={() => void openEditForm(row.id)}
                  className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-border-strong bg-canvas/40 px-3 text-xs font-medium text-ink transition-colors hover:border-primary/40 hover:text-primary"
                >
                  {editable ? <Pencil className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  <span>{editable ? 'ویرایش' : 'مشاهده'}</span>
                </button>
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(row)}
                    aria-label={`حذف ${row.full_name}`}
                    className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-[var(--radius-sm)] border border-border text-red-700 transition-colors hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        }}
      />

      <CmsPagination
        page={page}
        pageSize={PAGE_SIZE}
        totalItems={totalItems}
        onPageChange={setPage}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="حذف پروفایل وکیل"
        message={`آیا از حذف پروفایل «${deleteTarget?.full_name ?? ''}» اطمینان دارید؟`}
        confirmLabel="حذف نهایی"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
