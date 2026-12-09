import { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  FileText,
  HelpCircle,
  Loader2,
  MessageSquareQuote,
  Pencil,
  Save,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { TypedSupabaseClient } from '@/lib/supabase/client';
import type { Json, PublicationStatus } from '@/types/supabase';
import {
  EMPTY_TIPTAP_DOC,
  normalizeTiptapDoc,
  tiptapDocToJson,
  type TiptapDoc,
} from '@/lib/richText';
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
  jsonObjectRecord,
  logAdminActivity,
  slugifyText,
} from '../../cmsUtils';
import type { AdminUserProfile } from '../../types';
import {
  CmsDataTable,
  CmsFormSection,
  CmsPageHeader,
  CmsToolbar,
  ConfirmDialog,
  HINT_CLASS,
  INPUT_CLASS,
  LABEL_CLASS,
  StatusIndicator,
  type CmsTableColumn,
} from './CmsPrimitives';
import { MediaPickerModal } from './MediaPickerModal';
import { PersianRichTextEditor } from './PersianRichTextEditor';
import type { ToastTone } from './ToastRegion';

interface PagesAndBlocksManagerProps {
  readonly client: TypedSupabaseClient;
  readonly profile: AdminUserProfile;
  readonly onToast: (tone: ToastTone, title: string, detail?: string) => void;
  readonly onSessionExpired: () => Promise<void>;
  readonly onDataChanged?: () => void;
}

type ActiveTab = 'pages' | 'faqs' | 'testimonials';

interface PracticeAreaOption {
  readonly id: string;
  readonly title: string;
}

/* =========================== TAB 1: PAGES =========================== */

interface PageListRow {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly subtitle: string;
  readonly status: PublicationStatus;
  readonly updated_at: string;
}

interface PageFormState {
  id: string | null;
  title: string;
  slug: string;
  subtitle: string;
  heroEyebrow: string;
  heroSummary: string;
  bodyDoc: TiptapDoc;
  status: PublicationStatus;
  seoTitle: string;
  seoDescription: string;
  publishedAt: string | null;
}

function createEmptyPageForm(): PageFormState {
  return {
    id: null,
    title: '',
    slug: '',
    subtitle: '',
    heroEyebrow: '',
    heroSummary: '',
    bodyDoc: EMPTY_TIPTAP_DOC,
    status: 'draft',
    seoTitle: '',
    seoDescription: '',
    publishedAt: null,
  };
}

function extractBodyFromSections(sections: Json): TiptapDoc {
  if (Array.isArray(sections)) {
    const richBlock = sections.find(
      (item) =>
        item &&
        typeof item === 'object' &&
        !Array.isArray(item) &&
        'body_json' in item,
    ) as Record<string, Json> | undefined;
    if (richBlock?.body_json) {
      return normalizeTiptapDoc(richBlock.body_json);
    }
  }
  const rec = jsonObjectRecord(sections);
  if (rec.body_json) {
    return normalizeTiptapDoc(rec.body_json);
  }
  return EMPTY_TIPTAP_DOC;
}

