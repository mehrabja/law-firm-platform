import { type ChangeEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  Lock,
  Pencil,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { TypedSupabaseClient } from '@/lib/supabase/client';
import { toPersianDigits } from '@/lib/formatters';
import {
  formatPersianDateTime,
  isSessionExpiredError,
  mapAuthErrorToPersian,
} from '../../authUtils';
import {
  buildStorageObjectPath,
  canProfileCreateEntity,
  canProfileDeleteEntity,
  canProfileEditEntity,
  formatFileSizeFa,
  logAdminActivity,
  validateMediaUploadFile,
} from '../../cmsUtils';
import type { AdminUserProfile } from '../../types';
import {
  CmsPageHeader,
  CmsPagination,
  CmsToolbar,
  ConfirmDialog,
  INPUT_CLASS,
  LABEL_CLASS,
} from './CmsPrimitives';
import type { ToastTone } from './ToastRegion';

interface MediaManagerProps {
  readonly client: TypedSupabaseClient;
  readonly profile: AdminUserProfile;
  readonly onToast: (tone: ToastTone, title: string, detail?: string) => void;
  readonly onSessionExpired: () => Promise<void>;
  readonly onDataChanged?: () => void;
}

type BucketScope = 'public-media' | 'private-documents';

interface MediaRow {
  readonly id: string;
  readonly bucket_id: BucketScope;
  readonly storage_path: string;
  readonly file_name: string;
  readonly mime_type: string;
  readonly size_bytes: number;
  readonly alt_text: string;
  readonly caption: string | null;
  readonly uploaded_by: string | null;
  readonly created_at: string;
}

const PAGE_SIZE = 12;

export function MediaManager({
  client,
  profile,
  onToast,
  onSessionExpired,
  onDataChanged,
}: MediaManagerProps) {
  const canAccessPrivate = profile.role === 'admin' || profile.role === 'lawyer';
  const canUpload = canProfileCreateEntity(profile, 'media');
  const canDelete = canProfileDeleteEntity(profile, 'media');

  const [activeBucket, setActiveBucket] = useState<BucketScope>('public-media');
  const [rows, setRows] = useState<readonly MediaRow[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadAltText, setUploadAltText] = useState('');
  const [uploadCaption, setUploadCaption] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [editingItem, setEditingItem] = useState<MediaRow | null>(null);
  const [editAlt, setEditAlt] = useState('');
  const [editCaption, setEditCaption] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [signedUrlLoadingId, setSignedUrlLoadingId] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<MediaRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadMedia = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      let query = client
        .from('media_metadata')
        .select(
          'id, bucket_id, storage_path, file_name, mime_type, size_bytes, alt_text, caption, uploaded_by, created_at',
          { count: 'exact' },
        )
        .eq('bucket_id', activeBucket)
        .order('created_at', { ascending: false })
        .range(from, to);

      if (activeBucket === 'private-documents' && profile.role === 'lawyer') {
        query = query.eq('uploaded_by', profile.id);
      }

      if (search.trim()) {
        const clean = search.trim().replace(/[,%]/g, '');
        query = query.or(`file_name.ilike.%${clean}%,alt_text.ilike.%${clean}%`);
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
  }, [activeBucket, client, onSessionExpired, page, profile.id, profile.role, search]);

  useEffect(() => {
    void loadMedia();
  }, [loadMedia]);

  function getPublicUrl(storagePath: string): string {
    return client.storage.from('public-media').getPublicUrl(storagePath).data.publicUrl;
  }

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadError(null);

    const validation = validateMediaUploadFile(file, activeBucket);
    if (!validation.valid) {
      setUploadError(validation.error);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setUploading(true);
    setUploadProgress(20);
    try {
      const storagePath = buildStorageObjectPath(activeBucket, profile.id, file.name);
      setUploadProgress(45);

      const { error: uploadErr } = await client.storage
        .from(activeBucket)
        .upload(storagePath, file, {
          contentType: file.type,
          upsert: false,
        });

      if (uploadErr) {
        if (isSessionExpiredError(uploadErr)) {
          await onSessionExpired();
          return;
        }
        throw uploadErr;
      }

      setUploadProgress(78);

      const { data: metaRow, error: metaErr } = await client
        .from('media_metadata')
        .insert({
          bucket_id: activeBucket,
          storage_path: storagePath,
          file_name: file.name,
          mime_type: file.type,
          size_bytes: file.size,
          alt_text: uploadAltText.trim() || file.name.replace(/\.[^.]+$/, ''),
          caption: uploadCaption.trim() || null,
          visibility: activeBucket === 'public-media' ? 'public' : 'private',
          uploaded_by: profile.id,
        })
        .select('id')
        .single();

      if (metaErr) {
        // Roll back storage file if metadata insert fails (admin only or own file)
        await client.storage.from(activeBucket).remove([storagePath]);
        throw metaErr;
      }

      setUploadProgress(100);
      await logAdminActivity(client, profile.id, 'upload', 'media_metadata', metaRow.id, {
        bucket: activeBucket,
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
      });

      setUploadAltText('');
      setUploadCaption('');
      onToast('success', 'فایل با موفقیت در Supabase Storage بارگذاری شد');
      onDataChanged?.();
      setPage(1);
      await loadMedia();
    } catch (err) {
      const msg = mapAuthErrorToPersian(err);
      setUploadError(msg);
      onToast('error', 'بارگذاری فایل انجام نشد', msg);
    } finally {
      setUploading(false);
      setTimeout(() => setUploadProgress(0), 500);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  function openEditModal(item: MediaRow) {
    setEditingItem(item);
    setEditAlt(item.alt_text);
    setEditCaption(item.caption ?? '');
  }

  async function handleSaveMetadata() {
    if (!editingItem) return;
    setSavingEdit(true);
    try {
      const { error: updateErr } = await client
        .from('media_metadata')
        .update({
          alt_text: editAlt.trim() || editingItem.file_name,
          caption: editCaption.trim() || null,
        })
        .eq('id', editingItem.id);

      if (updateErr) {
        if (isSessionExpiredError(updateErr)) {
          await onSessionExpired();
          return;
        }
        throw updateErr;
      }

      await logAdminActivity(client, profile.id, 'update', 'media_metadata', editingItem.id, {
        altText: editAlt.trim(),
      });
      onToast('success', 'اطلاعات توصیفی فایل ذخیره شد');
      setEditingItem(null);
      await loadMedia();
    } catch (err) {
      onToast('error', 'ذخیره تغییرات انجام نشد', mapAuthErrorToPersian(err));
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleCopyPublicUrl(item: MediaRow) {
    const url = getPublicUrl(item.storage_path);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(item.id);
      onToast('success', 'نشانی عمومی فایل کپی شد');
      setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 2000);
    } catch {
      onToast('info', 'نشانی عمومی فایل', url);
    }
  }

  async function handleOpenPrivateSignedUrl(item: MediaRow) {
    setSignedUrlLoadingId(item.id);
    try {
      const { data, error: signErr } = await client.storage
        .from('private-documents')
        .createSignedUrl(item.storage_path, 60);
      if (signErr) {
        if (isSessionExpiredError(signErr)) {
          await onSessionExpired();
          return;
        }
        throw signErr;
      }
      if (data?.signedUrl) {
        try {
          await navigator.clipboard.writeText(data.signedUrl);
          onToast(
            'success',
            'لینک امن ۶۰ ثانیه‌ای ساخته و کپی شد',
            'به‌دلیل محدودیت امنیتی اسناد خصوصی، این لینک پس از یک دقیقه منقضی می‌شود.',
          );
        } catch {
          onToast('info', 'لینک امن ۶۰ ثانیه‌ای آماده شد', data.signedUrl);
        }
      }
    } catch (err) {
      onToast('error', 'ساخت لینک امن انجام نشد', mapAuthErrorToPersian(err));
    } finally {
      setSignedUrlLoadingId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || !canDelete) return;
    setDeleting(true);
    try {
      const { error: storageErr } = await client.storage
        .from(deleteTarget.bucket_id)
        .remove([deleteTarget.storage_path]);
      if (storageErr) {
        if (isSessionExpiredError(storageErr)) {
          await onSessionExpired();
          return;
        }
        throw storageErr;
      }

      const { error: metaErr } = await client
        .from('media_metadata')
        .delete()
        .eq('id', deleteTarget.id);
      if (metaErr) throw metaErr;

      await logAdminActivity(client, profile.id, 'delete', 'media_metadata', deleteTarget.id, {
        bucket: deleteTarget.bucket_id,
        fileName: deleteTarget.file_name,
      });

      onToast('success', 'فایل از فضای ذخیره‌سازی و فهرست رسانه حذف شد');
      setDeleteTarget(null);
      onDataChanged?.();
      await loadMedia();
    } catch (err) {
      onToast('error', 'حذف فایل انجام نشد', mapAuthErrorToPersian(err));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <CmsPageHeader
        title="کتابخانه رسانه و اسناد"
        description="بارگذاری، انتخاب، ویرایش متن جایگزین (Alt) و مدیریت فایل‌ها در Supabase Storage."
        count={totalItems}
        countLabel="فایل"
        actions={
          <div className="flex items-center rounded-[var(--radius-sm)] border border-border bg-surface p-1 shadow-subtle">
            <button
              type="button"
              onClick={() => {
                setActiveBucket('public-media');
                setPage(1);
              }}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-xs font-medium transition-colors ${
                activeBucket === 'public-media'
                  ? 'bg-primary text-ink-inverse shadow-subtle'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>رسانه‌های عمومی</span>
            </button>

            {canAccessPrivate && (
              <button
                type="button"
                onClick={() => {
                  setActiveBucket('private-documents');
                  setPage(1);
                }}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-xs font-medium transition-colors ${
                  activeBucket === 'private-documents'
                    ? 'bg-primary text-ink-inverse shadow-subtle'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>اسناد خصوصی</span>
              </button>
            )}
          </div>
        }
      />

      {/* Upload Box */}
      {canUpload && (
        <section className="admin-card-surface border border-border bg-surface p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end">
            <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="media-alt-input" className={LABEL_CLASS}>
                  متن جایگزین تصویر / عنوان سند (Alt Text)
                </label>
                <input
                  id="media-alt-input"
                  type="text"
                  value={uploadAltText}
                  onChange={(e) => setUploadAltText(e.target.value)}
                  placeholder="مثال: جلسه مشاوره حقوقی در دفتر تهران"
                  className={`mt-1.5 ${INPUT_CLASS}`}
                />
              </div>
              <div>
                <label htmlFor="media-caption-input" className={LABEL_CLASS}>
                  توضیح تکمیلی (اختیاری)
                </label>
                <input
                  id="media-caption-input"
                  type="text"
                  value={uploadCaption}
                  onChange={(e) => setUploadCaption(e.target.value)}
                  placeholder="توضیح کوتاه یا منبع تصویر"
                  className={`mt-1.5 ${INPUT_CLASS}`}
                />
              </div>
            </div>

            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept={
                  activeBucket === 'public-media'
                    ? 'image/jpeg,image/png,image/webp,image/avif'
                    : 'image/jpeg,image/png,image/webp,image/avif,application/pdf'
                }
                onChange={(e) => void handleFileSelect(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="btn-luxe inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-primary px-5 py-2 text-xs font-semibold text-ink-inverse transition-colors hover:bg-primary-hover disabled:opacity-55 lg:w-auto"
              >
                {uploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                <span>
                  {uploading
                    ? 'در حال بارگذاری...'
                    : activeBucket === 'public-media'
                      ? 'انتخاب و بارگذاری تصویر'
                      : 'انتخاب و بارگذاری سند خصوصی'}
                </span>
              </button>
            </div>
          </div>

          <p className="mt-2.5 text-[11px] text-ink-soft">
            {activeBucket === 'public-media'
              ? 'فرمت‌های مجاز: JPG، PNG، WebP، AVIF — حداکثر حجم مجاز: ۵ مگابایت.'
              : 'فرمت‌های مجاز: تصاویر استاندارد یا PDF — حداکثر حجم مجاز: ۱۰ مگابایت. فایل‌ها با مالکیت کاربری شما محافظت می‌شوند.'}
          </p>

          {uploadProgress > 0 && (
            <div className="mt-3">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                <div
                  className="h-full bg-primary transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
              <p className="mt-1 text-[11px] tabular-nums text-primary">
                پیشرفت بارگذاری: {toPersianDigits(uploadProgress)}٪
              </p>
            </div>
          )}

          {uploadError && (
            <div role="alert" className="mt-3 rounded-[var(--radius-sm)] border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900">
              {uploadError}
            </div>
          )}
        </section>
      )}

      <CmsToolbar
        searchValue={search}
        onSearchChange={(v) => {
          setSearch(v);
          setPage(1);
        }}
        searchPlaceholder="جستجو بر اساس نام فایل یا متن جایگزین..."
        onResetFilters={search ? () => { setSearch(''); setPage(1); } : undefined}
        onRefresh={() => void loadMedia()}
        loading={loading}
      />

      {error ? (
        <div className="rounded-[var(--radius-md)] border border-red-200 bg-surface px-6 py-10 text-center">
          <p className="text-sm font-medium text-red-900">{error}</p>
          <button
            type="button"
            onClick={() => void loadMedia()}
            className="mt-4 rounded-[var(--radius-sm)] border border-border-strong px-4 py-2 text-xs text-ink hover:bg-surface-subtle"
          >
            تلاش مجدد
          </button>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-hidden="true">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="admin-card-surface overflow-hidden border border-border bg-surface">
              <div className="admin-skeleton aspect-[16/10] w-full" />
              <div className="space-y-2 p-3.5">
                <div className="admin-skeleton h-3.5 w-3/4 rounded-[3px]" />
                <div className="admin-skeleton h-2.5 w-1/2 rounded-[3px]" />
              </div>
            </div>
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-[var(--radius-md)] border border-border bg-surface px-6 py-16 text-center shadow-subtle">
          <p className="text-sm font-semibold text-ink">فایلی در این بخش یافت نشد</p>
          <p className="mt-1 text-xs text-ink-soft">
            {activeBucket === 'public-media'
              ? 'اولین تصویر را از کادر بالا بارگذاری کنید تا در مقالات، وبلاگ و پروفایل وکلا قابل انتخاب باشد.'
              : 'اسناد خصوصی بارگذاری‌شده در این فضا ذخیره و با سیاست مالکیت محافظت می‌شوند.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {rows.map((item) => {
            const isImage = item.mime_type.startsWith('image/');
            const editable = canProfileEditEntity(profile, 'media', {
              bucketId: item.bucket_id,
              uploadedBy: item.uploaded_by,
            });
            return (
              <article
                key={item.id}
                className="group admin-card-surface admin-card-interactive flex flex-col overflow-hidden border border-border bg-surface"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-border bg-canvas">
                  {activeBucket === 'public-media' && isImage ? (
                    <img
                      src={getPublicUrl(item.storage_path)}
                      alt={item.alt_text || item.file_name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center text-ink-muted">
                      {activeBucket === 'private-documents' ? (
                        <Lock className="h-6 w-6 text-accent" aria-hidden="true" />
                      ) : (
                        <FileText className="h-6 w-6 text-primary" aria-hidden="true" />
                      )}
                      <span dir="ltr" className="text-[11px] uppercase text-ink-soft">
                        {item.mime_type}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-3.5">
                  <p className="truncate text-xs font-semibold text-ink" title={item.alt_text || item.file_name}>
                    {item.alt_text || item.file_name}
                  </p>
                  <p dir="ltr" className="mt-0.5 truncate text-right text-[11px] text-ink-soft">
                    {item.file_name}
                  </p>
                  {item.caption && (
                    <p className="mt-1.5 line-clamp-2 text-[11px] leading-5 text-ink-muted">
                      {item.caption}
                    </p>
                  )}

                  <div className="mt-auto flex items-center justify-between pt-3 text-[11px] text-ink-soft">
                    <span className="tabular-nums">{formatFileSizeFa(item.size_bytes)}</span>
                    <span className="tabular-nums">{formatPersianDateTime(item.created_at)}</span>
                  </div>

                  <div className="mt-3 flex items-center gap-1.5 border-t border-border pt-3">
                    {activeBucket === 'public-media' ? (
                      <button
                        type="button"
                        onClick={() => void handleCopyPublicUrl(item)}
                        className="inline-flex min-h-[32px] flex-1 items-center justify-center gap-1 rounded-[var(--radius-sm)] border border-border px-2 py-1.5 text-[11px] font-medium text-ink hover:bg-surface-subtle"
                      >
                        {copiedId === item.id ? (
                          <Check className="h-3.5 w-3.5 text-primary" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{copiedId === item.id ? 'کپی شد' : 'کپی نشانی'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={signedUrlLoadingId === item.id}
                        onClick={() => void handleOpenPrivateSignedUrl(item)}
                        className="inline-flex min-h-[32px] flex-1 items-center justify-center gap-1 rounded-[var(--radius-sm)] border border-border px-2 py-1.5 text-[11px] font-medium text-ink hover:bg-surface-subtle disabled:opacity-50"
                      >
                        {signedUrlLoadingId === item.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ExternalLink className="h-3.5 w-3.5" />
                        )}
                        <span>لینک امن موقت</span>
                      </button>
                    )}

                    {editable && (
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        title="ویرایش مشخصات"
                        className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-border text-ink-muted hover:border-primary/40 hover:text-primary"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    )}

                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        title="حذف فایل"
                        className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-border text-red-700 hover:border-red-300 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <CmsPagination
        page={page}
        pageSize={PAGE_SIZE}
        totalItems={totalItems}
        onPageChange={setPage}
      />

      {/* Edit Metadata Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            aria-hidden="true"
            onClick={() => setEditingItem(null)}
            className="fixed inset-0 bg-surface-deep/60 backdrop-blur-xs"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="ویرایش مشخصات فایل"
            className="admin-modal-enter relative z-10 w-full max-w-md rounded-[var(--radius-md)] border border-border bg-surface p-6 shadow-elevated"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="font-display text-base font-bold text-ink">ویرایش مشخصات فایل</h2>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                aria-label="بستن"
                className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] text-ink-soft hover:bg-surface-subtle hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="edit-media-alt" className={LABEL_CLASS}>
                  متن جایگزین (Alt Text)
                </label>
                <input
                  id="edit-media-alt"
                  type="text"
                  value={editAlt}
                  onChange={(e) => setEditAlt(e.target.value)}
                  className={`mt-1.5 ${INPUT_CLASS}`}
                />
              </div>
              <div>
                <label htmlFor="edit-media-caption" className={LABEL_CLASS}>
                  توضیح / کپشن
                </label>
                <textarea
                  id="edit-media-caption"
                  rows={3}
                  value={editCaption}
                  onChange={(e) => setEditCaption(e.target.value)}
                  className={`mt-1.5 ${INPUT_CLASS}`}
                />
              </div>
              <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="rounded-[var(--radius-sm)] border border-border px-4 py-2 text-xs text-ink-muted hover:bg-surface-subtle"
                >
                  انصراف
                </button>
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => void handleSaveMetadata()}
                  className="btn-luxe inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-primary px-4 py-2 text-xs font-semibold text-ink-inverse hover:bg-primary-hover disabled:opacity-55"
                >
                  {savingEdit ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>ذخیره</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="حذف فایل از فضای ذخیره‌سازی"
        message={`آیا از حذف دائمی فایل «${deleteTarget?.file_name ?? ''}» اطمینان دارید؟ در صورت استفاده در صفحات یا مقالات، تصویر آن‌ها نمایش داده نخواهد شد.`}
        confirmLabel="حذف دائمی"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
