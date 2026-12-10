import { useCallback, useEffect, useState, type SyntheticEvent } from 'react';
import { Loader2, Pencil, Save, Trash2, X } from 'lucide-react';
import type { TypedSupabaseClient } from '@/lib/supabase/client';
import type { CategoryScope } from '@/types/supabase';
import { toPersianDigits } from '@/lib/formatters';
import { formatPersianDateTime, isSessionExpiredError, mapAuthErrorToPersian } from '../../authUtils';
import {
  canProfileCreateEntity,
  canProfileDeleteEntity,
  canProfileEditEntity,
  isValidCmsSlug,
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
  INPUT_CLASS,
  LABEL_CLASS,
  type CmsTableColumn,
} from './CmsPrimitives';
import type { ToastTone } from './ToastRegion';

interface TaxonomyManagerProps {
  readonly mode: 'categories' | 'tags';
  readonly client: TypedSupabaseClient;
  readonly profile: AdminUserProfile;
  readonly onToast: (tone: ToastTone, title: string, detail?: string) => void;
  readonly onSessionExpired: () => Promise<void>;
  readonly onDataChanged?: () => void;
}

interface CategoryRow {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly scope: CategoryScope;
  readonly sort_order: number;
  readonly description: string | null;
  readonly updated_at: string;
}

interface TagRow {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly updated_at: string;
}

const SCOPE_LABELS: Readonly<Record<CategoryScope, string>> = {
  article: 'مقالات حقوقی',
  blog: 'وبلاگ',
  video: 'ویدئوهای آموزشی',
  shared: 'مشترک (همه بخش‌ها)',
};