function StaticPagesTab({
  client,
  profile,
  onToast,
  onSessionExpired,
  onDataChanged,
}: PagesAndBlocksManagerProps) {
  const [viewMode, setViewMode] = useState<'list' | 'form'>('list');
  const [rows, setRows] = useState<readonly PageListRow[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState<PageFormState>(() => createEmptyPageForm());
  const [editorKey, setEditorKey] = useState(0);
  const [loadingRecord, setLoadingRecord] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [mediaPickCallback, setMediaPickCallback] = useState<
    null | ((url: string, alt: string) => void)
  >(null);

  const [deleteTarget, setDeleteTarget] = useState<PageListRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canCreate = canProfileCreateEntity(profile, 'page');
  const canPublish = canProfilePublishOrArchive(profile);
  const canDelete = canProfileDeleteEntity(profile, 'page');

  const isFormReadOnly =
    form.id !== null
      ? !canProfileEditEntity(profile, 'page', { status: form.status })
      : !canCreate;

  const loadPages = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let query = client
        .from('pages')
        .select('id, slug, title, subtitle, status, updated_at')
        .order('updated_at', { ascending: false });

      if (profile.role === 'reviewer') {
        query = query.in('status', ['in_review', 'published']);
      }
      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter as PublicationStatus);
      }
      if (search.trim()) {
        const clean = search.trim().replace(/[,%]/g, '');
        query = query.or(`title.ilike.%${clean}%,slug.ilike.%${clean}%`);
      }

      const { data, error: err } = await query;
      if (err) {
        if (isSessionExpiredError(err)) {
          await onSessionExpired();
          return;
        }
        throw err;
      }
      setRows(data ?? []);
    } catch (err) {
      setError(mapAuthErrorToPersian(err));
    } finally {
      setLoading(false);
    }
  }, [client, onSessionExpired, profile.role, search, statusFilter]);

  useEffect(() => {
    void loadPages();
  }, [loadPages]);

  function openCreateForm() {
    setForm(createEmptyPageForm());
    setFormError(null);
    setEditorKey((k) => k + 1);
    setViewMode('form');
  }

  async function openEditForm(pageId: string) {
    setLoadingRecord(true);
    setFormError(null);
    try {
      const { data, error: err } = await client
        .from('pages')
        .select('*')
        .eq('id', pageId)
        .single();
      if (err) {
        if (isSessionExpiredError(err)) {
          await onSessionExpired();
          return;
        }
        throw err;
      }

      const hero = jsonObjectRecord(data.hero_section);
      setForm({
        id: data.id,
        title: data.title,
        slug: data.slug,
        subtitle: data.subtitle,
        heroEyebrow: typeof hero.eyebrow === 'string' ? hero.eyebrow : '',
        heroSummary: typeof hero.summary === 'string' ? hero.summary : '',
        bodyDoc: extractBodyFromSections(data.sections),
        status: data.status,
        seoTitle: data.seo_title,
        seoDescription: data.seo_description,
        publishedAt: data.published_at,
      });
      setEditorKey((k) => k + 1);
      setViewMode('form');
    } catch (err) {
      onToast('error', 'خطا در بارگذاری صفحه', mapAuthErrorToPersian(err));
    } finally {
      setLoadingRecord(false);
    }
  }

  async function savePage(targetStatus: PublicationStatus) {
    setFormError(null);
    if (isFormReadOnly) {
      setFormError('مجوز ویرایش این صفحه در وضعیت فعلی برای نقش شما فعال نیست.');
      return;
    }
    if ((targetStatus === 'published' || targetStatus === 'archived') && !canPublish) {
      setFormError('انتشار یا بایگانی صفحه منحصراً در اختیار مدیر سامانه است.');
      return;
    }

    const title = form.title.trim();
    const slug = (form.slug.trim() || slugifyText(title)).trim();
    if (title.length < 2) {
      setFormError('عنوان صفحه باید حداقل ۲ نویسه باشد.');
      return;
    }
    if (!isValidCmsSlug(slug)) {
      setFormError('شناسه نشانی (Slug) معتبر نیست.');
      return;
    }

    const nowIso = new Date().toISOString();
    setSaving(true);
    try {
      const payload = {
        title,
        slug,
        subtitle: form.subtitle.trim(),
        hero_section: {
          eyebrow: form.heroEyebrow.trim(),
          summary: form.heroSummary.trim(),
        },
        sections: [
          {
            type: 'rich_text',
            body_json: tiptapDocToJson(form.bodyDoc),
          },
        ],
        status: targetStatus,
        seo_title: form.seoTitle.trim(),
        seo_description: form.seoDescription.trim(),
        ...(targetStatus === 'published'
          ? {
              published_at: form.publishedAt ?? nowIso,
              reviewed_by: profile.id,
              reviewed_at: nowIso,
            }
          : {}),
      };

      let pageId = form.id;
      if (pageId) {
        const { error: updateErr } = await client
          .from('pages')
          .update(payload)
          .eq('id', pageId);
        if (updateErr) {
          if (isSessionExpiredError(updateErr)) {
            await onSessionExpired();
            return;
          }
          throw updateErr;
        }
      } else {
        const { data: inserted, error: insertErr } = await client
          .from('pages')
          .insert({
            ...payload,
            author_profile_id: profile.id,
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
        pageId = inserted.id;
      }

      await logAdminActivity(
        client,
        profile.id,
        targetStatus === 'published' ? 'publish' : form.id ? 'update' : 'create',
        'pages',
        pageId,
        { title, slug, status: targetStatus },
      );

      setForm((prev) => ({
        ...prev,
        id: pageId,
        slug,
        status: targetStatus,
        publishedAt:
          targetStatus === 'published' ? prev.publishedAt ?? nowIso : prev.publishedAt,
      }));
      onToast('success', 'تغییرات صفحه با موفقیت ثبت شد');
      void notifyAdminPublishTrigger({
        client,
        role: profile.role,
        targetStatus,
        entityType: 'pages',
        entityId: pageId,
        reason: title,
        onToast,
      });
      onDataChanged?.();
      await loadPages();
    } catch (err) {
      const msg = mapAuthErrorToPersian(err);
      setFormError(msg);
      onToast('error', 'ذخیره صفحه انجام نشد', msg);
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || !canDelete) return;
    setDeleting(true);
    try {
      const { error: delErr } = await client.from('pages').delete().eq('id', deleteTarget.id);
      if (delErr) {
        if (isSessionExpiredError(delErr)) {
          await onSessionExpired();
          return;
        }
        throw delErr;
      }
      await logAdminActivity(client, profile.id, 'delete', 'pages', deleteTarget.id, {
        title: deleteTarget.title,
      });
      onToast('success', 'صفحه با موفقیت حذف شد');
      setDeleteTarget(null);
      onDataChanged?.();
      await loadPages();
    } catch (err) {
      onToast('error', 'حذف صفحه انجام نشد', mapAuthErrorToPersian(err));
    } finally {
      setDeleting(false);
    }
  }

  const columns: readonly CmsTableColumn<PageListRow>[] = [
    {
      key: 'title',
      header: 'عنوان صفحه',
      render: (row) => (
        <div>
          <p className="font-medium text-ink">{row.title}</p>
          <p dir="ltr" className="mt-0.5 text-right text-[11px] text-ink-soft">
            /{row.slug}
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
        const editable = canProfileEditEntity(profile, 'page', { status: row.status });
        return (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void openEditForm(row.id)}
              title={editable ? 'ویرایش صفحه' : 'مشاهده صفحه'}
              aria-label={editable ? `ویرایش ${row.title}` : `مشاهده ${row.title}`}
              className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-border text-ink-muted transition-colors hover:border-primary/40 hover:bg-surface-subtle hover:text-primary"
            >
              {editable ? <Pencil className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
            {canDelete && (
              <button
                type="button"
                onClick={() => setDeleteTarget(row)}
                title="حذف صفحه"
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
          title={form.id ? 'ویرایش صفحه سایت' : 'ایجاد صفحه ثابت جدید'}
          backAction={{
            label: 'بازگشت به فهرست صفحات ثابت',
            onClick: () => setViewMode('list'),
          }}
          statusBadge={<StatusIndicator status={form.status} />}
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
            <CmsFormSection
              title="اطلاعات صفحه و سرصفحه"
              description="مناسب صفحات درباره موسسه (about)، تماس با ما (contact)، سیاست حریم خصوصی و صفحات معرفی."
            >
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="pg-title" className={LABEL_CLASS}>
                      عنوان صفحه *
                    </label>
                    <input
                      id="pg-title"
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
                      placeholder="مثال: درباره موسسه حقوقی"
                      className={`mt-1.5 ${INPUT_CLASS}`}
                    />
                  </div>
                  <div>
                    <label htmlFor="pg-slug" className={LABEL_CLASS}>
                      شناسه نشانی (Slug) *
                    </label>
                    <input
                      id="pg-slug"
                      type="text"
                      dir="ltr"
                      disabled={isFormReadOnly}
                      value={form.slug}
                      onChange={(e) => setForm((prev) => ({ ...prev, slug: e.target.value }))}
                      placeholder="about"
                      className={`mt-1.5 text-left ${INPUT_CLASS}`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="pg-subtitle" className={LABEL_CLASS}>
                      زیرعنوان صفحه
                    </label>
                    <input
                      id="pg-subtitle"
                      type="text"
                      disabled={isFormReadOnly}
                      value={form.subtitle}
                      onChange={(e) => setForm((prev) => ({ ...prev, subtitle: e.target.value }))}
                      className={`mt-1.5 ${INPUT_CLASS}`}
                    />
                  </div>
                  <div>
                    <label htmlFor="pg-eyebrow" className={LABEL_CLASS}>
                      روتیتر بخش آغازین (Hero Eyebrow)
                    </label>
                    <input
                      id="pg-eyebrow"
                      type="text"
                      disabled={isFormReadOnly}
                      value={form.heroEyebrow}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, heroEyebrow: e.target.value }))
                      }
                      className={`mt-1.5 ${INPUT_CLASS}`}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="pg-hero-summary" className={LABEL_CLASS}>
                    چکیده بخش آغازین صفحه
                  </label>
                  <textarea
                    id="pg-hero-summary"
                    rows={2}
                    disabled={isFormReadOnly}
                    value={form.heroSummary}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, heroSummary: e.target.value }))
                    }
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  />
                </div>
              </div>
            </CmsFormSection>

            <CmsFormSection title="محتوای اصلی صفحه">
              <PersianRichTextEditor
                key={editorKey}
                value={form.bodyDoc}
                onChange={(nextDoc) => setForm((prev) => ({ ...prev, bodyDoc: nextDoc }))}
                readOnly={isFormReadOnly}
                onOpenMediaPicker={(onPick) => setMediaPickCallback(() => onPick)}
              />
            </CmsFormSection>

            <CmsFormSection title="تنظیمات سئو (SEO)">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="pg-seo-title" className={LABEL_CLASS}>
                    عنوان سئو
                  </label>
                  <input
                    id="pg-seo-title"
                    type="text"
                    disabled={isFormReadOnly}
                    value={form.seoTitle}
                    onChange={(e) => setForm((prev) => ({ ...prev, seoTitle: e.target.value }))}
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  />
                </div>
                <div>
                  <label htmlFor="pg-seo-desc" className={LABEL_CLASS}>
                    توضیحات سئو
                  </label>
                  <input
                    id="pg-seo-desc"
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

          <div className="space-y-6 xl:col-span-4">
            <CmsFormSection title="گردش کار انتشار">
              <div className="space-y-2.5">
                {!isFormReadOnly && (
                  <>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void savePage('draft')}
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
                      onClick={() => void savePage('in_review')}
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
                          onClick={() => void savePage('published')}
                          className="btn-luxe flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-primary px-4 py-2 text-xs font-semibold text-ink-inverse shadow-subtle transition-colors hover:bg-primary-hover disabled:opacity-55"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>تأیید و انتشار صفحه</span>
                        </button>
                        {form.id && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void savePage('archived')}
                            className="flex min-h-[38px] w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-border px-4 py-2 text-xs text-ink-muted transition-colors hover:bg-surface-subtle disabled:opacity-55"
                          >
                            <Archive className="h-3.5 w-3.5" />
                            <span>بایگانی صفحه</span>
                          </button>
                        )}
                      </>
                    )}
                  </>
                )}
              </div>
            </CmsFormSection>
          </div>
        </div>

        <MediaPickerModal
          open={mediaPickCallback !== null}
          client={client}
          profile={profile}
          onSelect={(picked) => {
            mediaPickCallback?.(picked.url, picked.altText);
          }}
          onClose={() => setMediaPickCallback(null)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {loadingRecord && (
        <div className="flex items-center gap-2 text-xs text-primary">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>در حال بارگذاری محتوای صفحه...</span>
        </div>
      )}

      <CmsToolbar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="جستجو در عنوان یا نشانی صفحه..."
        filters={[
          {
            label: 'وضعیت',
            value: statusFilter,
            onChange: setStatusFilter,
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
        }}
        onRefresh={() => void loadPages()}
        loading={loading}
        primaryAction={
          canCreate ? { label: 'صفحه ثابت جدید', onClick: openCreateForm } : undefined
        }
      />

      <CmsDataTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        loading={loading}
        error={error}
        onRetry={() => void loadPages()}
        emptyTitle="صفحه ثابتی ثبت نشده است"
        emptyDescription="صفحات درباره ما، تماس با ما و صفحات معرفی موسسه در این بخش مدیریت می‌شوند."
        emptyAction={canCreate ? { label: 'ایجاد صفحه ثابت', onClick: openCreateForm } : undefined}
        renderMobileCard={(row) => {
          const editable = canProfileEditEntity(profile, 'page', { status: row.status });
          return (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-ink">{row.title}</p>
                  <p dir="ltr" className="mt-0.5 truncate text-right text-[11px] text-ink-soft">
                    /{row.slug}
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

      <ConfirmDialog
        open={deleteTarget !== null}
        title="حذف صفحه سایت"
        message={`آیا از حذف صفحه «${deleteTarget?.title ?? ''}» اطمینان دارید؟`}
        confirmLabel="حذف نهایی"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

/* =========================== TAB 2: FAQS =========================== */

interface FaqRow {
  readonly id: string;
  readonly group_slug: string;
  readonly group_title: string;
  readonly question: string;
  readonly answer: string;
  readonly practice_area_id: string | null;
  readonly sort_order: number;
  readonly status: PublicationStatus;
  readonly updated_at: string;
}

function FaqsTab({
  client,
  profile,
  practiceAreas,
  onToast,
  onSessionExpired,
  onDataChanged,
}: PagesAndBlocksManagerProps & { readonly practiceAreas: readonly PracticeAreaOption[] }) {
  const [rows, setRows] = useState<readonly FaqRow[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingStatus, setEditingStatus] = useState<PublicationStatus>('draft');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [groupTitle, setGroupTitle] = useState('پرسش‌های عمومی');
  const [practiceAreaId, setPracticeAreaId] = useState('');
  const [sortOrder, setSortOrder] = useState(0);
  const [saving, setSaving] = useState(false);
  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<FaqRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canCreate = canProfileCreateEntity(profile, 'faq');
  const canPublish = canProfilePublishOrArchive(profile);
  const canDelete = canProfileDeleteEntity(profile, 'faq');
  const isFormReadOnly =
    editingId !== null
      ? !canProfileEditEntity(profile, 'faq', { status: editingStatus })
      : !canCreate;

  const loadFaqs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let query = client
        .from('faqs')
        .select(
          'id, group_slug, group_title, question, answer, practice_area_id, sort_order, status, updated_at',
        )
        .order('sort_order', { ascending: true })
        .order('updated_at', { ascending: false });

      if (profile.role === 'reviewer') {
        query = query.in('status', ['in_review', 'published']);
      }
      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter as PublicationStatus);
      }
      if (search.trim()) {
        const clean = search.trim().replace(/[,%]/g, '');
        query = query.or(`question.ilike.%${clean}%,group_title.ilike.%${clean}%`);
      }

      const { data, error: err } = await query;
      if (err) {
        if (isSessionExpiredError(err)) {
          await onSessionExpired();
          return;
        }
        throw err;
      }
      setRows(data ?? []);
    } catch (err) {
      setError(mapAuthErrorToPersian(err));
    } finally {
      setLoading(false);
    }
  }, [client, onSessionExpired, profile.role, search, statusFilter]);

  useEffect(() => {
    void loadFaqs();
  }, [loadFaqs]);

  function resetForm() {
    setEditingId(null);
    setEditingStatus('draft');
    setQuestion('');
    setAnswer('');
    setGroupTitle('پرسش‌های عمومی');
    setPracticeAreaId('');
    setSortOrder(rows.length + 1);
    setFormError(null);
  }

  function startEdit(row: FaqRow) {
    setEditingId(row.id);
    setEditingStatus(row.status);
    setQuestion(row.question);
    setAnswer(row.answer);
    setGroupTitle(row.group_title);
    setPracticeAreaId(row.practice_area_id ?? '');
    setSortOrder(row.sort_order);
    setFormError(null);
  }

  async function saveFaq(targetStatus: PublicationStatus) {
    setFormError(null);
    if (isFormReadOnly) return;
    if ((targetStatus === 'published' || targetStatus === 'archived') && !canPublish) {
      setFormError('انتشار یا بایگانی پرسش متداول منحصراً در اختیار مدیر سامانه است.');
      return;
    }
    if (question.trim().length < 5 || answer.trim().length < 5) {
      setFormError('متن پرسش و پاسخ هر دو باید حداقل ۵ نویسه باشند.');
      return;
    }

    const cleanGroupTitle = groupTitle.trim() || 'پرسش‌های عمومی';
    const cleanGroupSlug = slugifyText(cleanGroupTitle) || 'general';

    setSaving(true);
    try {
      const payload = {
        question: question.trim(),
        answer: answer.trim(),
        group_title: cleanGroupTitle,
        group_slug: cleanGroupSlug,
        practice_area_id: practiceAreaId || null,
        sort_order: Number.isFinite(sortOrder) ? sortOrder : 0,
        status: targetStatus,
      };

      let faqId = editingId;
      if (faqId) {
        const { error: updateErr } = await client
          .from('faqs')
          .update(payload)
          .eq('id', faqId);
        if (updateErr) {
          if (isSessionExpiredError(updateErr)) {
            await onSessionExpired();
            return;
          }
          throw updateErr;
        }
      } else {
        const { data: inserted, error: insertErr } = await client
          .from('faqs')
          .insert({
            ...payload,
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
        faqId = inserted.id;
      }

      await logAdminActivity(
        client,
        profile.id,
        editingId ? 'update' : 'create',
        'faqs',
        faqId,
        { question: question.trim(), status: targetStatus },
      );

      onToast('success', 'پرسش و پاسخ با موفقیت ذخیره شد');
      resetForm();
      onDataChanged?.();
      await loadFaqs();
    } catch (err) {
      const msg = mapAuthErrorToPersian(err);
      setFormError(msg);
      onToast('error', 'ذخیره پرسش انجام نشد', msg);
    } finally {
      setSaving(false);
    }
  }

  async function moveFaqOrder(index: number, direction: -1 | 1) {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= rows.length) return;
    const current = rows[index];
    const swap = rows[targetIdx];
    if (!current || !swap) return;

    if (
      !canProfileEditEntity(profile, 'faq', { status: current.status }) ||
      !canProfileEditEntity(profile, 'faq', { status: swap.status })
    ) {
      onToast(
        'error',
        'تغییر ترتیب مجاز نیست',
        'تغییر ترتیب پرسش‌های منتشرشده منحصراً در اختیار مدیر سامانه است.',
      );
      return;
    }

    setReorderingId(current.id);
    try {
      const currentOrder = current.sort_order;
      const swapOrder =
        swap.sort_order === current.sort_order
          ? current.sort_order + direction
          : swap.sort_order;

      const [r1, r2] = await Promise.all([
        client.from('faqs').update({ sort_order: swapOrder }).eq('id', current.id),
        client.from('faqs').update({ sort_order: currentOrder }).eq('id', swap.id),
      ]);
      if (r1.error) throw r1.error;
      if (r2.error) throw r2.error;
      await loadFaqs();
    } catch (err) {
      onToast('error', 'تغییر ترتیب انجام نشد', mapAuthErrorToPersian(err));
    } finally {
      setReorderingId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || !canDelete) return;
    setDeleting(true);
    try {
      const { error: delErr } = await client.from('faqs').delete().eq('id', deleteTarget.id);
      if (delErr) {
        if (isSessionExpiredError(delErr)) {
          await onSessionExpired();
          return;
        }
        throw delErr;
      }
      await logAdminActivity(client, profile.id, 'delete', 'faqs', deleteTarget.id, {
        question: deleteTarget.question,
      });
      onToast('success', 'پرسش متداول با موفقیت حذف شد');
      if (editingId === deleteTarget.id) resetForm();
      setDeleteTarget(null);
      onDataChanged?.();
      await loadFaqs();
    } catch (err) {
      onToast('error', 'حذف پرسش انجام نشد', mapAuthErrorToPersian(err));
    } finally {
      setDeleting(false);
    }
  }

  const paMap = new Map(practiceAreas.map((p) => [p.id, p.title]));

  const columns: readonly CmsTableColumn<FaqRow>[] = [
    {
      key: 'order',
      header: 'ترتیب',
      className: 'w-24',
      render: (row) => {
        const idx = rows.findIndex((r) => r.id === row.id);
        return (
          <div className="flex items-center gap-1">
            <span className="w-6 text-center text-xs tabular-nums text-ink-soft">
              {toPersianDigits(row.sort_order)}
            </span>
            <button
              type="button"
              disabled={idx <= 0 || reorderingId !== null}
              onClick={() => void moveFaqOrder(idx, -1)}
              title="انتقال به بالا"
              aria-label="انتقال به بالا"
              className="flex h-6 w-6 items-center justify-center rounded-[4px] border border-border text-ink-soft transition-colors hover:border-primary/40 hover:text-primary disabled:opacity-35"
            >
              <ArrowUp className="h-3 w-3" />
            </button>
            <button
              type="button"
              disabled={idx === rows.length - 1 || reorderingId !== null}
              onClick={() => void moveFaqOrder(idx, 1)}
              title="انتقال به پایین"
              aria-label="انتقال به پایین"
              className="flex h-6 w-6 items-center justify-center rounded-[4px] border border-border text-ink-soft transition-colors hover:border-primary/40 hover:text-primary disabled:opacity-35"
            >
              <ArrowDown className="h-3 w-3" />
            </button>
          </div>
        );
      },
    },
    {
      key: 'question',
      header: 'پرسش و دسته‌بندی',
      render: (row) => (
        <div className="min-w-[220px]">
          <p className="font-medium text-ink">{row.question}</p>
          <p className="mt-0.5 text-[11px] text-ink-soft">
            {row.group_title}
            {row.practice_area_id ? ` · ${paMap.get(row.practice_area_id) ?? ''}` : ''}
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
      key: 'actions',
      header: 'عملیات',
      className: 'w-28',
      render: (row) => {
        const editable = canProfileEditEntity(profile, 'faq', { status: row.status });
        return (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => startEdit(row)}
              title={editable ? 'ویرایش' : 'مشاهده'}
              aria-label={editable ? `ویرایش ${row.question}` : `مشاهده ${row.question}`}
              className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-border text-ink-muted transition-colors hover:border-primary/40 hover:bg-surface-subtle hover:text-primary"
            >
              {editable ? <Pencil className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
            {canDelete && (
              <button
                type="button"
                onClick={() => setDeleteTarget(row)}
                title="حذف"
                aria-label={`حذف ${row.question}`}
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

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Editor Card */}
      <div className="xl:col-span-5">
        <CmsFormSection
          title={editingId ? 'ویرایش پرسش متداول' : 'افزودن پرسش متداول جدید'}
          description="پرسش‌ها می‌توانند عمومی باشند یا به یک حوزه تخصصی خاص متصل شوند."
        >
          {formError && (
            <div
              role="alert"
              className="mb-4 rounded-[var(--radius-sm)] border border-red-900/25 bg-red-50 px-3.5 py-2.5 text-xs text-red-900"
            >
              {formError}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label htmlFor="faq-question" className={LABEL_CLASS}>
                متن پرسش *
              </label>
              <input
                id="faq-question"
                type="text"
                disabled={isFormReadOnly}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="مثال: هزینه جلسه اول مشاوره حقوقی چگونه محاسبه می‌شود؟"
                className={`mt-1.5 ${INPUT_CLASS}`}
              />
            </div>

            <div>
              <label htmlFor="faq-answer" className={LABEL_CLASS}>
                پاسخ دقیق و شفاف *
              </label>
              <textarea
                id="faq-answer"
                rows={4}
                disabled={isFormReadOnly}
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                className={`mt-1.5 ${INPUT_CLASS}`}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="faq-group" className={LABEL_CLASS}>
                  گروه نمایشی
                </label>
                <input
                  id="faq-group"
                  type="text"
                  disabled={isFormReadOnly}
                  value={groupTitle}
                  onChange={(e) => setGroupTitle(e.target.value)}
                  className={`mt-1.5 ${INPUT_CLASS}`}
                />
              </div>
              <div>
                <label htmlFor="faq-order" className={LABEL_CLASS}>
                  عدد ترتیب
                </label>
                <input
                  id="faq-order"
                  type="number"
                  disabled={isFormReadOnly}
                  value={sortOrder}
                  onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
                  className={`mt-1.5 tabular-nums ${INPUT_CLASS}`}
                />
              </div>
            </div>

            <div>
              <label htmlFor="faq-pa" className={LABEL_CLASS}>
                اتصال به حوزه تخصصی (اختیاری)
              </label>
              <select
                id="faq-pa"
                disabled={isFormReadOnly}
                value={practiceAreaId}
                onChange={(e) => setPracticeAreaId(e.target.value)}
                className={`mt-1.5 ${INPUT_CLASS}`}
              >
                <option value="">پرسش عمومی سایت</option>
                {practiceAreas.map((pa) => (
                  <option key={pa.id} value={pa.id}>
                    {pa.title}
                  </option>
                ))}
              </select>
            </div>

            {!isFormReadOnly && (
              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void saveFaq('draft')}
                  className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-border-strong px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle disabled:opacity-55"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>پیش‌نویس</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void saveFaq('in_review')}
                  className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-accent/50 bg-accent-soft/45 px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-accent-soft disabled:opacity-55"
                >
                  <Send className="h-3.5 w-3.5 text-accent" />
                  <span>بازبینی</span>
                </button>
                {canPublish && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void saveFaq('published')}
                    className="btn-luxe inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-[var(--radius-sm)] bg-primary px-4 py-1.5 text-xs font-semibold text-ink-inverse shadow-subtle transition-colors hover:bg-primary-hover disabled:opacity-55"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>تأیید و انتشار</span>
                  </button>
                )}
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="w-full rounded-[var(--radius-sm)] border border-border py-1.5 text-xs text-ink-muted transition-colors hover:bg-surface-subtle"
                  >
                    انصراف و ایجاد مورد جدید
                  </button>
                )}
              </div>
            )}
          </div>
        </CmsFormSection>
      </div>

      {/* List */}
      <div className="space-y-4 xl:col-span-7">
        <CmsToolbar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="جستجو در پرسش‌ها..."
          filters={[
            {
              label: 'وضعیت',
              value: statusFilter,
              onChange: setStatusFilter,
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
          }}
          onRefresh={() => void loadFaqs()}
          loading={loading}
        />

        <CmsDataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          loading={loading}
          error={error}
          onRetry={() => void loadFaqs()}
          emptyTitle="پرسش متداولی یافت نشد"
          emptyDescription="اولین پرسش و پاسخ حقوقی را از فرم کنار ثبت کنید."
          renderMobileCard={(row) => {
            const idx = rows.findIndex((r) => r.id === row.id);
            const editable = canProfileEditEntity(profile, 'faq', { status: row.status });
            return (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold text-ink">{row.question}</p>
                    <p className="mt-0.5 text-[11px] text-ink-soft">
                      {row.group_title}
                      {row.practice_area_id ? ` · ${paMap.get(row.practice_area_id) ?? ''}` : ''}
                    </p>
                  </div>
                  <StatusIndicator status={row.status} />
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5">
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] tabular-nums text-ink-soft">
                      ترتیب: {toPersianDigits(row.sort_order)}
                    </span>
                    <button
                      type="button"
                      disabled={idx <= 0 || reorderingId !== null}
                      onClick={() => void moveFaqOrder(idx, -1)}
                      aria-label="انتقال به بالا"
                      className="flex h-7 w-7 items-center justify-center rounded-[4px] border border-border text-ink-soft hover:text-primary disabled:opacity-35"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === rows.length - 1 || reorderingId !== null}
                      onClick={() => void moveFaqOrder(idx, 1)}
                      aria-label="انتقال به پایین"
                      className="flex h-7 w-7 items-center justify-center rounded-[4px] border border-border text-ink-soft hover:text-primary disabled:opacity-35"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEdit(row)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-[var(--radius-sm)] border border-border-strong px-2.5 text-xs font-medium text-ink"
                    >
                      {editable ? <Pencil className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      <span>{editable ? 'ویرایش' : 'مشاهده'}</span>
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(row)}
                        aria-label={`حذف ${row.question}`}
                        className="flex h-[34px] w-[34px] items-center justify-center rounded-[var(--radius-sm)] border border-border text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          }}
        />
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="حذف پرسش متداول"
        message={`آیا از حذف پرسش «${deleteTarget?.question ?? ''}» اطمینان دارید؟`}
        confirmLabel="حذف نهایی"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

/* =========================== TAB 3: TESTIMONIALS MODERATION =========================== */

interface TestimonialRow {
  readonly id: string;
  readonly client_label: string;
  readonly client_role: string;
  readonly quote: string;
  readonly practice_area_id: string | null;
  readonly has_consent: boolean;
  readonly is_approved: boolean;
  readonly status: PublicationStatus;
  readonly updated_at: string;
}

function TestimonialsTab({
  client,
  profile,
  practiceAreas,
  onToast,
  onSessionExpired,
  onDataChanged,
}: PagesAndBlocksManagerProps & { readonly practiceAreas: readonly PracticeAreaOption[] }) {
  const [rows, setRows] = useState<readonly TestimonialRow[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingStatus, setEditingStatus] = useState<PublicationStatus>('draft');
  const [editingIsApproved, setEditingIsApproved] = useState(false);
  const [clientLabel, setClientLabel] = useState('');
  const [clientRole, setClientRole] = useState('');
  const [quote, setQuote] = useState('');
  const [practiceAreaId, setPracticeAreaId] = useState('');
  const [hasConsent, setHasConsent] = useState(false);
  const [isApproved, setIsApproved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<TestimonialRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canCreate = canProfileCreateEntity(profile, 'testimonial');
  const canPublish = canProfilePublishOrArchive(profile);
  const canDelete = canProfileDeleteEntity(profile, 'testimonial');
  const isAdmin = profile.role === 'admin';

  const isFormReadOnly =
    editingId !== null
      ? !canProfileEditEntity(profile, 'testimonial', {
          status: editingStatus,
          isApproved: editingIsApproved,
        })
      : !canCreate;

  const loadTestimonials = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let query = client
        .from('testimonials')
        .select(
          'id, client_label, client_role, quote, practice_area_id, has_consent, is_approved, status, updated_at',
        )
        .order('updated_at', { ascending: false });

      if (profile.role === 'reviewer') {
        query = query.in('status', ['in_review', 'published']);
      }
      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter as PublicationStatus);
      }
      if (search.trim()) {
        const clean = search.trim().replace(/[,%]/g, '');
        query = query.or(`client_label.ilike.%${clean}%,quote.ilike.%${clean}%`);
      }

      const { data, error: err } = await query;
      if (err) {
        if (isSessionExpiredError(err)) {
          await onSessionExpired();
          return;
        }
        throw err;
      }
      setRows(data ?? []);
    } catch (err) {
      setError(mapAuthErrorToPersian(err));
    } finally {
      setLoading(false);
    }
  }, [client, onSessionExpired, profile.role, search, statusFilter]);

  useEffect(() => {
    void loadTestimonials();
  }, [loadTestimonials]);

  function resetForm() {
    setEditingId(null);
    setEditingStatus('draft');
    setEditingIsApproved(false);
    setClientLabel('');
    setClientRole('');
    setQuote('');
    setPracticeAreaId('');
    setHasConsent(false);
    setIsApproved(false);
    setFormError(null);
  }

  function startEdit(row: TestimonialRow) {
    setEditingId(row.id);
    setEditingStatus(row.status);
    setEditingIsApproved(row.is_approved);
    setClientLabel(row.client_label);
    setClientRole(row.client_role);
    setQuote(row.quote);
    setPracticeAreaId(row.practice_area_id ?? '');
    setHasConsent(row.has_consent);
    setIsApproved(row.is_approved);
    setFormError(null);
  }

  async function saveTestimonial(targetStatus: PublicationStatus) {
    setFormError(null);
    if (isFormReadOnly) return;
    if ((targetStatus === 'published' || targetStatus === 'archived') && !canPublish) {
      setFormError('تأیید نهایی و انتشار دیدگاه موکلان منحصراً در اختیار مدیر سامانه است.');
      return;
    }
    if (clientLabel.trim().length < 2 || quote.trim().length < 10) {
      setFormError('نام/عنوان موکل و متن دیدگاه (حداقل ۱۰ نویسه) الزامی است.');
      return;
    }
    if (targetStatus === 'published' && !hasConsent) {
      setFormError('برای انتشار عمومی دیدگاه، تأیید رضایت کتبی موکل (has_consent) الزامی است.');
      return;
    }

    const nowIso = new Date().toISOString();
    // Enforce Migration 005 RLS: only admin can set is_approved = true
    const finalApproved = isAdmin
      ? targetStatus === 'published'
        ? true
        : isApproved
      : false;

    setSaving(true);
    try {
      const payload = {
        client_label: clientLabel.trim(),
        client_role: clientRole.trim(),
        quote: quote.trim(),
        practice_area_id: practiceAreaId || null,
        has_consent: hasConsent,
        is_approved: finalApproved,
        status: targetStatus,
        ...(isAdmin && finalApproved
          ? { approved_by: profile.id, approved_at: nowIso }
          : {}),
      };

      let testimonialId = editingId;
      if (testimonialId) {
        const { error: updateErr } = await client
          .from('testimonials')
          .update(payload)
          .eq('id', testimonialId);
        if (updateErr) {
          if (isSessionExpiredError(updateErr)) {
            await onSessionExpired();
            return;
          }
          throw updateErr;
        }
      } else {
        const { data: inserted, error: insertErr } = await client
          .from('testimonials')
          .insert({
            client_label: payload.client_label,
            client_role: payload.client_role,
            quote: payload.quote,
            practice_area_id: payload.practice_area_id,
            has_consent: payload.has_consent,
            is_approved: payload.is_approved,
            status: payload.status,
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
        testimonialId = inserted.id;
      }

      await logAdminActivity(
        client,
        profile.id,
        targetStatus === 'published' ? 'approve_publish' : editingId ? 'update' : 'create',
        'testimonials',
        testimonialId,
        { clientLabel: clientLabel.trim(), isApproved: finalApproved, status: targetStatus },
      );

      onToast(
        'success',
        targetStatus === 'published'
          ? 'دیدگاه موکل تأیید و منتشر شد'
          : 'دیدگاه موکل با موفقیت ذخیره شد',
      );
      resetForm();
      onDataChanged?.();
      await loadTestimonials();
    } catch (err) {
      const msg = mapAuthErrorToPersian(err);
      setFormError(msg);
      onToast('error', 'ذخیره دیدگاه انجام نشد', msg);
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || !canDelete) return;
    setDeleting(true);
    try {
      const { error: delErr } = await client
        .from('testimonials')
        .delete()
        .eq('id', deleteTarget.id);
      if (delErr) {
        if (isSessionExpiredError(delErr)) {
          await onSessionExpired();
          return;
        }
        throw delErr;
      }
      await logAdminActivity(client, profile.id, 'delete', 'testimonials', deleteTarget.id, {
        clientLabel: deleteTarget.client_label,
      });
      onToast('success', 'دیدگاه با موفقیت حذف شد');
      if (editingId === deleteTarget.id) resetForm();
      setDeleteTarget(null);
      onDataChanged?.();
      await loadTestimonials();
    } catch (err) {
      onToast('error', 'حذف دیدگاه انجام نشد', mapAuthErrorToPersian(err));
    } finally {
      setDeleting(false);
    }
  }

  const columns: readonly CmsTableColumn<TestimonialRow>[] = [
    {
      key: 'client',
      header: 'موکل و متن دیدگاه',
      render: (row) => (
        <div className="min-w-[220px]">
          <p className="font-medium text-ink">
            {row.client_label}
            {row.client_role ? (
              <span className="ms-1.5 text-xs font-normal text-ink-soft">
                ({row.client_role})
              </span>
            ) : null}
          </p>
          <p className="mt-1 line-clamp-2 text-xs leading-5 text-ink-muted">{row.quote}</p>
        </div>
      ),
    },
    {
      key: 'moderation',
      header: 'رضایت و تأیید',
      render: (row) => (
        <div className="space-y-0.5 text-[11px]">
          <p className={row.has_consent ? 'text-primary' : 'text-amber-800'}>
            {row.has_consent ? 'رضایت کتبی ثبت شده' : 'فاقد تأیید رضایت'}
          </p>
          <p className={row.is_approved ? 'text-primary' : 'text-ink-soft'}>
            {row.is_approved ? 'تأیید رسمی مدیر' : 'تأییدنشده'}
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
      key: 'actions',
      header: 'عملیات',
      className: 'w-28',
      render: (row) => {
        const editable = canProfileEditEntity(profile, 'testimonial', {
          status: row.status,
          isApproved: row.is_approved,
        });
        return (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => startEdit(row)}
              title={editable ? 'بررسی و ویرایش' : 'مشاهده'}
              aria-label={editable ? `ویرایش دیدگاه ${row.client_label}` : `مشاهده دیدگاه ${row.client_label}`}
              className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-border text-ink-muted transition-colors hover:border-primary/40 hover:bg-surface-subtle hover:text-primary"
            >
              {editable ? <Pencil className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
            {canDelete && (
              <button
                type="button"
                onClick={() => setDeleteTarget(row)}
                title="حذف"
                aria-label={`حذف دیدگاه ${row.client_label}`}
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

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      <div className="xl:col-span-5">
        <CmsFormSection
          title={editingId ? 'بررسی و ویرایش دیدگاه موکل' : 'ثبت دیدگاه جدید برای بررسی'}
          description="مطابق استانداردهای اخلاق حرفه‌ای وکالت، دیدگاه‌ها تنها پس از ثبت رضایت موکل و تأیید مدیر منتشر می‌شوند."
        >
          {formError && (
            <div
              role="alert"
              className="mb-4 rounded-[var(--radius-sm)] border border-red-900/25 bg-red-50 px-3.5 py-2.5 text-xs text-red-900"
            >
              {formError}
            </div>
          )}

          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="test-label" className={LABEL_CLASS}>
                  نام یا عنوان ناشناس موکل *
                </label>
                <input
                  id="test-label"
                  type="text"
                  disabled={isFormReadOnly}
                  value={clientLabel}
                  onChange={(e) => setClientLabel(e.target.value)}
                  placeholder="مثال: مدیرعامل شرکت تولیدی الف."
                  className={`mt-1.5 ${INPUT_CLASS}`}
                />
              </div>
              <div>
                <label htmlFor="test-role" className={LABEL_CLASS}>
                  سمت یا نوع پرونده
                </label>
                <input
                  id="test-role"
                  type="text"
                  disabled={isFormReadOnly}
                  value={clientRole}
                  onChange={(e) => setClientRole(e.target.value)}
                  placeholder="پرونده داوری بازرگانی"
                  className={`mt-1.5 ${INPUT_CLASS}`}
                />
              </div>
            </div>

            <div>
              <label htmlFor="test-quote" className={LABEL_CLASS}>
                متن دیدگاه موکل *
              </label>
              <textarea
                id="test-quote"
                rows={4}
                disabled={isFormReadOnly}
                value={quote}
                onChange={(e) => setQuote(e.target.value)}
                className={`mt-1.5 ${INPUT_CLASS}`}
              />
            </div>

            <div>
              <label htmlFor="test-pa" className={LABEL_CLASS}>
                حوزه تخصصی مرتبط
              </label>
              <select
                id="test-pa"
                disabled={isFormReadOnly}
                value={practiceAreaId}
                onChange={(e) => setPracticeAreaId(e.target.value)}
                className={`mt-1.5 ${INPUT_CLASS}`}
              >
                <option value="">عمومی</option>
                {practiceAreas.map((pa) => (
                  <option key={pa.id} value={pa.id}>
                    {pa.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2.5 border-t border-border pt-3">
              <label className="flex items-start gap-2 text-xs text-ink">
                <input
                  type="checkbox"
                  disabled={isFormReadOnly}
                  checked={hasConsent}
                  onChange={(e) => setHasConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-primary"
                />
                <span>رضایت صریح موکل برای انتشار عمومی (با حفظ محرمانگی) اخذ شده است.</span>
              </label>

              <label className="flex items-start gap-2 text-xs text-ink">
                <input
                  type="checkbox"
                  disabled={!isAdmin || isFormReadOnly}
                  checked={isApproved}
                  onChange={(e) => setIsApproved(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-primary"
                />
                <span>
                  <span className="inline-flex items-center gap-1 font-medium">
                    <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                    تأیید رسمی مدیر برای نمایش عمومی
                  </span>
                  {!isAdmin && (
                    <span className={HINT_CLASS}>
                      تأیید نهایی دیدگاه منحصراً توسط مدیر سامانه انجام می‌شود.
                    </span>
                  )}
                </span>
              </label>
            </div>

            {!isFormReadOnly && (
              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void saveTestimonial('draft')}
                  className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-border-strong px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle disabled:opacity-55"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>پیش‌نویس</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void saveTestimonial('in_review')}
                  className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-accent/50 bg-accent-soft/45 px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-accent-soft disabled:opacity-55"
                >
                  <Send className="h-3.5 w-3.5 text-accent" />
                  <span>ارسال برای بازبینی</span>
                </button>
                {canPublish && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void saveTestimonial('published')}
                    className="btn-luxe inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-[var(--radius-sm)] bg-primary px-4 py-1.5 text-xs font-semibold text-ink-inverse shadow-subtle transition-colors hover:bg-primary-hover disabled:opacity-55"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>تأیید رسمی و انتشار دیدگاه</span>
                  </button>
                )}
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="w-full rounded-[var(--radius-sm)] border border-border py-1.5 text-xs text-ink-muted transition-colors hover:bg-surface-subtle"
                  >
                    انصراف و ثبت دیدگاه جدید
                  </button>
                )}
              </div>
            )}
          </div>
        </CmsFormSection>
      </div>

      <div className="space-y-4 xl:col-span-7">
        <CmsToolbar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="جستجو در نام موکل یا متن دیدگاه..."
          filters={[
            {
              label: 'وضعیت',
              value: statusFilter,
              onChange: setStatusFilter,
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
          }}
          onRefresh={() => void loadTestimonials()}
          loading={loading}
        />

        <CmsDataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          loading={loading}
          error={error}
          onRetry={() => void loadTestimonials()}
          emptyTitle="دیدگاهی ثبت نشده است"
          emptyDescription="دیدگاه‌های موکلان پس از ثبت و تأیید مدیر در سایت نمایش داده می‌شوند."
          renderMobileCard={(row) => {
            const editable = canProfileEditEntity(profile, 'testimonial', {
              status: row.status,
              isApproved: row.is_approved,
            });
            return (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold text-ink">
                      {row.client_label}
                      {row.client_role ? (
                        <span className="ms-1.5 text-xs font-normal text-ink-soft">
                          ({row.client_role})
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-1 line-clamp-2 text-xs leading-5 text-ink-muted">{row.quote}</p>
                  </div>
                  <StatusIndicator status={row.status} />
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px]">
                  <span className={row.has_consent ? 'text-primary' : 'text-amber-800'}>
                    {row.has_consent ? 'رضایت کتبی ثبت شده' : 'فاقد تأیید رضایت'}
                  </span>
                  <span className={row.is_approved ? 'text-primary' : 'text-ink-soft'}>
                    {row.is_approved ? 'تأیید رسمی مدیر' : 'تأییدنشده'}
                  </span>
                </div>
                <div className="flex items-center gap-2 border-t border-border pt-2.5">
                  <button
                    type="button"
                    onClick={() => startEdit(row)}
                    className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-border-strong bg-canvas/40 px-3 text-xs font-medium text-ink transition-colors hover:border-primary/40 hover:text-primary"
                  >
                    {editable ? <Pencil className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    <span>{editable ? 'بررسی و ویرایش' : 'مشاهده'}</span>
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(row)}
                      aria-label={`حذف دیدگاه ${row.client_label}`}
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
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="حذف دیدگاه موکل"
        message={`آیا از حذف دیدگاه «${deleteTarget?.client_label ?? ''}» اطمینان دارید؟`}
        confirmLabel="حذف نهایی"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

/* =========================== COMBINED SHELL =========================== */

export function PagesAndBlocksManager(props: PagesAndBlocksManagerProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('pages');
  const [practiceAreas, setPracticeAreas] = useState<readonly PracticeAreaOption[]>([]);

  useEffect(() => {
    let active = true;
    void props.client
      .from('practice_areas')
      .select('id, title')
      .order('display_order', { ascending: true })
      .then(({ data }) => {
        if (active && data) {
          setPracticeAreas(data);
        }
      });
    return () => {
      active = false;
    };
  }, [props.client]);

  const tabs: readonly {
    readonly id: ActiveTab;
    readonly label: string;
    readonly Icon: typeof FileText;
  }[] = [
    { id: 'pages', label: 'صفحات ثابت (درباره ما، تماس...)', Icon: FileText },
    { id: 'faqs', label: 'سوالات متداول (FAQ)', Icon: HelpCircle },
    { id: 'testimonials', label: 'دیدگاه‌های موکلان', Icon: MessageSquareQuote },
  ];

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <CmsPageHeader
          title="صفحات سایت و بخش‌های معرفی"
          description="مدیریت صفحات ثابت (درباره موسسه، تماس با ما)، پرسش‌های متداول و بررسی دیدگاه‌های موکلان."
        />

        <div
          role="tablist"
          aria-label="زیربخش‌های صفحات سایت"
          className="inline-flex w-full flex-wrap gap-1.5 rounded-[var(--radius-md)] border border-border bg-surface p-1.5 shadow-subtle sm:w-auto"
        >
          {tabs.map(({ id, label, Icon }) => {
            const selected = activeTab === id;
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={selected}
                onClick={() => setActiveTab(id)}
                className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-2 rounded-[var(--radius-sm)] px-3.5 py-2 text-xs font-medium transition-colors sm:flex-initial ${
                  selected
                    ? 'bg-primary text-ink-inverse shadow-subtle'
                    : 'text-ink-muted hover:bg-surface-subtle hover:text-ink'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {activeTab === 'pages' && <StaticPagesTab {...props} />}
      {activeTab === 'faqs' && <FaqsTab {...props} practiceAreas={practiceAreas} />}
      {activeTab === 'testimonials' && (
        <TestimonialsTab {...props} practiceAreas={practiceAreas} />
      )}
    </div>
  );
}
