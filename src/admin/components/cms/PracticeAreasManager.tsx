import { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Eye,
  HelpCircle,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Save,
  Send,
  Trash2,
} from 'lucide-react';
import type { TypedSupabaseClient } from '@/lib/supabase/client';
import type { EditorialLayoutType, PublicationStatus } from '@/types/supabase';
import { toPersianDigits } from '@/lib/formatters';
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
import type { ToastTone } from './ToastRegion';

interface PracticeAreasManagerProps {
  readonly client: TypedSupabaseClient;
  readonly profile: AdminUserProfile;
  readonly onToast: (tone: ToastTone, title: string, detail?: string) => void;
  readonly onSessionExpired: () => Promise<void>;
  readonly onDataChanged?: () => void;
}

interface PracticeAreaListRow {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly english_subtitle: string;
  readonly display_order: number;
  readonly is_demo: boolean;
  readonly status: PublicationStatus;
  readonly featured: boolean;
  readonly updated_at: string;
}

interface LookupOption {
  readonly id: string;
  readonly label: string;
}

interface RelatedFaqItem {
  readonly id: string;
  readonly question: string;
  readonly status: PublicationStatus;
}

interface PracticeAreaFormState {
  id: string | null;
  title: string;
  slug: string;
  englishSubtitle: string;
  displayOrder: number;
  summary: string;
  intro: string;
  editorialLayout: EditorialLayoutType;
  scopeOfServicesText: string;
  mattersHandledText: string;
  firmApproachText: string;
  keyDeliverablesText: string;
  coverMediaId: string | null;
  coverPreviewUrl: string | null;
  selectedLawyerIds: string[];
  selectedArticleIds: string[];
  relatedFaqs: readonly RelatedFaqItem[];
  status: PublicationStatus;
  featured: boolean;
  seoTitle: string;
  seoDescription: string;
  publishedAt: string | null;
}

const PAGE_SIZE = 10;

const EDITORIAL_LAYOUT_OPTIONS: readonly {
  readonly value: EditorialLayoutType;
  readonly label: string;
}[] = [
  { value: 'split', label: 'دوستونه تحریریه (Split)' },
  { value: 'monograph', label: 'تک‌ستونه مونوگراف (Monograph)' },
  { value: 'band', label: 'بخش‌بندی نواری (Band)' },
];

function createEmptyPracticeAreaForm(): PracticeAreaFormState {
  return {
    id: null,
    title: '',
    slug: '',
    englishSubtitle: '',
    displayOrder: 0,
    summary: '',
    intro: '',
    editorialLayout: 'split',
    scopeOfServicesText: '',
    mattersHandledText: '',
    firmApproachText: '',
    keyDeliverablesText: '',
    coverMediaId: null,
    coverPreviewUrl: null,
    selectedLawyerIds: [],
    selectedArticleIds: [],
    relatedFaqs: [],
    status: 'draft',
    featured: false,
    seoTitle: '',
    seoDescription: '',
    publishedAt: null,
  };
}