export function TaxonomyManager({
  mode,
  client,
  profile,
  onToast,
  onSessionExpired,
  onDataChanged,
}: TaxonomyManagerProps) {
  const isCategories = mode === 'categories';
  const entityKind = isCategories ? 'category' : 'tag';

  const [categories, setCategories] = useState<readonly CategoryRow[]>([]);
  const [tags, setTags] = useState<readonly TagRow[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [scope, setScope] = useState<CategoryScope>('article');
  const [sortOrder, setSortOrder] = useState(0);
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<{ readonly id: string; readonly name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canWrite = canProfileCreateEntity(profile, entityKind) && canProfileEditEntity(profile, entityKind);
  const canDelete = canProfileDeleteEntity(profile, entityKind);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (isCategories) {
        let query = client
          .from('categories')
          .select('id, name, slug, scope, sort_order, description, updated_at')
          .order('sort_order', { ascending: true });
        if (search.trim()) {
          const clean = search.trim().replace(/[,%]/g, '');
          query = query.or(`name.ilike.%${clean}%,slug.ilike.%${clean}%`);
        }
        const { data, error: err } = await query;
        if (err) {
          if (isSessionExpiredError(err)) {
            await onSessionExpired();
            return;
          }
          throw err;
        }
        setCategories(data ?? []);
      } else {
        let query = client
          .from('tags')
          .select('id, name, slug, updated_at')
          .order('updated_at', { ascending: false });
        if (search.trim()) {
          const clean = search.trim().replace(/[,%]/g, '');
          query = query.or(`name.ilike.%${clean}%,slug.ilike.%${clean}%`);
        }
        const { data, error: err } = await query;
        if (err) {
          if (isSessionExpiredError(err)) {
            await onSessionExpired();
            return;
          }
          throw err;
        }
        setTags(data ?? []);
      }
    } catch (err) {
      setError(mapAuthErrorToPersian(err));
    } finally {
      setLoading(false);
    }
  }, [client, isCategories, onSessionExpired, search]);

  useEffect(() => {
    resetForm();
    void loadData();
  }, [loadData, mode]);

  function resetForm() {
    setEditingId(null);
    setName('');
    setSlug('');
    setScope('article');
    setSortOrder(0);
    setDescription('');
    setFormError(null);
  }

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    if (!canWrite) return;

    const cleanName = name.trim();
    const cleanSlug = (slug.trim() || slugifyText(cleanName)).trim();
    if (cleanName.length < 2) {
      setFormError('نام باید حداقل ۲ نویسه باشد.');
      return;
    }
    if (!isValidCmsSlug(cleanSlug)) {
      setFormError('شناسه نشانی (Slug) معتبر نیست.');
      return;
    }

    setSaving(true);
    try {
      if (isCategories) {
        const payload = {
          name: cleanName,
          slug: cleanSlug,
          scope,
          sort_order: Number.isFinite(sortOrder) ? sortOrder : 0,
          description: description.trim(),
        };
        if (editingId) {
          const { error: err } = await client
            .from('categories')
            .update(payload)
            .eq('id', editingId);
          if (err) throw err;
          await logAdminActivity(client, profile.id, 'update', 'categories', editingId, { name: cleanName });
        } else {
          const { data: ins, error: err } = await client
            .from('categories')
            .insert(payload)
            .select('id')
            .single();
          if (err) throw err;
          await logAdminActivity(client, profile.id, 'create', 'categories', ins.id, { name: cleanName });
        }
      } else {
        const payload = { name: cleanName, slug: cleanSlug };
        if (editingId) {
          const { error: err } = await client.from('tags').update(payload).eq('id', editingId);
          if (err) throw err;
          await logAdminActivity(client, profile.id, 'update', 'tags', editingId, { name: cleanName });
        } else {
          const { data: ins, error: err } = await client
            .from('tags')
            .insert(payload)
            .select('id')
            .single();
          if (err) throw err;
          await logAdminActivity(client, profile.id, 'create', 'tags', ins.id, { name: cleanName });
        }
      }

      onToast(
        'success',
        editingId
          ? `${isCategories ? 'دسته‌بندی' : 'برچسب'} با موفقیت ویرایش شد`
          : `${isCategories ? 'دسته‌بندی' : 'برچسب'} جدید ثبت شد`,
      );
      resetForm();
      onDataChanged?.();
      await loadData();
    } catch (err) {
      if (isSessionExpiredError(err)) {
        await onSessionExpired();
        return;
      }
      const msg = mapAuthErrorToPersian(err);
      setFormError(msg);
      onToast('error', 'خطا در ذخیره', msg);
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || !canDelete) return;
    setDeleting(true);
    try {
      const table = isCategories ? 'categories' : 'tags';
      const { error: delErr } = await client.from(table).delete().eq('id', deleteTarget.id);
      if (delErr) {
        if (isSessionExpiredError(delErr)) {
          await onSessionExpired();
          return;
        }
        throw delErr;
      }
      await logAdminActivity(client, profile.id, 'delete', table, deleteTarget.id, {
        name: deleteTarget.name,
      });
      onToast('success', `${isCategories ? 'دسته‌بندی' : 'برچسب'} حذف شد`);
      setDeleteTarget(null);
      if (editingId === deleteTarget.id) resetForm();
      onDataChanged?.();
      await loadData();
    } catch (err) {
      onToast('error', 'حذف انجام نشد', mapAuthErrorToPersian(err));
    } finally {
      setDeleting(false);
    }
  }

  const categoryColumns: readonly CmsTableColumn<CategoryRow>[] = [
    {
      key: 'name',
      header: 'نام دسته‌بندی',
      render: (row) => (
        <div>
          <p className="font-medium text-ink">{row.name}</p>
          <p dir="ltr" className="text-right text-[11px] text-ink-soft">
            {row.slug}
          </p>
        </div>
      ),
    },
    {
      key: 'scope',
      header: 'بخش مرتبط',
      render: (row) => <span className="text-xs text-ink-muted">{SCOPE_LABELS[row.scope]}</span>,
    },
    {
      key: 'order',
      header: 'ترتیب',
      render: (row) => <span className="text-xs tabular-nums text-ink-soft">{toPersianDigits(row.sort_order)}</span>,
    },
    {
      key: 'actions',
      header: 'عملیات',
      className: 'w-28',
      render: (row) => (
        <div className="flex items-center gap-1.5">
          {canWrite && (
            <button
              type="button"
              onClick={() => {
                setEditingId(row.id);
                setName(row.name);
                setSlug(row.slug);
                setScope(row.scope);
                setSortOrder(row.sort_order);
                setDescription(row.description ?? '');
              }}
              aria-label={`ویرایش ${row.name}`}
              className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-border text-ink-muted transition-colors hover:border-primary/40 hover:bg-surface-subtle hover:text-primary"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => setDeleteTarget({ id: row.id, name: row.name })}
              aria-label={`حذف ${row.name}`}
              className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-border text-red-700 transition-colors hover:border-red-900/35 hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  const tagColumns: readonly CmsTableColumn<TagRow>[] = [
    {
      key: 'name',
      header: 'عنوان برچسب',
      render: (row) => <span className="font-medium text-ink">{row.name}</span>,
    },
    {
      key: 'slug',
      header: 'شناسه (Slug)',
      render: (row) => (
        <span dir="ltr" className="text-xs text-ink-muted">
          {row.slug}
        </span>
      ),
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
      className: 'w-28',
      render: (row) => (
        <div className="flex items-center gap-1.5">
          {canWrite && (
            <button
              type="button"
              onClick={() => {
                setEditingId(row.id);
                setName(row.name);
                setSlug(row.slug);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-border text-ink-muted hover:border-primary/40 hover:text-primary"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => setDeleteTarget({ id: row.id, name: row.name })}
              className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-border text-red-700 hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <CmsPageHeader
        title={isCategories ? 'مدیریت دسته‌بندی‌ها' : 'مدیریت برچسب‌ها'}
        description={
          isCategories
            ? 'سازمان‌دهی موضوعی مقالات حقوقی، مطالب وبلاگ و ویدئوهای آموزشی.'
            : 'تعریف برچسب‌های مشترک برای پیوند و جستجوی دقیق محتوای حقوقی.'
        }
        count={isCategories ? categories.length : tags.length}
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {canWrite && (
          <div className="xl:col-span-4">
            <CmsFormSection
              title={
                editingId
                  ? `ویرایش ${isCategories ? 'دسته‌بندی' : 'برچسب'}`
                  : `افزودن ${isCategories ? 'دسته‌بندی' : 'برچسب'} جدید`
              }
            >
              <form onSubmit={handleSubmit} className="space-y-3.5">
                {editingId && (
                  <div className="flex items-center justify-between rounded-[var(--radius-sm)] border border-accent/35 bg-accent-soft/45 px-3 py-2 text-xs text-ink">
                    <span>در حال ویرایش مورد انتخاب‌شده</span>
                    <button
                      type="button"
                      onClick={resetForm}
                      className="inline-flex items-center gap-1 font-medium text-ink-muted hover:text-ink"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>انصراف</span>
                    </button>
                  </div>
                )}

                {formError && (
                  <div
                    role="alert"
                    className="rounded-[var(--radius-sm)] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900"
                  >
                    {formError}
                  </div>
                )}
              <div>
                <label htmlFor="tax-name" className={LABEL_CLASS}>
                  نام *
                </label>
                <input
                  id="tax-name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    const val = e.target.value;
                    setName(val);
                    if (!editingId) setSlug(slugifyText(val));
                  }}
                  className={`mt-1.5 ${INPUT_CLASS}`}
                />
              </div>

              <div>
                <label htmlFor="tax-slug" className={LABEL_CLASS}>
                  شناسه (Slug) *
                </label>
                <input
                  id="tax-slug"
                  type="text"
                  dir="ltr"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  className={`mt-1.5 text-left ${INPUT_CLASS}`}
                />
              </div>

              {isCategories && (
                <>
                  <div>
                    <label htmlFor="tax-scope" className={LABEL_CLASS}>
                      محدوده کاربرد
                    </label>
                    <select
                      id="tax-scope"
                      value={scope}
                      onChange={(e) => setScope(e.target.value as CategoryScope)}
                      className={`mt-1.5 ${INPUT_CLASS}`}
                    >
                      <option value="article">مقالات حقوقی</option>
                      <option value="blog">وبلاگ</option>
                      <option value="video">ویدئوهای آموزشی</option>
                      <option value="shared">مشترک (همه بخش‌ها)</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="tax-order" className={LABEL_CLASS}>
                      ترتیب نمایش
                    </label>
                    <input
                      id="tax-order"
                      type="number"
                      dir="ltr"
                      value={sortOrder}
                      onChange={(e) => setSortOrder(Number(e.target.value))}
                      className={`mt-1.5 text-left ${INPUT_CLASS}`}
                    />
                  </div>

                  <div>
                    <label htmlFor="tax-desc" className={LABEL_CLASS}>
                      توضیح کوتاه (اختیاری)
                    </label>
                    <textarea
                      id="tax-desc"
                      rows={2}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className={`mt-1.5 ${INPUT_CLASS}`}
                    />
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={saving}
                className="btn-luxe flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-primary px-4 py-2 text-xs font-semibold text-ink-inverse hover:bg-primary-hover disabled:opacity-55"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>{editingId ? 'ذخیره تغییرات' : 'ثبت در پایگاه داده'}</span>
              </button>
              </form>
            </CmsFormSection>
          </div>
        )}

        <div className={canWrite ? 'space-y-4 xl:col-span-8' : 'space-y-4 xl:col-span-12'}>
          <CmsToolbar
            searchValue={search}
            searchPlaceholder={isCategories ? 'جستجو در دسته‌بندی‌ها...' : 'جستجو در برچسب‌ها...'}
            onSearchChange={setSearch}
            onResetFilters={search ? () => setSearch('') : undefined}
            onRefresh={() => void loadData()}
            loading={loading}
          />

          {isCategories ? (
            <CmsDataTable
              columns={categoryColumns}
              rows={categories}
              loading={loading}
              error={error}
              emptyTitle="دسته‌بندی ثبت نشده است"
              emptyDescription="از فرم کنار صفحه اولین دسته‌بندی موضوعی را ایجاد کنید."
              onRetry={() => void loadData()}
              renderMobileCard={(row) => (
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink">{row.name}</p>
                      <p dir="ltr" className="text-right text-[11px] text-ink-soft">
                        {row.slug}
                      </p>
                    </div>
                    <span className="text-xs text-ink-muted">{SCOPE_LABELS[row.scope]}</span>
                  </div>
                  <div className="flex items-center justify-between border-t border-border pt-2.5">
                    <span className="text-[11px] tabular-nums text-ink-soft">
                      ترتیب: {toPersianDigits(row.sort_order)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {canWrite && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(row.id);
                            setName(row.name);
                            setSlug(row.slug);
                            setScope(row.scope);
                            setSortOrder(row.sort_order);
                            setDescription(row.description ?? '');
                          }}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-[var(--radius-sm)] border border-border px-2.5 text-xs text-ink hover:bg-surface-subtle"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>ویرایش</span>
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ id: row.id, name: row.name })}
                          className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-[var(--radius-sm)] border border-border text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            />
          ) : (
            <CmsDataTable
              columns={tagColumns}
              rows={tags}
              loading={loading}
              error={error}
              emptyTitle="برچسبی ثبت نشده است"
              emptyDescription="از فرم کنار صفحه اولین برچسب را ایجاد کنید."
              onRetry={() => void loadData()}
              renderMobileCard={(row) => (
                <div className="space-y-2.5">
                  <div>
                    <p className="text-sm font-semibold text-ink">{row.name}</p>
                    <p dir="ltr" className="text-right text-[11px] text-ink-soft">
                      {row.slug}
                    </p>
                  </div>
                  <div className="flex items-center justify-between border-t border-border pt-2.5">
                    <span className="text-[11px] tabular-nums text-ink-soft">
                      {formatPersianDateTime(row.updated_at)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {canWrite && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(row.id);
                            setName(row.name);
                            setSlug(row.slug);
                          }}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-[var(--radius-sm)] border border-border px-2.5 text-xs text-ink hover:bg-surface-subtle"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>ویرایش</span>
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ id: row.id, name: row.name })}
                          className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-[var(--radius-sm)] border border-border text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            />
          )}
        </div>
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title={`حذف ${isCategories ? 'دسته‌بندی' : 'برچسب'}`}
        description={`آیا از حذف «${deleteTarget?.name ?? ''}» اطمینان دارید؟`}
        confirmLabel="حذف دائمی"
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
