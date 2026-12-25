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
  logAdminActivity,
  slugifyText,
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

interface BlogManagerProps {
  readonly client: TypedSupabaseClient;
  readonly profile: AdminUserProfile;
  readonly onToast: (tone: ToastTone, title: string, detail?: string) => void;
  readonly onSessionExpired: () => Promise<void>;
  readonly onDataChanged?: () => void;
}

interface BlogListRow {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly status: PublicationStatus;
  readonly primary_category_id: string | null;
  readonly author_lawyer_id: string | null;
  readonly created_by: string | null;
  readonly is_demo: boolean;
  readonly updated_at: string;
  readonly published_at: string | null;
}

interface LookupOption {
  readonly id: string;
  readonly label: string;
}

interface BlogFormState {
  id: string | null;
  title: string;
  slug: string;
  excerpt: string;
  bodyDoc: TiptapDoc;
  primaryCategoryId: string;
  authorLawyerId: string;
  coverMediaId: string | null;
  coverPreviewUrl: string | null;
  selectedTagIds: string[];
  status: PublicationStatus;
  featured: boolean;
  publishedAtDate: string;
  seoTitle: string;
  seoDescription: string;
  createdBy: string | null;
}

const PAGE_SIZE = 10;

function toDateInputValue(iso: string | null): string {
  if (!iso) return '';
  return iso.slice(0, 10);
}

function createEmptyBlogForm(profile: AdminUserProfile): BlogFormState {
  return {
    id: null,
    title: '',
    slug: '',
    excerpt: '',
    bodyDoc: EMPTY_TIPTAP_DOC,
    primaryCategoryId: '',
    authorLawyerId: profile.role === 'lawyer' && profile.lawyerId ? profile.lawyerId : '',
    coverMediaId: null,
    coverPreviewUrl: null,
    selectedTagIds: [],
    status: 'draft',
    featured: false,
    publishedAtDate: '',
    seoTitle: '',
    seoDescription: '',
    createdBy: profile.id,
  };
}

