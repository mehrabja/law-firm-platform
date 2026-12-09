import { useCallback, useEffect, useState } from 'react';
import { Check, Image as ImageIcon, Loader2, Upload, X } from 'lucide-react';
import type { TypedSupabaseClient } from '@/lib/supabase/client';
import { mapAuthErrorToPersian } from '../../authUtils';
import {
  buildStorageObjectPath,
  formatFileSizeFa,
  logAdminActivity,
  validateMediaUploadFile,
} from '../../cmsUtils';
import type { AdminUserProfile } from '../../types';

export interface PickedMediaItem {
  readonly id: string;
  readonly url: string;
  readonly altText: string;
  readonly fileName: string;
}

interface MediaPickerModalProps {
  readonly open: boolean;
  readonly client: TypedSupabaseClient;
  readonly profile: AdminUserProfile;
  readonly selectedMediaId?: string | null;
  readonly onSelect: (item: PickedMediaItem) => void;
  readonly onClose: () => void;
}

interface MediaRow {
  readonly id: string;
  readonly file_name: string;
  readonly storage_path: string;
  readonly alt_text: string;
  readonly size_bytes: number;
  readonly mime_type: string;
}

export function MediaPickerModal({
  open,
  client,
  profile,
  selectedMediaId,
  onSelect,
  onClose,
}: MediaPickerModalProps) {
  const [items, setItems] = useState<readonly MediaRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [altInput, setAltInput] = useState('');

  const loadMedia = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: queryError } = await client
        .from('media_metadata')
        .select('id, file_name, storage_path, alt_text, size_bytes, mime_type')
        .eq('bucket_id', 'public-media')
        .eq('visibility', 'public')
        .order('created_at', { ascending: false })
        .limit(40);

      if (queryError) throw queryError;
      setItems(data ?? []);
    } catch (err) {
      setError(mapAuthErrorToPersian(err));
    } finally {
      setLoading(false);
    }
  }, [client]);

  useEffect(() => {
    if (!open) return;

    void loadMedia();

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [loadMedia, onClose, open]);

  async function handleQuickUpload(file: File) {
    setError(null);
    const validation = validateMediaUploadFile(file, 'public-media');
    if (!validation.valid) {
      setError(validation.error);
      return;
    }

    setUploading(true);
    try {
      const storagePath = buildStorageObjectPath('public-media', profile.id, file.name);
      const { error: uploadError } = await client.storage
        .from('public-media')
        .upload(storagePath, file, {
          contentType: file.type,
          upsert: false,
        });

      if (uploadError) throw uploadError;

      const { data: inserted, error: metaError } = await client
        .from('media_metadata')
        .insert({
          bucket_id: 'public-media',
          storage_path: storagePath,
          file_name: file.name,
          mime_type: file.type,
          size_bytes: file.size,
          alt_text: altInput.trim() || file.name.replace(/\.[^.]+$/, ''),
          visibility: 'public',
          uploaded_by: profile.id,
        })
        .select('id, file_name, storage_path, alt_text, size_bytes, mime_type')
        .single();

      if (metaError) throw metaError;

      await logAdminActivity(client, profile.id, 'create', 'media_metadata', inserted.id, {
        bucket_id: 'public-media',
        file_name: inserted.file_name,
      });

      setAltInput('');
      await loadMedia();
    } catch (err) {
      setError(mapAuthErrorToPersian(err));
    } finally {
      setUploading(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-ink/55 backdrop-blur-[1px]"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="انتخاب تصویر از کتابخانه رسانه"
        className="relative z-10 flex max-h-[85vh] w-full max-w-3xl flex-col border border-border bg-surface shadow-elevated"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-ink">انتخاب تصویر از رسانه‌های عمومی</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              تصویر مورد نظر را انتخاب کنید یا فایل جدید (JPG، PNG، WebP، AVIF تا ۵ مگابایت) بارگذاری کنید.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن کتابخانه رسانه"
            className="flex h-8 w-8 items-center justify-center text-ink-soft hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Upload Bar */}
        {profile.role !== 'reviewer' && (
          <div className="flex flex-wrap items-center gap-2 border-b border-border bg-canvas/55 px-5 py-3">
            <input
              type="text"
              value={altInput}
              onChange={(e) => setAltInput(e.target.value)}
              placeholder="متن جایگزین (Alt) برای تصویر جدید..."
              className="min-w-[200px] flex-1 border border-border-strong bg-surface px-3 py-1.5 text-base text-ink sm:text-xs"
            />
            <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-2 bg-primary px-3.5 py-1.5 text-xs font-medium text-ink-inverse hover:bg-primary-hover">
              {uploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{uploading ? 'در حال بارگذاری...' : 'بارگذاری تصویر جدید'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                disabled={uploading}
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleQuickUpload(file);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        )}

        {error && (
          <div role="alert" className="border-b border-red-900/20 bg-red-50 px-5 py-2.5 text-xs text-red-900">
            {error}
          </div>
        )}

        {/* Media Grid */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="py-12 text-center text-xs text-ink-muted">
              در حال دریافت تصاویر از Supabase Storage...
            </div>
          ) : items.length === 0 ? (
            <div className="py-12 text-center">
              <ImageIcon className="mx-auto h-8 w-8 text-ink-soft" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium text-ink">هنوز تصویری بارگذاری نشده است</p>
              <p className="mt-1 text-xs text-ink-muted">
                از دکمه بالای همین پنجره برای بارگذاری اولین تصویر استفاده کنید.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {items.map((item) => {
                const publicUrl = client.storage
                  .from('public-media')
                  .getPublicUrl(item.storage_path).data.publicUrl;
                const isSelected = selectedMediaId === item.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelect({
                        id: item.id,
                        url: publicUrl,
                        altText: item.alt_text || item.file_name,
                        fileName: item.file_name,
                      });
                      onClose();
                    }}
                    className={`group flex flex-col border text-start transition-colors ${
                      isSelected
                        ? 'border-primary bg-primary/5'
                        : 'border-border bg-surface hover:border-primary/50'
                    }`}
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface-subtle">
                      <img
                        src={publicUrl}
                        alt={item.alt_text || item.file_name}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                      {isSelected && (
                        <span className="absolute end-2 top-2 flex h-6 w-6 items-center justify-center bg-primary text-ink-inverse">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      )}
                    </div>
                    <div className="p-2.5">
                      <p className="truncate text-xs font-medium text-ink">{item.file_name}</p>
                      <p className="mt-0.5 text-[11px] text-ink-soft">
                        {formatFileSizeFa(item.size_bytes)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
