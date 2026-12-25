import { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Eye,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Save,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type { TypedSupabaseClient } from '@/lib/supabase/client';
import type { PublicationStatus } from '@/types/supabase';
import {
  EMPTY_TIPTAP_DOC,
  estimateReadingMinutesFromTiptap,
  normalizeTiptapDoc,
  tiptapDocToJson,
  type TiptapDoc,
} from '@/lib/richText';
import { formatPersianDateTime, isSessionExpiredError, mapAuthErrorToPersian } from '../../authUtils';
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
import { buildLawyerOwnershipFilter } from '../../dashboardData';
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
import { RichTextPreview } from './RichTextPreview';
import type { ToastTone } from './ToastRegion';

interface ArticlesManagerProps {
  readonly client: TypedSupabaseClient;
  readonly profile: AdminUserProfile;
  readonly onToast: (tone: ToastTone, title: string, detail?: string) => void;
  readonly onSessionExpired: () => Promise<void>;
  readonly onDataChanged?: () => void;
}

interface ArticleListRow {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly status: PublicationStatus;
  readonly primary_category_id: string | null;
  readonly author_lawyer_id: string | null;
  readonly created_by: string | null;
  readonly is_demo: boolean;
  readonly featured: boolean;
  readonly updated_at: string;
  readonly published_at: string | null;
}

interface LookupOption {
  readonly id: string;
  readonly label: string;
}

interface ArticleFormState {
  id: string | null;
  title: string;
  slug: string;
  subtitle: string;
  excerpt: string;
  bodyDoc: TiptapDoc;
  keyTakeawaysText: string;
  legalDisclaimer: string;
  primaryCategoryId: string;
  authorLawyerId: string;
  coverMediaId: string | null;
  coverPreviewUrl: string | null;
  selectedTagIds: string[];
  selectedPracticeAreaIds: string[];
  status: PublicationStatus;
  featured: boolean;
  seoTitle: string;
  seoDescription: string;
  createdBy: string | null;
  publishedAt: string | null;
}

const PAGE_SIZE = 10;

function createEmptyArticleForm(profile: AdminUserProfile): ArticleFormState {
  return {
    id: null,
    title: '',
    slug: '',
    subtitle: '',
    excerpt: '',
    bodyDoc: EMPTY_TIPTAP_DOC,
    keyTakeawaysText: '',
    legalDisclaimer: '',
    primaryCategoryId: '',
    authorLawyerId: profile.role === 'lawyer' && profile.lawyerId ? profile.lawyerId : '',
    coverMediaId: null,
    coverPreviewUrl: null,
    selectedTagIds: [],
    selectedPracticeAreaIds: [],
    status: 'draft',
    featured: false,
    seoTitle: '',
    seoDescription: '',
    createdBy: profile.id,
    publishedAt: null,
  };
}

export function ArticlesManager({
  client,
  profile,
  onToast,
  onSessionExpired,
  onDataChanged,
}: ArticlesManagerProps) {
  const [viewMode, setViewMode] = useState<'list' | 'form'>('list');
  const [rows, setRows] = useState<readonly ArticleListRow[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [categories, setCategories] = useState<readonly LookupOption[]>([]);
  const [tags, setTags] = useState<readonly LookupOption[]>([]);
  const [lawyers, setLawyers] = useState<readonly LookupOption[]>([]);
  const [practiceAreas, setPracticeAreas] = useState<readonly LookupOption[]>([]);

  const [form, setForm] = useState<ArticleFormState>(() => createEmptyArticleForm(profile));
  const [editorKey, setEditorKey] = useState(0);
  const [loadingRecord, setLoadingRecord] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const [mediaPickerMode, setMediaPickerMode] = useState<
    null | { readonly kind: 'cover' } | { readonly kind: 'inline'; readonly onPick: (url: string, alt: string) => void }
  >(null);

  const [deleteTarget, setDeleteTarget] = useState<ArticleListRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canCreate = canProfileCreateEntity(profile, 'article');
  const canPublish = canProfilePublishOrArchive(profile);
  const canDelete = canProfileDeleteEntity(profile, 'article');

  const isFormReadOnly =
    form.id !== null
      ? !canProfileEditEntity(profile, 'article', {
          status: form.status,
          createdBy: form.createdBy,
          authorLawyerId: form.authorLawyerId || null,
        })
      : !canCreate;

  const loadLookups = useCallback(async () => {
    try {
      const [catRes, tagRes, lawyerRes, paRes] = await Promise.all([
        client
          .from('categories')
          .select('id, name')
          .in('scope', ['article', 'shared'])
          .order('sort_order', { ascending: true }),
        client.from('tags').select('id, name').order('name', { ascending: true }),
        client.from('lawyers').select('id, full_name').order('full_name', { ascending: true }),
        client
          .from('practice_areas')
          .select('id, title')
          .order('display_order', { ascending: true }),
      ]);

      setCategories((catRes.data ?? []).map((c) => ({ id: c.id, label: c.name })));
      setTags((tagRes.data ?? []).map((t) => ({ id: t.id, label: t.name })));
      setLawyers((lawyerRes.data ?? []).map((l) => ({ id: l.id, label: l.full_name })));
      setPracticeAreas((paRes.data ?? []).map((p) => ({ id: p.id, label: p.title })));
    } catch {
      // Non-fatal lookup failure; list still operates.
    }
  }, [client]);

  const loadArticles = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      let query = client
        .from('legal_articles')
        .select(
          'id, slug, title, status, is_demo, primary_category_id, author_lawyer_id, created_by, featured, updated_at, published_at',
          { count: 'exact' },
        )
        .order('updated_at', { ascending: false })
        .range(from, to);

      if (profile.role === 'lawyer') {
        query = query.or(
          buildLawyerOwnershipFilter(profile.id, profile.lawyerId, 'author_lawyer_id'),
        );
      } else if (profile.role === 'reviewer') {
        query = query.in('status', ['in_review', 'published']);
      }

      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter as PublicationStatus);
      }
      if (categoryFilter !== 'all') {
        query = query.eq('primary_category_id', categoryFilter);
      }
      if (search.trim()) {
        const clean = search.trim().replace(/[,%]/g, '');
        query = query.or(`title.ilike.%${clean}%,slug.ilike.%${clean}%`);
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
  }, [categoryFilter, client, onSessionExpired, page, profile.id, profile.lawyerId, profile.role, search, statusFilter]);

  useEffect(() => {
    void loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    void loadArticles();
  }, [loadArticles]);

  function openCreateForm() {
    setForm(createEmptyArticleForm(profile));
    setFormError(null);
    setEditorKey((k) => k + 1);
    setViewMode('form');
  }

  async function openEditForm(articleId: string) {
    setLoadingRecord(true);
    setFormError(null);
    try {
      const [articleRes, tagsRes, paRes] = await Promise.all([
        client.from('legal_articles').select('*').eq('id', articleId).single(),
        client.from('article_tags').select('tag_id').eq('article_id', articleId),
        client
          .from('article_practice_areas')
          .select('practice_area_id')
          .eq('article_id', articleId),
      ]);

      if (articleRes.error) {
        if (isSessionExpiredError(articleRes.error)) {
          await onSessionExpired();
          return;
        }
        throw articleRes.error;
      }

      const row = articleRes.data;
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
        subtitle: row.subtitle ?? '',
        excerpt: row.excerpt ?? '',
        bodyDoc: normalizeTiptapDoc(row.body_json),
        keyTakeawaysText: stringArrayToLines(jsonToStringArray(row.key_takeaways)),
        legalDisclaimer: row.legal_disclaimer ?? '',
        primaryCategoryId: row.primary_category_id ?? '',
        authorLawyerId: row.author_lawyer_id ?? '',
        coverMediaId: row.cover_media_id,
        coverPreviewUrl: coverUrl,
        selectedTagIds: (tagsRes.data ?? []).map((t) => t.tag_id),
        selectedPracticeAreaIds: (paRes.data ?? []).map((p) => p.practice_area_id),
        status: row.status,
        featured: row.featured,
        seoTitle: row.seo_title ?? '',
        seoDescription: row.seo_description ?? '',
        createdBy: row.created_by,
        publishedAt: row.published_at,
      });
      setEditorKey((k) => k + 1);
      setViewMode('form');
    } catch (err) {
      onToast('error', 'خطا در بارگذاری مقاله', mapAuthErrorToPersian(err));
    } finally {
      setLoadingRecord(false);
    }
  }

  async function saveArticle(targetStatus: PublicationStatus) {
    setFormError(null);
    if (isFormReadOnly) {
      setFormError('مجوز ویرایش این مقاله در وضعیت فعلی برای نقش شما فعال نیست.');
      return;
    }
    if ((targetStatus === 'published' || targetStatus === 'archived') && !canPublish) {
      setFormError('انتشار نهایی یا بایگانی مقاله منحصراً در اختیار مدیر سامانه است.');
      return;
    }

    const title = form.title.trim();
    const slug = (form.slug.trim() || slugifyText(title)).trim();
    if (title.length < 3) {
      setFormError('عنوان مقاله باید حداقل ۳ نویسه باشد.');
      return;
    }
    if (!isValidCmsSlug(slug)) {
      setFormError('شناسه نشانی (Slug) معتبر نیست. فقط حروف، اعداد و خط تیره مجاز است.');
      return;
    }

    const readingMinutes = estimateReadingMinutesFromTiptap(form.bodyDoc);
    const nowIso = new Date().toISOString();
    const enforcedAuthorLawyerId =
      profile.role === 'lawyer'
        ? profile.lawyerId
        : form.authorLawyerId || null;

    setSaving(true);
    try {
      const basePayload = {
        title,
        slug,
        subtitle: form.subtitle.trim(),
        excerpt: form.excerpt.trim(),
        body_json: tiptapDocToJson(form.bodyDoc),
        key_takeaways: linesToStringArray(form.keyTakeawaysText),
        legal_disclaimer: form.legalDisclaimer.trim(),
        reading_minutes: readingMinutes,
        primary_category_id: form.primaryCategoryId || null,
        author_lawyer_id: enforcedAuthorLawyerId,
        cover_media_id: form.coverMediaId,
        status: targetStatus,
        featured: form.featured,
        seo_title: form.seoTitle.trim(),
        seo_description: form.seoDescription.trim(),
        ...(targetStatus === 'published'
          ? { published_at: form.publishedAt ?? nowIso }
          : {}),
      };

      let articleId = form.id;
      if (articleId) {
        const { error: updateError } = await client
          .from('legal_articles')
          .update({
            ...basePayload,
            ...(targetStatus === 'published'
              ? { reviewed_by: profile.id, reviewed_at: nowIso }
              : {}),
          })
          .eq('id', articleId);
        if (updateError) {
          if (isSessionExpiredError(updateError)) {
            await onSessionExpired();
            return;
          }
          throw updateError;
        }
      } else {
        const { data: inserted, error: insertError } = await client
          .from('legal_articles')
          .insert({
            ...basePayload,
            is_demo: false,
            created_by: profile.id,
          })
          .select('id')
          .single();
        if (insertError) {
          if (isSessionExpiredError(insertError)) {
            await onSessionExpired();
            return;
          }
          throw insertError;
        }
        articleId = inserted.id;
      }

      // Keep the persisted article identifiable if a later relation sync fails.
      // A retry must update the saved row rather than attempt a duplicate insert.
      setForm((prev) => ({ ...prev, id: articleId, slug }));

      // Sync article_tags. Do not silently continue if stale relations cannot be removed.
      const { error: deleteTagsError } = await client
        .from('article_tags')
        .delete()
        .eq('article_id', articleId);
      if (deleteTagsError) throw deleteTagsError;
      if (form.selectedTagIds.length > 0) {
        const { error: tagErr } = await client.from('article_tags').insert(
          form.selectedTagIds.map((tagId) => ({ article_id: articleId, tag_id: tagId })),
        );
        if (tagErr) throw tagErr;
      }

      // Sync article_practice_areas (admin & editor only per Migration 005 RLS)
      if (profile.role === 'admin' || profile.role === 'editor') {
        const { error: deletePracticeAreasError } = await client
          .from('article_practice_areas')
          .delete()
          .eq('article_id', articleId);
        if (deletePracticeAreasError) throw deletePracticeAreasError;
        if (form.selectedPracticeAreaIds.length > 0) {
          const { error: paErr } = await client.from('article_practice_areas').insert(
            form.selectedPracticeAreaIds.map((paId) => ({
              article_id: articleId,
              practice_area_id: paId,
            })),
          );
          if (paErr) throw paErr;
        }
      }

      const actionName =
        targetStatus === 'published'
          ? 'publish'
          : targetStatus === 'archived'
            ? 'archive'
            : targetStatus === 'in_review'
              ? 'submit_review'
              : form.id
                ? 'update'
                : 'create';

      await logAdminActivity(client, profile.id, actionName, 'legal_articles', articleId, {
        title,
        status: targetStatus,
      });

      setForm((prev) => ({
        ...prev,
        id: articleId,
        slug,
        status: targetStatus,
        publishedAt: targetStatus === 'published' ? prev.publishedAt ?? nowIso : prev.publishedAt,
      }));

      onToast(
        'success',
        targetStatus === 'published'
          ? 'مقاله تأیید و منتشر شد'
          : targetStatus === 'in_review'
            ? 'مقاله برای بازبینی ارسال شد'
            : targetStatus === 'archived'
              ? 'مقاله بایگانی شد'
              : 'پیش‌نویس مقاله با موفقیت ذخیره شد',
      );
      void notifyAdminPublishTrigger({
        client,
        role: profile.role,
        targetStatus,
        entityType: 'legal_articles',
        entityId: articleId,
        reason: title,
        onToast,
      });
      onDataChanged?.();
      await loadArticles();
    } catch (err) {
      const msg = mapAuthErrorToPersian(err);
      setFormError(msg);
      onToast('error', 'ذخیره مقاله انجام نشد', msg);
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || !canDelete) return;
    setDeleting(true);
    try {
      const { error: delErr } = await client
        .from('legal_articles')
        .delete()
        .eq('id', deleteTarget.id);
      if (delErr) {
        if (isSessionExpiredError(delErr)) {
          await onSessionExpired();
          return;
        }
        throw delErr;
      }
      await logAdminActivity(client, profile.id, 'delete', 'legal_articles', deleteTarget.id, {
        title: deleteTarget.title,
      });
      onToast('success', 'مقاله با موفقیت حذف شد');
      setDeleteTarget(null);
      onDataChanged?.();
      await loadArticles();
    } catch (err) {
      onToast('error', 'حذف مقاله انجام نشد', mapAuthErrorToPersian(err));
    } finally {
      setDeleting(false);
    }
  }

  const categoryNameById = new Map(categories.map((c) => [c.id, c.label]));
  const lawyerNameById = new Map(lawyers.map((l) => [l.id, l.label]));

  const columns: readonly CmsTableColumn<ArticleListRow>[] = [
    {
      key: 'title',
      header: 'عنوان مقاله',
      render: (row) => (
        <div className="min-w-[200px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="font-medium text-ink">{row.title}</p>
            <DemoRecordBadge isDemo={row.is_demo} />
          </div>
          <p dir="ltr" className="mt-0.5 text-right text-[11px] text-ink-soft">
            /{row.slug}
          </p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'دسته‌بندی / نویسنده',
      render: (row) => (
        <div className="text-xs text-ink-muted">
          <p>{row.primary_category_id ? categoryNameById.get(row.primary_category_id) ?? '—' : 'بدون دسته'}</p>
          <p className="mt-0.5 text-[11px] text-ink-soft">
            {row.author_lawyer_id ? lawyerNameById.get(row.author_lawyer_id) ?? '—' : 'تحریریه موسسه'}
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
      className: 'w-32',
      render: (row) => {
        const editable = canProfileEditEntity(profile, 'article', {
          status: row.status,
          createdBy: row.created_by,
          authorLawyerId: row.author_lawyer_id,
        });
        return (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void openEditForm(row.id)}
              title={editable ? 'ویرایش مقاله' : 'مشاهده مقاله'}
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
                title="حذف مقاله"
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
          title={form.id ? 'ویرایش مقاله حقوقی' : 'ایجاد مقاله حقوقی جدید'}
          backAction={{
            label: 'بازگشت به فهرست مقالات حقوقی',
            onClick: () => setViewMode('list'),
          }}
          statusBadge={<StatusIndicator status={form.status} />}
          actions={
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-border-strong bg-surface px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>پیش‌نمایش مقاله</span>
            </button>
          }
        />

        {isFormReadOnly && (
          <div className="rounded-[var(--radius-md)] border border-accent/40 bg-accent-soft/40 px-4 py-3 text-xs leading-6 text-ink">
            این مقاله در حالت فقط‌خواندنی نمایش داده می‌شود (مطابق سیاست‌های امنیتی نقش شما، ویرایش مقالات منتشرشده یا بایگانی‌شده تنها توسط مدیر سامانه مجاز است).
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
          {/* Main Editorial Column */}
          <div className="space-y-6 xl:col-span-8">
            <CmsFormSection
              title="مشخصات اصلی مقاله"
              description="عنوان، نشانی وب (Slug)، زیرعنوان و چکیده کوتاه برای نمایش در فهرست مقالات."
            >
              <div className="space-y-4">
                <div>
                  <label htmlFor="art-title" className={LABEL_CLASS}>
                    عنوان مقاله *
                  </label>
                  <input
                    id="art-title"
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
                    placeholder="مثال: مسئولیت مدیران در شرکت‌های سهامی خاص"
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="art-slug" className={LABEL_CLASS}>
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
                          ساخت خودکار از عنوان
                        </button>
                      )}
                    </div>
                    <input
                      id="art-slug"
                      type="text"
                      dir="ltr"
                      disabled={isFormReadOnly}
                      value={form.slug}
                      onChange={(e) => setForm((prev) => ({ ...prev, slug: e.target.value }))}
                      placeholder="directors-liability-iran"
                      className={`mt-1.5 text-left ${INPUT_CLASS}`}
                    />
                  </div>

                  <div>
                    <label htmlFor="art-subtitle" className={LABEL_CLASS}>
                      زیرعنوان (اختیاری)
                    </label>
                    <input
                      id="art-subtitle"
                      type="text"
                      disabled={isFormReadOnly}
                      value={form.subtitle}
                      onChange={(e) => setForm((prev) => ({ ...prev, subtitle: e.target.value }))}
                      placeholder="تحلیل تطبیقی قانون تجارت"
                      className={`mt-1.5 ${INPUT_CLASS}`}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="art-excerpt" className={LABEL_CLASS}>
                    چکیده مقاله
                  </label>
                  <textarea
                    id="art-excerpt"
                    rows={3}
                    disabled={isFormReadOnly}
                    value={form.excerpt}
                    onChange={(e) => setForm((prev) => ({ ...prev, excerpt: e.target.value }))}
                    placeholder="خلاصه‌ای کوتاه و روشن در ۲ تا ۳ سطر برای کارت مقاله و موتورهای جستجو..."
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  />
                </div>
              </div>
            </CmsFormSection>

            <CmsFormSection
              title="متن کامل مقاله (ویرایشگر فارسی)"
              description="از ابزارهای تیتر، فهرست، نقل‌قول، جدول، پیوند و تصویر استفاده کنید. سند به‌صورت JSON امن در Supabase ذخیره می‌شود."
            >
              <PersianRichTextEditor
                key={editorKey}
                value={form.bodyDoc}
                onChange={(nextDoc) => setForm((prev) => ({ ...prev, bodyDoc: nextDoc }))}
                readOnly={isFormReadOnly}
                onOpenMediaPicker={(onPick) =>
                  setMediaPickerMode({ kind: 'inline', onPick })
                }
              />
            </CmsFormSection>

            <CmsFormSection
              title="نکات کلیدی و سلب مسئولیت حقوقی"
              description="هر نکته کلیدی را در یک خط جداگانه وارد کنید."
            >
              <div className="space-y-4">
                <div>
                  <label htmlFor="art-takeaways" className={LABEL_CLASS}>
                    نکات کلیدی مقاله (هر خط یک مورد)
                  </label>
                  <textarea
                    id="art-takeaways"
                    rows={4}
                    disabled={isFormReadOnly}
                    value={form.keyTakeawaysText}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, keyTakeawaysText: e.target.value }))
                    }
                    placeholder={'الزام ثبت صورت‌جلسه در اداره ثبت شرکت‌ها\nمسئولیت تضامنی در برابر اشخاص ثالث'}
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  />
                </div>

                <div>
                  <label htmlFor="art-disclaimer" className={LABEL_CLASS}>
                    توضیح حقوقی اختصاصی (اختیاری)
                  </label>
                  <textarea
                    id="art-disclaimer"
                    rows={2}
                    disabled={isFormReadOnly}
                    value={form.legalDisclaimer}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, legalDisclaimer: e.target.value }))
                    }
                    placeholder="در صورت خالی بودن، متن سلب مسئولیت از بخش «تنظیمات سایت» نمایش داده می‌شود."
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  />
                </div>
              </div>
            </CmsFormSection>

            <CmsFormSection
              title="تنظیمات سئو (SEO)"
              description="در صورت خالی ماندن، عنوان و چکیده مقاله به‌صورت خودکار استفاده می‌شود."
            >
              <div className="space-y-4">
                <div>
                  <label htmlFor="art-seo-title" className={LABEL_CLASS}>
                    عنوان سئو (Meta Title)
                  </label>
                  <input
                    id="art-seo-title"
                    type="text"
                    disabled={isFormReadOnly}
                    value={form.seoTitle}
                    onChange={(e) => setForm((prev) => ({ ...prev, seoTitle: e.target.value }))}
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  />
                </div>
                <div>
                  <label htmlFor="art-seo-desc" className={LABEL_CLASS}>
                    توضیحات سئو (Meta Description)
                  </label>
                  <textarea
                    id="art-seo-desc"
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

          {/* Sidebar Metadata & Workflow Actions */}
          <div className="space-y-6 xl:col-span-4">
            <CmsFormSection
              title="گردش کار انتشار"
              description={
                canPublish
                  ? 'شما به‌عنوان مدیر سامانه می‌توانید پیش‌نویس ذخیره، تأیید، منتشر یا بایگانی کنید.'
                  : 'پیش‌نویس خود را ذخیره کنید و پس از تکمیل، برای بازبینی و انتشار نهایی ارسال نمایید.'
              }
            >
              <div className="space-y-2.5">
                {!isFormReadOnly && (
                  <>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void saveArticle('draft')}
                      className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-border-strong bg-surface px-4 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle disabled:opacity-55"
                    >
                      {saving ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      <span>ذخیره به‌عنوان پیش‌نویس</span>
                    </button>

                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void saveArticle('in_review')}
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
                          onClick={() => void saveArticle('published')}
                          className="btn-luxe flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-primary px-4 py-2 text-xs font-semibold text-ink-inverse shadow-subtle transition-colors hover:bg-primary-hover disabled:opacity-55"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>تأیید و انتشار مقاله</span>
                        </button>

                        {form.id && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void saveArticle('archived')}
                            className="flex min-h-[38px] w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-border px-4 py-2 text-xs text-ink-muted transition-colors hover:bg-surface-subtle disabled:opacity-55"
                          >
                            <Archive className="h-3.5 w-3.5" />
                            <span>بایگانی مقاله</span>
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
                  <span>نمایش در بخش مقالات برگزیده صفحه اصلی</span>
                </label>
              </div>
            </CmsFormSection>

            <CmsFormSection title="تصویر شاخص (کاور مقاله)">
              {form.coverPreviewUrl ? (
                <div className="space-y-3">
                  <img
                    src={form.coverPreviewUrl}
                    alt={form.title || 'تصویر شاخص مقاله'}
                    className="aspect-[16/10] w-full rounded-[var(--radius-sm)] border border-border object-cover"
                  />
                  {!isFormReadOnly && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setMediaPickerMode({ kind: 'cover' })}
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
                  onClick={() => setMediaPickerMode({ kind: 'cover' })}
                  className="flex w-full flex-col items-center justify-center gap-2 rounded-[var(--radius-md)] border border-dashed border-border-strong bg-canvas/40 py-8 text-xs text-ink-muted transition-colors hover:border-primary hover:bg-surface-subtle/40 hover:text-primary disabled:opacity-50"
                >
                  <ImageIcon className="h-5 w-5" aria-hidden="true" />
                  <span>انتخاب یا بارگذاری تصویر شاخص</span>
                </button>
              )}
            </CmsFormSection>

            <CmsFormSection title="دسته‌بندی، نویسنده و پیوندها">
              <div className="space-y-4">
                <div>
                  <label htmlFor="art-category" className={LABEL_CLASS}>
                    دسته‌بندی اصلی
                  </label>
                  <select
                    id="art-category"
                    disabled={isFormReadOnly}
                    value={form.primaryCategoryId}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, primaryCategoryId: e.target.value }))
                    }
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  >
                    <option value="">بدون دسته‌بندی</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="art-author" className={LABEL_CLASS}>
                    نویسنده (وکیل)
                  </label>
                  <select
                    id="art-author"
                    disabled={isFormReadOnly || profile.role === 'lawyer'}
                    value={form.authorLawyerId}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, authorLawyerId: e.target.value }))
                    }
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  >
                    <option value="">تحریریه موسسه</option>
                    {lawyers.map((law) => (
                      <option key={law.id} value={law.id}>
                        {law.label}
                      </option>
                    ))}
                  </select>
                  {profile.role === 'lawyer' && (
                    <p className={HINT_CLASS}>
                      مقالات ثبت‌شده توسط وکیل به‌طور خودکار به پروفایل شما متصل می‌شوند.
                    </p>
                  )}
                </div>

                <div>
                  <p className={LABEL_CLASS}>برچسب‌ها (Tags)</p>
                  {tags.length === 0 ? (
                    <p className={HINT_CLASS}>هنوز برچسبی در بخش برچسب‌ها تعریف نشده است.</p>
                  ) : (
                    <div className="mt-2 max-h-36 space-y-1.5 overflow-y-auto rounded-[var(--radius-sm)] border border-border bg-canvas/30 p-2.5">
                      {tags.map((tag) => {
                        const checked = form.selectedTagIds.includes(tag.id);
                        return (
                          <label
                            key={tag.id}
                            className="flex cursor-pointer items-center gap-2 text-xs text-ink"
                          >
                            <input
                              type="checkbox"
                              disabled={isFormReadOnly}
                              checked={checked}
                              onChange={() =>
                                setForm((prev) => ({
                                  ...prev,
                                  selectedTagIds: checked
                                    ? prev.selectedTagIds.filter((id) => id !== tag.id)
                                    : [...prev.selectedTagIds, tag.id],
                                }))
                              }
                              className="h-3.5 w-3.5 accent-primary"
                            />
                            <span>{tag.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                {(profile.role === 'admin' || profile.role === 'editor') && (
                  <div>
                    <p className={LABEL_CLASS}>حوزه‌های تخصصی مرتبط</p>
                    {practiceAreas.length === 0 ? (
                      <p className={HINT_CLASS}>حوزه تخصصی ثبت نشده است.</p>
                    ) : (
                      <div className="mt-2 max-h-36 space-y-1.5 overflow-y-auto rounded-[var(--radius-sm)] border border-border bg-canvas/30 p-2.5">
                        {practiceAreas.map((pa) => {
                          const checked = form.selectedPracticeAreaIds.includes(pa.id);
                          return (
                            <label
                              key={pa.id}
                              className="flex cursor-pointer items-center gap-2 text-xs text-ink"
                            >
                              <input
                                type="checkbox"
                                disabled={isFormReadOnly}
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
                  </div>
                )}
              </div>
            </CmsFormSection>
          </div>
        </div>

        {/* Safe In-Admin Article Preview Modal */}
        {previewOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              aria-hidden="true"
              onClick={() => setPreviewOpen(false)}
              className="fixed inset-0 bg-ink/60 backdrop-blur-[1px]"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="پیش‌نمایش مقاله حقوقی"
              className="admin-modal-enter relative z-10 flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-[var(--radius-md)] border border-border bg-canvas shadow-elevated"
            >
              <div className="flex items-center justify-between border-b border-border bg-surface px-6 py-4">
                <div>
                  <p className="text-[11px] font-medium text-accent">پیش‌نمایش ایمن ساختاریافته</p>
                  <h2 className="text-base font-bold text-ink">{form.title || 'بدون عنوان'}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  aria-label="بستن پیش‌نمایش"
                  className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] text-ink-soft transition-colors hover:bg-surface-subtle hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <article className="flex-1 overflow-y-auto px-6 py-6 sm:px-10">
                {form.coverPreviewUrl && (
                  <img
                    src={form.coverPreviewUrl}
                    alt={form.title}
                    className="mb-6 aspect-[16/9] w-full rounded-[var(--radius-md)] border border-border object-cover"
                  />
                )}
                <h1 className="text-2xl font-bold text-ink">{form.title || 'بدون عنوان'}</h1>
                {form.subtitle && (
                  <p className="mt-2 text-sm text-primary">{form.subtitle}</p>
                )}
                {form.excerpt && (
                  <p className="mt-4 rounded-[var(--radius-sm)] border border-border bg-surface px-5 py-4 text-sm leading-8 text-ink-muted">
                    {form.excerpt}
                  </p>
                )}
                <div className="mt-6">
                  <RichTextPreview doc={form.bodyDoc} />
                </div>
                {form.legalDisclaimer && (
                  <aside className="mt-8 rounded-[var(--radius-sm)] border border-border-strong bg-surface p-4 text-xs leading-6 text-ink-muted">
                    {form.legalDisclaimer}
                  </aside>
                )}
              </article>
            </div>
          </div>
        )}

        <MediaPickerModal
          open={mediaPickerMode !== null}
          client={client}
          profile={profile}
          selectedMediaId={mediaPickerMode?.kind === 'cover' ? form.coverMediaId : null}
          onSelect={(picked) => {
            if (mediaPickerMode?.kind === 'cover') {
              setForm((prev) => ({
                ...prev,
                coverMediaId: picked.id,
                coverPreviewUrl: picked.url,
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
        title="مدیریت مقالات حقوقی"
        description="نگارش، ویرایش، ارسال برای بازبینی و مدیریت انتشار مقالات تخصصی در Supabase."
        count={totalItems}
        countLabel="مقاله"
        actions={
          loadingRecord ? (
            <span className="inline-flex items-center gap-2 text-xs text-primary">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              در حال باز کردن مقاله...
            </span>
          ) : undefined
        }
      />

      <CmsToolbar
        searchValue={search}
        searchPlaceholder="جستجو در عنوان یا نشانی مقاله..."
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        statusFilter={statusFilter}
        statusOptions={[
          { value: 'all', label: 'همه وضعیت‌ها' },
          ...(profile.role !== 'reviewer' ? [{ value: 'draft', label: 'پیش‌نویس' }] : []),
          { value: 'in_review', label: 'در انتظار بازبینی' },
          { value: 'published', label: 'منتشرشده' },
          ...(profile.role !== 'reviewer' ? [{ value: 'archived', label: 'بایگانی‌شده' }] : []),
        ]}
        onStatusFilterChange={(val) => {
          setStatusFilter(val);
          setPage(1);
        }}
        extraFilters={
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            aria-label="فیلتر بر اساس دسته‌بندی"
            className="min-h-[40px] rounded-[var(--radius-sm)] border border-border-strong bg-canvas/40 px-3 py-2 text-base text-ink focus:border-primary focus:bg-surface focus:outline-none sm:text-xs"
          >
            <option value="all">همه دسته‌بندی‌ها</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.label}
              </option>
            ))}
          </select>
        }
        activeFilterCount={categoryFilter !== 'all' ? 1 : 0}
        onResetFilters={() => {
          setSearch('');
          setStatusFilter('all');
          setCategoryFilter('all');
          setPage(1);
        }}
        createLabel={canCreate ? 'مقاله جدید' : undefined}
        onCreate={canCreate ? openCreateForm : undefined}
        onRefresh={() => void loadArticles()}
        loading={loading}
      />

      <div>
        <CmsDataTable
          columns={columns}
          rows={rows}
          loading={loading}
          error={error}
          emptyTitle="هنوز مقاله‌ای ثبت نشده است"
          emptyDescription="با کلیک روی دکمه «مقاله جدید» می‌توانید اولین مقاله حقوقی خود را در پایگاه داده ذخیره کنید."
          emptyAction={canCreate ? { label: 'نگارش اولین مقاله', onClick: openCreateForm } : undefined}
          onRetry={() => void loadArticles()}
          renderMobileCard={(row) => {
            const editable = canProfileEditEntity(profile, 'article', {
              status: row.status,
              createdBy: row.created_by,
              authorLawyerId: row.author_lawyer_id,
            });
            return (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-bold text-ink">{row.title}</p>
                      <DemoRecordBadge isDemo={row.is_demo} />
                    </div>
                    <p dir="ltr" className="mt-0.5 truncate text-right text-[11px] text-ink-soft">
                      /{row.slug}
                    </p>
                  </div>
                  <StatusIndicator status={row.status} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                  <span>
                    {row.primary_category_id ? categoryNameById.get(row.primary_category_id) ?? '—' : 'بدون دسته'}
                    {' · '}
                    {row.author_lawyer_id ? lawyerNameById.get(row.author_lawyer_id) ?? '—' : 'تحریریه موسسه'}
                  </span>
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
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="حذف مقاله حقوقی"
        description={`آیا از حذف دائمی مقاله «${deleteTarget?.title ?? ''}» اطمینان دارید؟ این عملیات قابل بازگشت نیست.`}
        confirmLabel="حذف دائمی"
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