export function BlogManager({
  client,
  profile,
  onToast,
  onSessionExpired,
  onDataChanged,
}: BlogManagerProps) {
  const [viewMode, setViewMode] = useState<'list' | 'form'>('list');
  const [rows, setRows] = useState<readonly BlogListRow[]>([]);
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

  const [form, setForm] = useState<BlogFormState>(() => createEmptyBlogForm(profile));
  const [editorKey, setEditorKey] = useState(0);
  const [loadingRecord, setLoadingRecord] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<BlogListRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [mediaPickerMode, setMediaPickerMode] = useState<
    null | { readonly kind: 'cover' } | { readonly kind: 'inline'; readonly onPick: (url: string, alt: string) => void }
  >(null);

  const canCreate = canProfileCreateEntity(profile, 'blog');
  const canPublish = canProfilePublishOrArchive(profile);
  const canDelete = canProfileDeleteEntity(profile, 'blog');

  const isFormReadOnly =
    form.id !== null
      ? !canProfileEditEntity(profile, 'blog', {
          status: form.status,
          createdBy: form.createdBy,
          authorLawyerId: form.authorLawyerId || null,
        })
      : !canCreate;

  const loadLookups = useCallback(async () => {
    try {
      const [catRes, tagRes, lawyerRes] = await Promise.all([
        client
          .from('categories')
          .select('id, name')
          .in('scope', ['blog', 'shared'])
          .order('sort_order', { ascending: true }),
        client.from('tags').select('id, name').order('name', { ascending: true }),
        client.from('lawyers').select('id, full_name').order('full_name', { ascending: true }),
      ]);
      setCategories((catRes.data ?? []).map((c) => ({ id: c.id, label: c.name })));
      setTags((tagRes.data ?? []).map((t) => ({ id: t.id, label: t.name })));
      setLawyers((lawyerRes.data ?? []).map((l) => ({ id: l.id, label: l.full_name })));
    } catch {
      // Non-fatal lookup error
    }
  }, [client]);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      let query = client
        .from('blog_posts')
        .select(
          'id, slug, title, status, is_demo, primary_category_id, author_lawyer_id, created_by, updated_at, published_at',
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
    void loadPosts();
  }, [loadPosts]);

  function openCreateForm() {
    setForm(createEmptyBlogForm(profile));
    setFormError(null);
    setEditorKey((k) => k + 1);
    setViewMode('form');
  }

  async function openEditForm(postId: string) {
    setLoadingRecord(true);
    setFormError(null);
    try {
      const [postRes, tagsRes] = await Promise.all([
        client.from('blog_posts').select('*').eq('id', postId).single(),
        client.from('blog_tags').select('tag_id').eq('blog_post_id', postId),
      ]);

      if (postRes.error) {
        if (isSessionExpiredError(postRes.error)) {
          await onSessionExpired();
          return;
        }
        throw postRes.error;
      }

      const row = postRes.data;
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
        excerpt: row.excerpt ?? '',
        bodyDoc: normalizeTiptapDoc(row.body_json),
        primaryCategoryId: row.primary_category_id ?? '',
        authorLawyerId: row.author_lawyer_id ?? '',
        coverMediaId: row.cover_media_id,
        coverPreviewUrl: coverUrl,
        selectedTagIds: (tagsRes.data ?? []).map((t) => t.tag_id),
        status: row.status,
        featured: row.featured,
        publishedAtDate: toDateInputValue(row.published_at),
        seoTitle: row.seo_title ?? '',
        seoDescription: row.seo_description ?? '',
        createdBy: row.created_by,
      });
      setEditorKey((k) => k + 1);
      setViewMode('form');
    } catch (err) {
      onToast('error', 'خطا در بارگذاری مطلب وبلاگ', mapAuthErrorToPersian(err));
    } finally {
      setLoadingRecord(false);
    }
  }

  async function savePost(targetStatus: PublicationStatus) {
    setFormError(null);
    if (isFormReadOnly) {
      setFormError('مجوز ویرایش این مطلب در وضعیت فعلی برای نقش شما فعال نیست.');
      return;
    }
    if ((targetStatus === 'published' || targetStatus === 'archived') && !canPublish) {
      setFormError('انتشار نهایی یا بایگانی مطالب منحصراً بر عهده مدیر سامانه است.');
      return;
    }

    const title = form.title.trim();
    const slug = (form.slug.trim() || slugifyText(title)).trim();
    if (title.length < 3) {
      setFormError('عنوان مطلب باید حداقل ۳ نویسه باشد.');
      return;
    }
    if (!isValidCmsSlug(slug)) {
      setFormError('شناسه نشانی (Slug) معتبر نیست.');
      return;
    }

    const nowIso = new Date().toISOString();
    const resolvedPublishedAt =
      targetStatus === 'published'
        ? form.publishedAtDate
          ? new Date(`${form.publishedAtDate}T09:00:00Z`).toISOString()
          : nowIso
        : form.publishedAtDate
          ? new Date(`${form.publishedAtDate}T09:00:00Z`).toISOString()
          : null;

    setSaving(true);
    try {
      const basePayload = {
        title,
        slug,
        excerpt: form.excerpt.trim(),
        body_json: tiptapDocToJson(form.bodyDoc),
        reading_minutes: estimateReadingMinutesFromTiptap(form.bodyDoc),
        primary_category_id: form.primaryCategoryId || null,
        author_lawyer_id:
          profile.role === 'lawyer' ? profile.lawyerId : form.authorLawyerId || null,
        cover_media_id: form.coverMediaId,
        status: targetStatus,
        featured: form.featured,
        published_at: resolvedPublishedAt,
        seo_title: form.seoTitle.trim(),
        seo_description: form.seoDescription.trim(),
      };

      let postId = form.id;
      if (postId) {
        const { error: updateErr } = await client
          .from('blog_posts')
          .update({
            ...basePayload,
            ...(targetStatus === 'published'
              ? { reviewed_by: profile.id, reviewed_at: nowIso }
              : {}),
          })
          .eq('id', postId);
        if (updateErr) {
          if (isSessionExpiredError(updateErr)) {
            await onSessionExpired();
            return;
          }
          throw updateErr;
        }
      } else {
        const { data: inserted, error: insertErr } = await client
          .from('blog_posts')
          .insert({ ...basePayload, is_demo: false, created_by: profile.id })
          .select('id')
          .single();
        if (insertErr) {
          if (isSessionExpiredError(insertErr)) {
            await onSessionExpired();
            return;
          }
          throw insertErr;
        }
        postId = inserted.id;
      }

      // Keep the new/edited post identifiable if a subsequent relation sync fails.
      // This prevents a retry from inserting a duplicate post after the base row persisted.
      setForm((prev) => ({ ...prev, id: postId, slug }));

      // Sync blog_tags. Never silently continue when stale relations cannot be removed.
      const { error: deleteTagsError } = await client
        .from('blog_tags')
        .delete()
        .eq('blog_post_id', postId);
      if (deleteTagsError) throw deleteTagsError;
      if (form.selectedTagIds.length > 0) {
        const { error: tagErr } = await client.from('blog_tags').insert(
          form.selectedTagIds.map((tagId) => ({ blog_post_id: postId, tag_id: tagId })),
        );
        if (tagErr) throw tagErr;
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
        'blog_posts',
        postId,
        { title, status: targetStatus },
      );

      setForm((prev) => ({
        ...prev,
        id: postId,
        slug,
        status: targetStatus,
        publishedAtDate: toDateInputValue(resolvedPublishedAt),
      }));

      onToast('success', 'مطلب وبلاگ با موفقیت در پایگاه داده ذخیره شد');
      void notifyAdminPublishTrigger({
        client,
        role: profile.role,
        targetStatus,
        entityType: 'blog_posts',
        entityId: postId,
        reason: title,
        onToast,
      });
      onDataChanged?.();
      await loadPosts();
    } catch (err) {
      const msg = mapAuthErrorToPersian(err);
      setFormError(msg);
      onToast('error', 'ذخیره مطلب انجام نشد', msg);
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || !canDelete) return;
    setDeleting(true);
    try {
      const { error: delErr } = await client
        .from('blog_posts')
        .delete()
        .eq('id', deleteTarget.id);
      if (delErr) {
        if (isSessionExpiredError(delErr)) {
          await onSessionExpired();
          return;
        }
        throw delErr;
      }
      await logAdminActivity(client, profile.id, 'delete', 'blog_posts', deleteTarget.id, {
        title: deleteTarget.title,
      });
      onToast('success', 'مطلب وبلاگ حذف شد');
      setDeleteTarget(null);
      onDataChanged?.();
      await loadPosts();
    } catch (err) {
      onToast('error', 'حذف مطلب انجام نشد', mapAuthErrorToPersian(err));
    } finally {
      setDeleting(false);
    }
  }

  const categoryNameById = new Map(categories.map((c) => [c.id, c.label]));
  const lawyerNameById = new Map(lawyers.map((l) => [l.id, l.label]));

  const columns: readonly CmsTableColumn<BlogListRow>[] = [
    {
      key: 'title',
      header: 'عنوان مطلب',
      render: (row) => (
        <div className="min-w-[200px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="font-medium text-ink">{row.title}</p>
            <DemoRecordBadge isDemo={row.is_demo} />
          </div>
          <p dir="ltr" className="mt-0.5 text-right text-[11px] text-ink-soft">
            /blog/{row.slug}
          </p>
        </div>
      ),
    },
    {
      key: 'meta',
      header: 'دسته / نویسنده',
      render: (row) => (
        <div className="text-xs text-ink-muted">
          <p>{row.primary_category_id ? categoryNameById.get(row.primary_category_id) ?? '—' : 'عمومی'}</p>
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
      header: 'آخرین تغییر',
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
        const editable = canProfileEditEntity(profile, 'blog', {
          status: row.status,
          createdBy: row.created_by,
          authorLawyerId: row.author_lawyer_id,
        });
        return (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void openEditForm(row.id)}
              title={editable ? 'ویرایش' : 'مشاهده'}
              aria-label={editable ? `ویرایش ${row.title}` : `مشاهده ${row.title}`}
              className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-border text-ink-muted transition-colors hover:border-primary/40 hover:bg-surface-subtle hover:text-primary"
            >
              {editable ? <Pencil className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
            {canDelete && (
              <button
                type="button"
                onClick={() => setDeleteTarget(row)}
                title="حذف"
                aria-label={`حذف ${row.title}`}
                className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-border text-red-700 transition-colors hover:border-red-900/35 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        );
      },
    },
  ];

  if (viewMode === 'form') {
    return (
      <div className="space-y-6">
        <CmsPageHeader
          title={form.id ? 'ویرایش مطلب وبلاگ' : 'ایجاد مطلب جدید در وبلاگ'}
          backAction={{
            label: 'بازگشت به فهرست وبلاگ',
            onClick: () => setViewMode('list'),
          }}
          statusBadge={<StatusIndicator status={form.status} />}
          actions={
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-border-strong bg-surface px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>پیش‌نمایش</span>
            </button>
          }
        />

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
            <CmsFormSection title="اطلاعات اصلی مطلب">
              <div className="space-y-4">
                <div>
                  <label htmlFor="blog-title" className={LABEL_CLASS}>
                    عنوان مطلب *
                  </label>
                  <input
                    id="blog-title"
                    type="text"
                    disabled={isFormReadOnly}
                    value={form.title}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        title: val,
                        slug: !prev.id && !prev.slug ? slugifyText(val) : prev.slug,
                      }));
                    }}
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="blog-slug" className={LABEL_CLASS}>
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
                        ساخت از عنوان
                      </button>
                    )}
                  </div>
                  <input
                    id="blog-slug"
                    type="text"
                    dir="ltr"
                    disabled={isFormReadOnly}
                    value={form.slug}
                    onChange={(e) => setForm((prev) => ({ ...prev, slug: e.target.value }))}
                    className={`mt-1.5 text-left ${INPUT_CLASS}`}
                  />
                </div>

                <div>
                  <label htmlFor="blog-excerpt" className={LABEL_CLASS}>
                    چکیده کوتاه (Excerpt)
                  </label>
                  <textarea
                    id="blog-excerpt"
                    rows={3}
                    disabled={isFormReadOnly}
                    value={form.excerpt}
                    onChange={(e) => setForm((prev) => ({ ...prev, excerpt: e.target.value }))}
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  />
                </div>
              </div>
            </CmsFormSection>

            <CmsFormSection title="متن مطلب (ویرایشگر فارسی)">
              <PersianRichTextEditor
                key={editorKey}
                value={form.bodyDoc}
                onChange={(nextDoc) => setForm((prev) => ({ ...prev, bodyDoc: nextDoc }))}
                readOnly={isFormReadOnly}
                placeholder="متن یادداشت یا خبر حقوقی را اینجا بنویسید..."
                onOpenMediaPicker={(onPick) => setMediaPickerMode({ kind: 'inline', onPick })}
              />
            </CmsFormSection>

            <CmsFormSection title="تنظیمات سئو (SEO)">
              <div className="space-y-4">
                <div>
                  <label htmlFor="blog-seo-title" className={LABEL_CLASS}>
                    عنوان سئو
                  </label>
                  <input
                    id="blog-seo-title"
                    type="text"
                    disabled={isFormReadOnly}
                    value={form.seoTitle}
                    onChange={(e) => setForm((prev) => ({ ...prev, seoTitle: e.target.value }))}
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  />
                </div>
                <div>
                  <label htmlFor="blog-seo-desc" className={LABEL_CLASS}>
                    توضیحات سئو
                  </label>
                  <textarea
                    id="blog-seo-desc"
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

          <div className="space-y-6 xl:col-span-4">
            <CmsFormSection title="ذخیره و انتشار">
              <div className="space-y-2.5">
                {!isFormReadOnly && (
                  <>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void savePost('draft')}
                      className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-border-strong bg-surface px-4 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle disabled:opacity-55"
                    >
                      {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                      <span>ذخیره پیش‌نویس</span>
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void savePost('in_review')}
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
                          onClick={() => void savePost('published')}
                          className="btn-luxe flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-primary px-4 py-2 text-xs font-semibold text-ink-inverse shadow-subtle transition-colors hover:bg-primary-hover disabled:opacity-55"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>تأیید و انتشار</span>
                        </button>
                        {form.id && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void savePost('archived')}
                            className="flex min-h-[38px] w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-border px-4 py-2 text-xs text-ink-muted transition-colors hover:bg-surface-subtle"
                          >
                            <Archive className="h-3.5 w-3.5" />
                            <span>بایگانی</span>
                          </button>
                        )}
                      </>
                    )}
                  </>
                )}

                <div className="border-t border-border pt-3">
                  <label htmlFor="blog-pub-date" className={LABEL_CLASS}>
                    تاریخ انتشار (میلادی / اختیاری)
                  </label>
                  <input
                    id="blog-pub-date"
                    type="date"
                    dir="ltr"
                    disabled={isFormReadOnly || !canPublish}
                    value={form.publishedAtDate}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, publishedAtDate: e.target.value }))
                    }
                    className={`mt-1.5 text-left ${INPUT_CLASS}`}
                  />
                  <p className={HINT_CLASS}>
                    در صورت خالی بودن، هنگام انتشار توسط مدیر تاریخ همان لحظه ثبت می‌شود.
                  </p>
                </div>

                <label className="flex items-center gap-2 pt-2 text-xs text-ink">
                  <input
                    type="checkbox"
                    disabled={isFormReadOnly}
                    checked={form.featured}
                    onChange={(e) => setForm((prev) => ({ ...prev, featured: e.target.checked }))}
                    className="h-4 w-4 accent-primary"
                  />
                  <span>نمایش به‌عنوان یادداشت برگزیده</span>
                </label>
              </div>
            </CmsFormSection>

            <CmsFormSection title="تصویر شاخص">
              {form.coverPreviewUrl ? (
                <div className="space-y-3">
                  <img
                    src={form.coverPreviewUrl}
                    alt={form.title || 'تصویر شاخص'}
                    className="aspect-[16/10] w-full rounded-[var(--radius-sm)] border border-border object-cover"
                  />
                  {!isFormReadOnly && (
                    <div className="flex gap-2">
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
                  <ImageIcon className="h-5 w-5" />
                  <span>انتخاب یا بارگذاری تصویر شاخص</span>
                </button>
              )}
            </CmsFormSection>

            <CmsFormSection title="دسته‌بندی، نویسنده و برچسب‌ها">
              <div className="space-y-4">
                <div>
                  <label htmlFor="blog-cat" className={LABEL_CLASS}>
                    دسته‌بندی
                  </label>
                  <select
                    id="blog-cat"
                    disabled={isFormReadOnly}
                    value={form.primaryCategoryId}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, primaryCategoryId: e.target.value }))
                    }
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  >
                    <option value="">عمومی</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="blog-author" className={LABEL_CLASS}>
                    نویسنده
                  </label>
                  <select
                    id="blog-author"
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
                </div>

                <div>
                  <p className={LABEL_CLASS}>برچسب‌ها</p>
                  <div className="mt-2 max-h-36 space-y-1.5 overflow-y-auto rounded-[var(--radius-sm)] border border-border bg-canvas/30 p-2.5">
                    {tags.length === 0 ? (
                      <p className="text-[11px] text-ink-soft">برچسبی تعریف نشده است.</p>
                    ) : (
                      tags.map((tag) => {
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
                      })
                    )}
                  </div>
                </div>
              </div>
            </CmsFormSection>
          </div>
        </div>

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
              aria-label="پیش‌نمایش مطلب وبلاگ"
              className="admin-modal-enter relative z-10 flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-[var(--radius-md)] border border-border bg-canvas shadow-elevated"
            >
              <div className="flex items-center justify-between border-b border-border bg-surface px-6 py-4">
                <h2 className="text-base font-bold text-ink">{form.title || 'بدون عنوان'}</h2>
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
                {form.excerpt && (
                  <p className="mt-4 rounded-[var(--radius-sm)] border border-border bg-surface px-5 py-4 text-sm leading-8 text-ink-muted">
                    {form.excerpt}
                  </p>
                )}
                <div className="mt-6">
                  <RichTextPreview doc={form.bodyDoc} />
                </div>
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

  return (
    <div className="space-y-5">
      <CmsPageHeader
        title="مدیریت وبلاگ و یادداشت‌ها"
        description="ثبت و مدیریت یادداشت‌های روز حقوقی، اخبار قوانین و تحلیل‌های کوتاه."
        count={totalItems}
        countLabel="یادداشت"
        actions={
          loadingRecord ? (
            <span className="inline-flex items-center gap-2 text-xs text-primary">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              در حال بارگذاری...
            </span>
          ) : undefined
        }
      />

      <CmsToolbar
        searchValue={search}
        searchPlaceholder="جستجو در مطالب وبلاگ..."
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
        createLabel={canCreate ? 'مطلب جدید' : undefined}
        onCreate={canCreate ? openCreateForm : undefined}
        onRefresh={() => void loadPosts()}
        loading={loading}
      />

      <div>
        <CmsDataTable
          columns={columns}
          rows={rows}
          loading={loading}
          error={error}
          emptyTitle="هنوز مطلبی در وبلاگ ثبت نشده است"
          emptyDescription="برای ثبت اولین یادداشت حقوقی روی دکمه «مطلب جدید» کلیک کنید."
          emptyAction={canCreate ? { label: 'ثبت اولین یادداشت', onClick: openCreateForm } : undefined}
          onRetry={() => void loadPosts()}
          renderMobileCard={(row) => {
            const editable = canProfileEditEntity(profile, 'blog', {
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
                      /blog/{row.slug}
                    </p>
                  </div>
                  <StatusIndicator status={row.status} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                  <span>
                    {row.primary_category_id ? categoryNameById.get(row.primary_category_id) ?? '—' : 'عمومی'}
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
        title="حذف مطلب وبلاگ"
        description={`آیا از حذف دائمی مطلب «${deleteTarget?.title ?? ''}» اطمینان دارید؟`}
        confirmLabel="حذف دائمی"
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