export function PracticeAreasManager({
  client,
  profile,
  onToast,
  onSessionExpired,
  onDataChanged,
}: PracticeAreasManagerProps) {
  const [viewMode, setViewMode] = useState<'list' | 'form'>('list');
  const [rows, setRows] = useState<readonly PracticeAreaListRow[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [lawyers, setLawyers] = useState<readonly LookupOption[]>([]);
  const [articles, setArticles] = useState<readonly LookupOption[]>([]);

  const [form, setForm] = useState<PracticeAreaFormState>(() =>
    createEmptyPracticeAreaForm(),
  );
  const [loadingRecord, setLoadingRecord] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<PracticeAreaListRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canCreate = canProfileCreateEntity(profile, 'practice_area');
  const canPublish = canProfilePublishOrArchive(profile);
  const canDelete = canProfileDeleteEntity(profile, 'practice_area');

  const isFormReadOnly =
    form.id !== null
      ? !canProfileEditEntity(profile, 'practice_area', { status: form.status })
      : !canCreate;

  const loadLookups = useCallback(async () => {
    try {
      const [lawRes, artRes] = await Promise.all([
        client
          .from('lawyers')
          .select('id, full_name')
          .order('full_name', { ascending: true }),
        client
          .from('legal_articles')
          .select('id, title')
          .order('updated_at', { ascending: false })
          .limit(60),
      ]);
      setLawyers((lawRes.data ?? []).map((l) => ({ id: l.id, label: l.full_name })));
      setArticles((artRes.data ?? []).map((a) => ({ id: a.id, label: a.title })));
    } catch {
      // Non-fatal lookup failure
    }
  }, [client]);

  const loadPracticeAreas = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      let query = client
        .from('practice_areas')
        .select(
          'id, slug, title, english_subtitle, display_order, is_demo, status, featured, updated_at',
          { count: 'exact' },
        )
        .order('display_order', { ascending: true })
        .order('updated_at', { ascending: false })
        .range(from, to);

      if (profile.role === 'reviewer') {
        query = query.in('status', ['in_review', 'published']);
      }
      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter as PublicationStatus);
      }
      if (search.trim()) {
        const clean = search.trim().replace(/[,%]/g, '');
        query = query.or(
          `title.ilike.%${clean}%,slug.ilike.%${clean}%,english_subtitle.ilike.%${clean}%`,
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
  }, [client, onSessionExpired, page, profile.role, search, statusFilter]);

  useEffect(() => {
    void loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    void loadPracticeAreas();
  }, [loadPracticeAreas]);

  function openCreateForm() {
    setForm({
      ...createEmptyPracticeAreaForm(),
      displayOrder: totalItems + 1,
    });
    setFormError(null);
    setViewMode('form');
  }

  async function openEditForm(practiceAreaId: string) {
    setLoadingRecord(true);
    setFormError(null);
    try {
      const [paRes, lawyersRes, articlesRes, faqsRes] = await Promise.all([
        client.from('practice_areas').select('*').eq('id', practiceAreaId).single(),
        client
          .from('lawyer_practice_areas')
          .select('lawyer_id')
          .eq('practice_area_id', practiceAreaId),
        client
          .from('article_practice_areas')
          .select('article_id')
          .eq('practice_area_id', practiceAreaId),
        client
          .from('faqs')
          .select('id, question, status')
          .eq('practice_area_id', practiceAreaId)
          .order('sort_order', { ascending: true }),
      ]);

      if (paRes.error) {
        if (isSessionExpiredError(paRes.error)) {
          await onSessionExpired();
          return;
        }
        throw paRes.error;
      }

      const row = paRes.data;
      let coverUrl: string | null = null;
      if (row.cover_media_id) {
        const mediaRes = await client
          .from('media_metadata')
          .select('storage_path')
          .eq('id', row.cover_media_id)
          .maybeSingle();
        if (mediaRes.data?.storage_path) {
          coverUrl = client.storage
            .from('public-media')
            .getPublicUrl(mediaRes.data.storage_path).data.publicUrl;
        }
      }

      setForm({
        id: row.id,
        title: row.title,
        slug: row.slug,
        englishSubtitle: row.english_subtitle,
        displayOrder: row.display_order,
        summary: row.summary,
        intro: row.intro,
        editorialLayout: row.editorial_layout,
        scopeOfServicesText: stringArrayToLines(jsonToStringArray(row.scope_of_services)),
        mattersHandledText: stringArrayToLines(jsonToStringArray(row.matters_handled)),
        firmApproachText: stringArrayToLines(jsonToStringArray(row.firm_approach)),
        keyDeliverablesText: stringArrayToLines(jsonToStringArray(row.key_deliverables)),
        coverMediaId: row.cover_media_id,
        coverPreviewUrl: coverUrl,
        selectedLawyerIds: (lawyersRes.data ?? []).map((l) => l.lawyer_id),
        selectedArticleIds: (articlesRes.data ?? []).map((a) => a.article_id),
        relatedFaqs: faqsRes.data ?? [],
        status: row.status,
        featured: row.featured,
        seoTitle: row.seo_title,
        seoDescription: row.seo_description,
        publishedAt: row.published_at,
      });
      setViewMode('form');
    } catch (err) {
      onToast('error', 'خطا در بارگذاری حوزه تخصصی', mapAuthErrorToPersian(err));
    } finally {
      setLoadingRecord(false);
    }
  }

  async function savePracticeArea(targetStatus: PublicationStatus) {
    setFormError(null);
    if (isFormReadOnly) {
      setFormError('مجوز ویرایش این حوزه تخصصی در وضعیت فعلی برای نقش شما فعال نیست.');
      return;
    }
    if ((targetStatus === 'published' || targetStatus === 'archived') && !canPublish) {
      setFormError('انتشار نهایی یا بایگانی منحصراً در اختیار مدیر سامانه است.');
      return;
    }

    const title = form.title.trim();
    const slug = (form.slug.trim() || slugifyText(title)).trim();
    if (title.length < 2) {
      setFormError('عنوان حوزه تخصصی باید حداقل ۲ نویسه باشد.');
      return;
    }
    if (!isValidCmsSlug(slug)) {
      setFormError('شناسه نشانی (Slug) معتبر نیست.');
      return;
    }

    const nowIso = new Date().toISOString();
    setSaving(true);
    try {
      const basePayload = {
        title,
        slug,
        english_subtitle: form.englishSubtitle.trim(),
        display_order: Number.isFinite(form.displayOrder) ? form.displayOrder : 0,
        summary: form.summary.trim(),
        intro: form.intro.trim(),
        editorial_layout: form.editorialLayout,
        scope_of_services: linesToStringArray(form.scopeOfServicesText),
        matters_handled: linesToStringArray(form.mattersHandledText),
        firm_approach: linesToStringArray(form.firmApproachText),
        key_deliverables: linesToStringArray(form.keyDeliverablesText),
        cover_media_id: form.coverMediaId,
        status: targetStatus,
        featured: form.featured,
        seo_title: form.seoTitle.trim(),
        seo_description: form.seoDescription.trim(),
        ...(targetStatus === 'published'
          ? { published_at: form.publishedAt ?? nowIso }
          : {}),
      };

      let practiceAreaId = form.id;
      if (practiceAreaId) {
        const { error: updateErr } = await client
          .from('practice_areas')
          .update({
            ...basePayload,
            ...(targetStatus === 'published'
              ? { reviewed_by: profile.id, reviewed_at: nowIso }
              : {}),
          })
          .eq('id', practiceAreaId);
        if (updateErr) {
          if (isSessionExpiredError(updateErr)) {
            await onSessionExpired();
            return;
          }
          throw updateErr;
        }
      } else {
        const { data: inserted, error: insertErr } = await client
          .from('practice_areas')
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
        practiceAreaId = inserted.id;
      }

      // Preserve the saved row identity before syncing relations so retries update,
      // rather than duplicate, the practice area if a relation operation fails.
      setForm((prev) => ({ ...prev, id: practiceAreaId, slug }));

      // Sync lawyer_practice_areas and article_practice_areas
      const { error: deleteLawyerRelationsError } = await client
        .from('lawyer_practice_areas')
        .delete()
        .eq('practice_area_id', practiceAreaId);
      if (deleteLawyerRelationsError) throw deleteLawyerRelationsError;
      if (form.selectedLawyerIds.length > 0) {
        const { error: lpaErr } = await client.from('lawyer_practice_areas').insert(
          form.selectedLawyerIds.map((lawyerId) => ({
            lawyer_id: lawyerId,
            practice_area_id: practiceAreaId,
          })),
        );
        if (lpaErr) throw lpaErr;
      }

      const { error: deleteArticleRelationsError } = await client
        .from('article_practice_areas')
        .delete()
        .eq('practice_area_id', practiceAreaId);
      if (deleteArticleRelationsError) throw deleteArticleRelationsError;
      if (form.selectedArticleIds.length > 0) {
        const { error: apaErr } = await client.from('article_practice_areas').insert(
          form.selectedArticleIds.map((articleId) => ({
            article_id: articleId,
            practice_area_id: practiceAreaId,
          })),
        );
        if (apaErr) throw apaErr;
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
        'practice_areas',
        practiceAreaId,
        { title, status: targetStatus },
      );

      setForm((prev) => ({
        ...prev,
        id: practiceAreaId,
        slug,
        status: targetStatus,
        publishedAt:
          targetStatus === 'published' ? prev.publishedAt ?? nowIso : prev.publishedAt,
      }));

      onToast(
        'success',
        targetStatus === 'published'
          ? 'حوزه تخصصی تأیید و منتشر شد'
          : targetStatus === 'in_review'
            ? 'حوزه تخصصی برای بازبینی ارسال شد'
            : targetStatus === 'archived'
              ? 'حوزه تخصصی بایگانی شد'
              : 'پیش‌نویس حوزه تخصصی ذخیره شد',
      );
      void notifyAdminPublishTrigger({
        client,
        role: profile.role,
        targetStatus,
        entityType: 'practice_areas',
        entityId: practiceAreaId,
        reason: title,
        onToast,
      });
      onDataChanged?.();
      await loadPracticeAreas();
    } catch (err) {
      const msg = mapAuthErrorToPersian(err);
      setFormError(msg);
      onToast('error', 'ذخیره حوزه تخصصی انجام نشد', msg);
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || !canDelete) return;
    setDeleting(true);
    try {
      const { error: delErr } = await client
        .from('practice_areas')
        .delete()
        .eq('id', deleteTarget.id);
      if (delErr) {
        if (isSessionExpiredError(delErr)) {
          await onSessionExpired();
          return;
        }
        throw delErr;
      }
      await logAdminActivity(
        client,
        profile.id,
        'delete',
        'practice_areas',
        deleteTarget.id,
        { title: deleteTarget.title },
      );
      onToast('success', 'حوزه تخصصی با موفقیت حذف شد');
      setDeleteTarget(null);
      onDataChanged?.();
      await loadPracticeAreas();
    } catch (err) {
      onToast('error', 'حذف حوزه تخصصی انجام نشد', mapAuthErrorToPersian(err));
    } finally {
      setDeleting(false);
    }
  }

  const columns: readonly CmsTableColumn<PracticeAreaListRow>[] = [
    {
      key: 'order',
      header: 'ترتیب',
      className: 'w-16',
      render: (row) => (
        <span className="text-xs font-medium tabular-nums text-ink-soft">
          {toPersianDigits(row.display_order)}
        </span>
      ),
    },
    {
      key: 'title',
      header: 'عنوان حوزه تخصصی',
      render: (row) => (
        <div className="min-w-[200px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="font-medium text-ink">{row.title}</p>
            <DemoRecordBadge isDemo={row.is_demo} />
          </div>
          <p dir="ltr" className="mt-0.5 text-right text-[11px] text-ink-soft">
            /{row.slug}
            {row.english_subtitle ? ` · ${row.english_subtitle}` : ''}
          </p>
        </div>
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
        const editable = canProfileEditEntity(profile, 'practice_area', {
          status: row.status,
        });
        return (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void openEditForm(row.id)}
              title={editable ? 'ویرایش حوزه تخصصی' : 'مشاهده حوزه تخصصی'}
              aria-label={editable ? `ویرایش ${row.title}` : `مشاهده ${row.title}`}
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
                title="حذف حوزه تخصصی"
                aria-label={`حذف ${row.title}`}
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
          title={form.id ? 'ویرایش حوزه تخصصی' : 'ایجاد حوزه تخصصی جدید'}
          backAction={{
            label: 'بازگشت به فهرست حوزه‌های تخصصی',
            onClick: () => setViewMode('list'),
          }}
          statusBadge={<StatusIndicator status={form.status} />}
        />

        {isFormReadOnly && (
          <div className="rounded-[var(--radius-md)] border border-accent/40 bg-accent-soft/40 px-4 py-3 text-xs leading-6 text-ink">
            این حوزه تخصصی در حالت فقط‌خواندنی نمایش داده می‌شود (ویرایش محتوای منتشرشده یا بایگانی‌شده تنها توسط مدیر سامانه مجاز است).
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
              title="هویت و معرفی حوزه تخصصی"
              description="عنوان، نشانی وب، زیرعنوان انگلیسی و متن معرفی نمایشی."
            >
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label htmlFor="pa-title" className={LABEL_CLASS}>
                      عنوان حوزه تخصصی *
                    </label>
                    <input
                      id="pa-title"
                      type="text"
                      disabled={isFormReadOnly}
                      value={form.title}
                      onChange={(e) => {
                        const nextTitle = e.target.value;
                        setForm((prev) => ({
                          ...prev,
                          title: nextTitle,
                          slug: !prev.id && !prev.slug ? slugifyText(nextTitle) : prev.slug,
                        }));
                      }}
                      placeholder="مثال: حقوق شرکت‌ها و سرمایه‌گذاری"
                      className={`mt-1.5 ${INPUT_CLASS}`}
                    />
                  </div>
                  <div>
                    <label htmlFor="pa-order" className={LABEL_CLASS}>
                      ترتیب نمایش
                    </label>
                    <input
                      id="pa-order"
                      type="number"
                      disabled={isFormReadOnly}
                      value={form.displayOrder}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          displayOrder: Number(e.target.value) || 0,
                        }))
                      }
                      className={`mt-1.5 tabular-nums ${INPUT_CLASS}`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="pa-slug" className={LABEL_CLASS}>
                        شناسه نشانی (Slug) *
                      </label>
                      {!isFormReadOnly && (
                        <button
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({ ...prev, slug: slugifyText(prev.title) }))
                          }
                          className="text-[11px] text-primary hover:underline"
                        >
                          ساخت خودکار
                        </button>
                      )}
                    </div>
                    <input
                      id="pa-slug"
                      type="text"
                      dir="ltr"
                      disabled={isFormReadOnly}
                      value={form.slug}
                      onChange={(e) => setForm((prev) => ({ ...prev, slug: e.target.value }))}
                      placeholder="corporate-commercial-law"
                      className={`mt-1.5 text-left ${INPUT_CLASS}`}
                    />
                  </div>

                  <div>
                    <label htmlFor="pa-en-subtitle" className={LABEL_CLASS}>
                      زیرعنوان انگلیسی (اختیاری)
                    </label>
                    <input
                      id="pa-en-subtitle"
                      type="text"
                      dir="ltr"
                      disabled={isFormReadOnly}
                      value={form.englishSubtitle}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, englishSubtitle: e.target.value }))
                      }
                      placeholder="Corporate & Commercial Practice"
                      className={`mt-1.5 text-left ${INPUT_CLASS}`}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="pa-summary" className={LABEL_CLASS}>
                    خلاصه کوتاه (برای کارت‌ها و فهرست)
                  </label>
                  <textarea
                    id="pa-summary"
                    rows={2}
                    disabled={isFormReadOnly}
                    value={form.summary}
                    onChange={(e) => setForm((prev) => ({ ...prev, summary: e.target.value }))}
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  />
                </div>

                <div>
                  <label htmlFor="pa-intro" className={LABEL_CLASS}>
                    متن معرفی تفصیلی حوزه
                  </label>
                  <textarea
                    id="pa-intro"
                    rows={5}
                    disabled={isFormReadOnly}
                    value={form.intro}
                    onChange={(e) => setForm((prev) => ({ ...prev, intro: e.target.value }))}
                    placeholder="توضیح جامع خدمات، رویکرد موسسه و چارچوب حقوقی این حوزه تخصصی..."
                    className={`mt-1.5 leading-7 ${INPUT_CLASS}`}
                  />
                </div>

                <div>
                  <label htmlFor="pa-layout" className={LABEL_CLASS}>
                    الگوی چیدمان تحریریه صفحه
                  </label>
                  <select
                    id="pa-layout"
                    disabled={isFormReadOnly}
                    value={form.editorialLayout}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        editorialLayout: e.target.value as EditorialLayoutType,
                      }))
                    }
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  >
                    {EDITORIAL_LAYOUT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </CmsFormSection>

            <CmsFormSection
              title="فهرست‌های ساختاریافته خدمات و رویکرد"
              description="هر مورد را در یک خط جداگانه وارد کنید تا به‌صورت فهرست منظم در صفحه حوزه نمایش داده شود."
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="pa-scope" className={LABEL_CLASS}>
                    دامنه خدمات حقوقی (هر خط یک مورد)
                  </label>
                  <textarea
                    id="pa-scope"
                    rows={4}
                    disabled={isFormReadOnly}
                    value={form.scopeOfServicesText}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, scopeOfServicesText: e.target.value }))
                    }
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  />
                </div>
                <div>
                  <label htmlFor="pa-matters" className={LABEL_CLASS}>
                    نمونه موضوعات و پرونده‌های تحت پوشش
                  </label>
                  <textarea
                    id="pa-matters"
                    rows={4}
                    disabled={isFormReadOnly}
                    value={form.mattersHandledText}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, mattersHandledText: e.target.value }))
                    }
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  />
                </div>
                <div>
                  <label htmlFor="pa-approach" className={LABEL_CLASS}>
                    رویکرد و متدولوژی موسسه
                  </label>
                  <textarea
                    id="pa-approach"
                    rows={4}
                    disabled={isFormReadOnly}
                    value={form.firmApproachText}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, firmApproachText: e.target.value }))
                    }
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  />
                </div>
                <div>
                  <label htmlFor="pa-deliverables" className={LABEL_CLASS}>
                    خروجی‌ها و دستاوردهای کلیدی برای موکل
                  </label>
                  <textarea
                    id="pa-deliverables"
                    rows={4}
                    disabled={isFormReadOnly}
                    value={form.keyDeliverablesText}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, keyDeliverablesText: e.target.value }))
                    }
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  />
                </div>
              </div>
            </CmsFormSection>

            <CmsFormSection title="تنظیمات سئو (SEO)">
              <div className="space-y-4">
                <div>
                  <label htmlFor="pa-seo-title" className={LABEL_CLASS}>
                    عنوان سئو (Meta Title)
                  </label>
                  <input
                    id="pa-seo-title"
                    type="text"
                    disabled={isFormReadOnly}
                    value={form.seoTitle}
                    onChange={(e) => setForm((prev) => ({ ...prev, seoTitle: e.target.value }))}
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  />
                </div>
                <div>
                  <label htmlFor="pa-seo-desc" className={LABEL_CLASS}>
                    توضیحات سئو (Meta Description)
                  </label>
                  <textarea
                    id="pa-seo-desc"
                    rows={2}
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
            <CmsFormSection title="گردش کار انتشار">
              <div className="space-y-2.5">
                {!isFormReadOnly && (
                  <>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void savePracticeArea('draft')}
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
                      onClick={() => void savePracticeArea('in_review')}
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
                          onClick={() => void savePracticeArea('published')}
                          className="btn-luxe flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-primary px-4 py-2 text-xs font-semibold text-ink-inverse shadow-subtle transition-colors hover:bg-primary-hover disabled:opacity-55"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>تأیید و انتشار</span>
                        </button>
                        {form.id && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void savePracticeArea('archived')}
                            className="flex min-h-[38px] w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-border px-4 py-2 text-xs text-ink-muted transition-colors hover:bg-surface-subtle disabled:opacity-55"
                          >
                            <Archive className="h-3.5 w-3.5" />
                            <span>بایگانی حوزه</span>
                          </button>
                        )}
                      </>
                    )}
                  </>
                )}

                <label className="mt-3 flex items-center gap-2 border-t border-border pt-3 text-xs text-ink">
                  <input
                    type="checkbox"
                    disabled={isFormReadOnly}
                    checked={form.featured}
                    onChange={(e) => setForm((prev) => ({ ...prev, featured: e.target.checked }))}
                    className="h-4 w-4 accent-primary"
                  />
                  <span>نمایش به‌عنوان حوزه تخصصی شاخص</span>
                </label>
              </div>
            </CmsFormSection>

            <CmsFormSection title="تصویر شاخص حوزه تخصصی">
              {form.coverPreviewUrl ? (
                <div className="space-y-3">
                  <img
                    src={form.coverPreviewUrl}
                    alt={form.title || 'تصویر حوزه تخصصی'}
                    className="aspect-[16/10] w-full rounded-[var(--radius-sm)] border border-border object-cover"
                  />
                  {!isFormReadOnly && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setMediaPickerOpen(true)}
                        className="flex-1 rounded-[var(--radius-sm)] border border-border-strong px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle"
                      >
                        تغییر تصویر
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            coverMediaId: null,
                            coverPreviewUrl: null,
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
                  onClick={() => setMediaPickerOpen(true)}
                  className="flex w-full flex-col items-center justify-center gap-2 rounded-[var(--radius-md)] border border-dashed border-border-strong bg-canvas/40 py-7 text-xs text-ink-muted transition-colors hover:border-primary hover:bg-surface-subtle/40 hover:text-primary disabled:opacity-50"
                >
                  <ImageIcon className="h-5 w-5" aria-hidden="true" />
                  <span>انتخاب تصویر از کتابخانه رسانه</span>
                </button>
              )}
            </CmsFormSection>

            <CmsFormSection title="وکلای مرتبط و مقالات پیوندی">
              <div className="space-y-4">
                <div>
                  <p className={LABEL_CLASS}>وکلای فعال در این حوزه</p>
                  {lawyers.length === 0 ? (
                    <p className={HINT_CLASS}>هنوز وکیلی ثبت نشده است.</p>
                  ) : (
                    <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto rounded-[var(--radius-sm)] border border-border bg-canvas/30 p-2.5">
                      {lawyers.map((law) => {
                        const checked = form.selectedLawyerIds.includes(law.id);
                        return (
                          <label
                            key={law.id}
                            className="flex cursor-pointer items-center gap-2 text-xs text-ink"
                          >
                            <input
                              type="checkbox"
                              disabled={isFormReadOnly}
                              checked={checked}
                              onChange={() =>
                                setForm((prev) => ({
                                  ...prev,
                                  selectedLawyerIds: checked
                                    ? prev.selectedLawyerIds.filter((id) => id !== law.id)
                                    : [...prev.selectedLawyerIds, law.id],
                                }))
                              }
                              className="h-3.5 w-3.5 accent-primary"
                            />
                            <span>{law.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div>
                  <p className={LABEL_CLASS}>مقالات حقوقی مرتبط</p>
                  {articles.length === 0 ? (
                    <p className={HINT_CLASS}>هنوز مقاله‌ای ثبت نشده است.</p>
                  ) : (
                    <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto rounded-[var(--radius-sm)] border border-border bg-canvas/30 p-2.5">
                      {articles.map((art) => {
                        const checked = form.selectedArticleIds.includes(art.id);
                        return (
                          <label
                            key={art.id}
                            className="flex cursor-pointer items-center gap-2 text-xs text-ink"
                          >
                            <input
                              type="checkbox"
                              disabled={isFormReadOnly}
                              checked={checked}
                              onChange={() =>
                                setForm((prev) => ({
                                  ...prev,
                                  selectedArticleIds: checked
                                    ? prev.selectedArticleIds.filter((id) => id !== art.id)
                                    : [...prev.selectedArticleIds, art.id],
                                }))
                              }
                              className="h-3.5 w-3.5 accent-primary"
                            />
                            <span className="line-clamp-1">{art.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                {form.id && (
                  <div className="border-t border-border pt-3">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-ink">
                      <HelpCircle className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                      <span>
                        سوالات متداول متصل ({toPersianDigits(form.relatedFaqs.length)})
                      </span>
                    </div>
                    {form.relatedFaqs.length === 0 ? (
                      <p className={HINT_CLASS}>
                        برای اتصال پرسش و پاسخ، از بخش «صفحات سایت ← سوالات متداول» حوزه تخصصی را انتخاب کنید.
                      </p>
                    ) : (
                      <ul className="mt-2 space-y-1.5">
                        {form.relatedFaqs.map((faq) => (
                          <li
                            key={faq.id}
                            className="rounded-[var(--radius-sm)] border border-border bg-canvas/40 px-2.5 py-2 text-[11px] text-ink-muted"
                          >
                            {faq.question}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            </CmsFormSection>
          </div>
        </div>

        <MediaPickerModal
          open={mediaPickerOpen}
          client={client}
          profile={profile}
          selectedMediaId={form.coverMediaId}
          onSelect={(picked) => {
            setForm((prev) => ({
              ...prev,
              coverMediaId: picked.id,
              coverPreviewUrl: picked.url,
            }));
          }}
          onClose={() => setMediaPickerOpen(false)}
        />
      </div>
    );
  }

  // ---------------- LIST VIEW ----------------
  return (
    <div className="space-y-5">
      <CmsPageHeader
        title="حوزه‌های تخصصی"
        description="تعریف خدمات حقوقی، چیدمان معرفی، اتصال وکلا و مقالات مرتبط در هر حوزه تخصصی."
        count={totalItems}
        countLabel="حوزه"
        actions={
          loadingRecord ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-primary">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              در حال بارگذاری اطلاعات...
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
        searchPlaceholder="جستجو در عنوان یا نشانی حوزه تخصصی..."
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
        onRefresh={() => void loadPracticeAreas()}
        loading={loading}
        primaryAction={
          canCreate ? { label: 'حوزه تخصصی جدید', onClick: openCreateForm } : undefined
        }
      />

      <CmsDataTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        loading={loading}
        error={error}
        onRetry={() => void loadPracticeAreas()}
        emptyTitle="حوزه تخصصی یافت نشد"
        emptyDescription="هنوز حوزه‌ای با فیلترهای فعلی ثبت نشده است."
        emptyAction={canCreate ? { label: 'ثبت اولین حوزه تخصصی', onClick: openCreateForm } : undefined}
        renderMobileCard={(row) => {
          const editable = canProfileEditEntity(profile, 'practice_area', {
            status: row.status,
          });
          return (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="rounded-[var(--radius-sm)] border border-border bg-canvas px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-ink-soft">
                      #{toPersianDigits(row.display_order)}
                    </span>
                    <p className="truncate font-bold text-ink">{row.title}</p>
                    <DemoRecordBadge isDemo={row.is_demo} />
                  </div>
                  <p dir="ltr" className="mt-0.5 truncate text-right text-[11px] text-ink-soft">
                    /{row.slug}
                    {row.english_subtitle ? ` · ${row.english_subtitle}` : ''}
                  </p>
                </div>
                <StatusIndicator status={row.status} />
              </div>
              <p className="tabular-nums text-[11px] text-ink-soft">
                آخرین ویرایش: {formatPersianDateTime(row.updated_at)}
              </p>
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
                    aria-label={`حذف ${row.title}`}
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
        title="حذف حوزه تخصصی"
        message={`آیا از حذف حوزه «${deleteTarget?.title ?? ''}» اطمینان دارید؟ پیوند وکلا و مقالات با این حوزه نیز حذف می‌شود.`}
        confirmLabel="حذف نهایی"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
