import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Film,
  Image as ImageIcon,
  Loader2,
  Pencil,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import type { TypedSupabaseClient } from '@/lib/supabase/client';
import type { PublicationStatus, VideoProcessingStatus } from '@/types/supabase';
import {
  formatPersianDateTime,
  isSessionExpiredError,
  mapAuthErrorToPersian,
} from '../../authUtils';
import {
  canProfileCreateEntity,
  canProfileDeleteEntity,
  canProfileEditEntity,
  canProfilePublishOrArchive,
  formatFileSizeFa,
  isValidCmsSlug,
  jsonToStringArray,
  linesToStringArray,
  logAdminActivity,
  slugifyText,
  stringArrayToLines,
} from '../../cmsUtils';
import { buildLawyerOwnershipFilter } from '../../dashboardData';
import {
  buildMuxPosterPreviewUrl,
  getVideoProcessingMeta,
  requestMuxDirectUpload,
  uploadVideoFileDirectToMux,
  validateVideoUploadFile,
  type DirectUploadProgress,
} from '../../muxClient';
import { notifyAdminPublishTrigger } from '../../publishClient';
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

interface VideosManagerProps {
  readonly client: TypedSupabaseClient;
  readonly profile: AdminUserProfile;
  readonly onToast: (tone: ToastTone, title: string, detail?: string) => void;
  readonly onSessionExpired: () => Promise<void>;
  readonly onDataChanged?: () => void;
}

interface VideoListRow {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly status: PublicationStatus;
  readonly processing_status: VideoProcessingStatus;
  readonly duration_display: string;
  readonly mux_playback_id: string | null;
  readonly primary_category_id: string | null;
  readonly presenter_lawyer_id: string | null;
  readonly created_by: string | null;
  readonly is_demo: boolean;
  readonly updated_at: string;
  readonly published_at: string | null;
}

interface LookupOption {
  readonly id: string;
  readonly label: string;
}

interface VideoFormState {
  id: string | null;
  title: string;
  slug: string;
  summary: string;
  description: string;
  keyTakeawaysText: string;
  primaryCategoryId: string;
  presenterLawyerId: string;
  coverMediaId: string | null;
  coverPreviewUrl: string | null;
  selectedPracticeAreaIds: string[];
  selectedArticleIds: string[];
  durationDisplay: string;
  durationSeconds: number | null;
  muxUploadId: string | null;
  muxAssetId: string | null;
  muxPlaybackId: string | null;
  processingStatus: VideoProcessingStatus;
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

function createEmptyVideoForm(profile: AdminUserProfile): VideoFormState {
  return {
    id: null,
    title: '',
    slug: '',
    summary: '',
    description: '',
    keyTakeawaysText: '',
    primaryCategoryId: '',
    presenterLawyerId: profile.role === 'lawyer' && profile.lawyerId ? profile.lawyerId : '',
    coverMediaId: null,
    coverPreviewUrl: null,
    selectedPracticeAreaIds: [],
    selectedArticleIds: [],
    durationDisplay: '00:00',
    durationSeconds: null,
    muxUploadId: null,
    muxAssetId: null,
    muxPlaybackId: null,
    processingStatus: 'draft',
    status: 'draft',
    featured: false,
    publishedAtDate: '',
    seoTitle: '',
    seoDescription: '',
    createdBy: profile.id,
  };
}

export function VideosManager({
  client,
  profile,
  onToast,
  onSessionExpired,
  onDataChanged,
}: VideosManagerProps) {
  const [viewMode, setViewMode] = useState<'list' | 'form'>('list');
  const [rows, setRows] = useState<readonly VideoListRow[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [processingFilter, setProcessingFilter] = useState('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [categories, setCategories] = useState<readonly LookupOption[]>([]);
  const [lawyers, setLawyers] = useState<readonly LookupOption[]>([]);
  const [practiceAreas, setPracticeAreas] = useState<readonly LookupOption[]>([]);
  const [articles, setArticles] = useState<readonly LookupOption[]>([]);

  const [form, setForm] = useState<VideoFormState>(() => createEmptyVideoForm(profile));
  const [loadingRecord, setLoadingRecord] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refreshingMux, setRefreshingMux] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<VideoListRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Direct-to-Mux upload state
  const [selectedVideoFile, setSelectedVideoFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<DirectUploadProgress | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const canCreate = canProfileCreateEntity(profile, 'video');
  const canPublish = canProfilePublishOrArchive(profile);
  const canDelete = canProfileDeleteEntity(profile, 'video');

  const isFormReadOnly =
    form.id !== null
      ? !canProfileEditEntity(profile, 'video', {
          status: form.status,
          createdBy: form.createdBy,
          presenterLawyerId: form.presenterLawyerId || null,
        })
      : !canCreate;

  const loadLookups = useCallback(async () => {
    try {
      const [catRes, lawyerRes, paRes, artRes] = await Promise.all([
        client
          .from('categories')
          .select('id, name')
          .in('scope', ['video', 'shared'])
          .order('sort_order', { ascending: true }),
        client.from('lawyers').select('id, full_name').order('full_name', { ascending: true }),
        client
          .from('practice_areas')
          .select('id, title')
          .order('display_order', { ascending: true }),
        client
          .from('legal_articles')
          .select('id, title')
          .order('updated_at', { ascending: false })
          .limit(60),
      ]);
      setCategories((catRes.data ?? []).map((c) => ({ id: c.id, label: c.name })));
      setLawyers((lawyerRes.data ?? []).map((l) => ({ id: l.id, label: l.full_name })));
      setPracticeAreas((paRes.data ?? []).map((p) => ({ id: p.id, label: p.title })));
      setArticles((artRes.data ?? []).map((a) => ({ id: a.id, label: a.title })));
    } catch {
      // Non-fatal lookup failure
    }
  }, [client]);

  const loadVideos = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      let query = client
        .from('educational_videos')
        .select(
          'id, slug, title, status, is_demo, processing_status, duration_display, mux_playback_id, primary_category_id, presenter_lawyer_id, created_by, updated_at, published_at',
          { count: 'exact' },
        )
        .order('updated_at', { ascending: false })
        .range(from, to);

      if (profile.role === 'lawyer') {
        query = query.or(
          buildLawyerOwnershipFilter(profile.id, profile.lawyerId, 'presenter_lawyer_id'),
        );
      } else if (profile.role === 'reviewer') {
        query = query.in('status', ['in_review', 'published']);
      }

      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter as PublicationStatus);
      }
      if (processingFilter !== 'all') {
        query = query.eq('processing_status', processingFilter as VideoProcessingStatus);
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
  }, [
    client,
    onSessionExpired,
    page,
    processingFilter,
    profile.id,
    profile.lawyerId,
    profile.role,
    search,
    statusFilter,
  ]);

  useEffect(() => {
    void loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    void loadVideos();
  }, [loadVideos]);

  // Cancel any active XHR upload if component unmounts
  useEffect(() => {
    return () => {
      uploadAbortRef.current?.abort();
    };
  }, []);

  function resetUploadControls() {
    uploadAbortRef.current?.abort();
    uploadAbortRef.current = null;
    setSelectedVideoFile(null);
    setUploading(false);
    setUploadProgress(null);
    setUploadError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function openCreateForm() {
    resetUploadControls();
    setForm(createEmptyVideoForm(profile));
    setFormError(null);
    setViewMode('form');
  }

  async function openEditForm(videoId: string) {
    resetUploadControls();
    setLoadingRecord(true);
    setFormError(null);
    setViewMode('form');
    try {
      const [videoRes, paRelRes, artRelRes] = await Promise.all([
        client
          .from('educational_videos')
          .select(
            'id, slug, title, summary, description, key_takeaways, primary_category_id, presenter_lawyer_id, cover_media_id, duration_display, duration_seconds, mux_upload_id, mux_asset_id, mux_playback_id, processing_status, status, featured, published_at, seo_title, seo_description, created_by',
          )
          .eq('id', videoId)
          .single(),
        client
          .from('video_practice_areas')
          .select('practice_area_id')
          .eq('video_id', videoId),
        client
          .from('video_related_articles')
          .select('article_id')
          .eq('video_id', videoId),
      ]);

      if (videoRes.error) {
        if (isSessionExpiredError(videoRes.error)) {
          await onSessionExpired();
          return;
        }
        throw videoRes.error;
      }

      const v = videoRes.data;
      let coverUrl: string | null = null;
      if (v.cover_media_id) {
        const mediaRes = await client
          .from('media_metadata')
          .select('bucket_id, storage_path')
          .eq('id', v.cover_media_id)
          .maybeSingle();
        if (mediaRes.data) {
          const { data: pub } = client.storage
            .from(mediaRes.data.bucket_id)
            .getPublicUrl(mediaRes.data.storage_path);
          coverUrl = pub.publicUrl;
        }
      }

      setForm({
        id: v.id,
        title: v.title,
        slug: v.slug,
        summary: v.summary,
        description: v.description,
        keyTakeawaysText: stringArrayToLines(jsonToStringArray(v.key_takeaways)),
        primaryCategoryId: v.primary_category_id ?? '',
        presenterLawyerId: v.presenter_lawyer_id ?? '',
        coverMediaId: v.cover_media_id,
        coverPreviewUrl: coverUrl,
        selectedPracticeAreaIds: (paRelRes.data ?? []).map((r) => r.practice_area_id),
        selectedArticleIds: (artRelRes.data ?? []).map((r) => r.article_id),
        durationDisplay: v.duration_display || '00:00',
        durationSeconds: v.duration_seconds,
        muxUploadId: v.mux_upload_id,
        muxAssetId: v.mux_asset_id,
        muxPlaybackId: v.mux_playback_id,
        processingStatus: v.processing_status,
        status: v.status,
        featured: v.featured,
        publishedAtDate: toDateInputValue(v.published_at),
        seoTitle: v.seo_title,
        seoDescription: v.seo_description,
        createdBy: v.created_by,
      });
    } catch (err) {
      setFormError(mapAuthErrorToPersian(err));
    } finally {
      setLoadingRecord(false);
    }
  }

  async function refreshMuxStatus() {
    if (!form.id) return;
    setRefreshingMux(true);
    try {
      const { data, error: fetchError } = await client
        .from('educational_videos')
        .select(
          'processing_status, mux_upload_id, mux_asset_id, mux_playback_id, duration_seconds, duration_display',
        )
        .eq('id', form.id)
        .single();

      if (fetchError) {
        if (isSessionExpiredError(fetchError)) {
          await onSessionExpired();
          return;
        }
        throw fetchError;
      }

      setForm((prev) => ({
        ...prev,
        processingStatus: data.processing_status,
        muxUploadId: data.mux_upload_id,
        muxAssetId: data.mux_asset_id,
        muxPlaybackId: data.mux_playback_id,
        durationSeconds: data.duration_seconds,
        durationDisplay: data.duration_display || prev.durationDisplay,
      }));

      const meta = getVideoProcessingMeta(data.processing_status);
      onToast(
        data.processing_status === 'ready'
          ? 'success'
          : data.processing_status === 'errored'
            ? 'error'
            : 'info',
        `وضعیت فعلی ویدئو: ${meta.labelFa}`,
        meta.descriptionFa,
      );
      void loadVideos();
    } catch (err) {
      onToast('error', 'خطا در استعلام وضعیت پردازش', mapAuthErrorToPersian(err));
    } finally {
      setRefreshingMux(false);
    }
  }

  function handleSelectFile(file: File | null) {
    setUploadError(null);
    if (!file) {
      setSelectedVideoFile(null);
      return;
    }
    const validation = validateVideoUploadFile(file);
    if (!validation.valid) {
      setSelectedVideoFile(null);
      setUploadError(validation.error);
      return;
    }
    setSelectedVideoFile(file);
  }

  async function handleStartDirectMuxUpload() {
    if (!selectedVideoFile || isFormReadOnly || uploading) return;
    setUploadError(null);

    if (!form.id && form.title.trim().length < 2) {
      setUploadError('قبل از شروع آپلود، لطفاً عنوان ویدئو را وارد کنید.');
      return;
    }

    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setUploading(true);
    setUploadProgress({ loadedBytes: 0, totalBytes: selectedVideoFile.size, percent: 0 });

    try {
      // 1. Request signed direct upload URL from our provider-agnostic serverless function
      const initResult = await requestMuxDirectUpload(
        client,
        form.id
          ? { videoId: form.id }
          : {
              title: form.title.trim(),
              slug: form.slug.trim() || slugifyText(form.title),
              summary: form.summary.trim(),
              description: form.description.trim(),
              primaryCategoryId: form.primaryCategoryId || null,
              presenterLawyerId:
                profile.role === 'lawyer' && profile.lawyerId
                  ? profile.lawyerId
                  : form.presenterLawyerId || null,
            },
      );

      if (!initResult.ok || !initResult.uploadUrl || !initResult.videoId) {
        setUploadError(initResult.message);
        onToast('error', 'ایجاد نشانی آپلود مستقیم ناموفق بود', initResult.message);
        return;
      }

      const resolvedVideoId = initResult.videoId;
      const resolvedUploadId = initResult.uploadId ?? null;

      setForm((prev) => ({
        ...prev,
        id: resolvedVideoId,
        slug: prev.slug.trim() || slugifyText(prev.title),
        muxUploadId: resolvedUploadId,
        muxAssetId: null,
        muxPlaybackId: null,
        processingStatus: 'uploading',
      }));

      // 2. Stream bytes directly from browser to Mux (zero serverless proxy overhead)
      await uploadVideoFileDirectToMux(initResult.uploadUrl, selectedVideoFile, {
        signal: controller.signal,
        onProgress: (progress) => {
          setUploadProgress(progress);
        },
      });

      setForm((prev) => ({
        ...prev,
        processingStatus: 'processing',
      }));
      setSelectedVideoFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      onToast(
        'success',
        'فایل ویدئو با موفقیت به Mux ارسال شد',
        'پردازش ویدئو آغاز شده است. پس از تکمیل وب‌هوک Mux، وضعیت به‌طور خودکار به «آماده پخش» تغییر می‌کند.',
      );
      void loadVideos();
      onDataChanged?.();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'خطا در آپلود مستقیم ویدئو به Mux رخ داد.';
      setUploadError(message);
      onToast('error', 'آپلود ویدئو متوقف شد', message);
    } finally {
      setUploading(false);
      uploadAbortRef.current = null;
    }
  }

  function handleCancelUpload() {
    uploadAbortRef.current?.abort();
  }

  async function saveVideo(targetStatus: PublicationStatus) {
    if (isFormReadOnly) return;
    setFormError(null);

    const title = form.title.trim();
    const slug = (form.slug.trim() || slugifyText(title)).trim();

    if (title.length < 3) {
      setFormError('عنوان ویدئو باید حداقل ۳ کاراکتر باشد.');
      return;
    }
    if (!isValidCmsSlug(slug)) {
      setFormError('نشانی (Slug) نامعتبر است. فقط حروف فارسی/انگلیسی، اعداد و خط تیره مجاز است.');
      return;
    }
    if (!canPublish && (targetStatus === 'published' || targetStatus === 'archived')) {
      setFormError('فقط مدیر سامانه مجوز انتشار یا بایگانی ویدئوهای آموزشی را دارد.');
      return;
    }

    setSaving(true);
    try {
      // Uniqueness check on slug
      let slugCheck = client.from('educational_videos').select('id').eq('slug', slug);
      if (form.id) {
        slugCheck = slugCheck.neq('id', form.id);
      }
      const { data: existingSlug, error: slugErr } = await slugCheck.maybeSingle();
      if (slugErr) {
        if (isSessionExpiredError(slugErr)) {
          await onSessionExpired();
          return;
        }
        throw slugErr;
      }
      if (existingSlug) {
        setFormError('این نشانی (Slug) قبلاً برای ویدئوی دیگری ثبت شده است.');
        setSaving(false);
        return;
      }

      const publishedAt =
        targetStatus === 'published'
          ? form.publishedAtDate
            ? new Date(`${form.publishedAtDate}T09:00:00.000Z`).toISOString()
            : new Date().toISOString()
          : form.publishedAtDate
            ? new Date(`${form.publishedAtDate}T09:00:00.000Z`).toISOString()
            : null;

      const resolvedPresenterId =
        profile.role === 'lawyer' && profile.lawyerId
          ? profile.lawyerId
          : form.presenterLawyerId || null;

      const payload = {
        title,
        slug,
        summary: form.summary.trim(),
        description: form.description.trim(),
        key_takeaways: linesToStringArray(form.keyTakeawaysText),
        primary_category_id: form.primaryCategoryId || null,
        presenter_lawyer_id: resolvedPresenterId,
        cover_media_id: form.coverMediaId,
        duration_display: form.durationDisplay.trim() || '00:00',
        status: targetStatus,
        featured: form.featured,
        seo_title: form.seoTitle.trim() || title,
        seo_description: form.seoDescription.trim() || form.summary.trim(),
        published_at: publishedAt,
      };

      let savedId = form.id;
      if (form.id) {
        const { error: updateError } = await client
          .from('educational_videos')
          .update(payload)
          .eq('id', form.id);
        if (updateError) {
          if (isSessionExpiredError(updateError)) {
            await onSessionExpired();
            return;
          }
          throw updateError;
        }
      } else {
        const { data: inserted, error: insertError } = await client
          .from('educational_videos')
          .insert({
            ...payload,
            created_by: profile.id,
            processing_status: 'draft',
            is_demo: false,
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
        savedId = inserted.id;
      }

      // Preserve the saved row identity before syncing relations so retries update,
      // rather than duplicate, the video if a relation operation fails.
      setForm((prev) => ({ ...prev, id: savedId, slug }));

      if (savedId) {
        // Sync video_practice_areas and video_related_articles. Check every
        // relation mutation; Supabase returns errors rather than throwing them.
        const [deletePracticeResult, deleteArticleResult] = await Promise.all([
          client.from('video_practice_areas').delete().eq('video_id', savedId),
          client.from('video_related_articles').delete().eq('video_id', savedId),
        ]);
        if (deletePracticeResult.error) throw deletePracticeResult.error;
        if (deleteArticleResult.error) throw deleteArticleResult.error;

        if (form.selectedPracticeAreaIds.length > 0) {
          const { error: insertPracticeError } = await client
            .from('video_practice_areas')
            .insert(
              form.selectedPracticeAreaIds.map((practiceAreaId) => ({
                video_id: savedId!,
                practice_area_id: practiceAreaId,
              })),
            );
          if (insertPracticeError) throw insertPracticeError;
        }

        if (form.selectedArticleIds.length > 0) {
          const { error: insertArticleError } = await client
            .from('video_related_articles')
            .insert(
              form.selectedArticleIds.map((articleId) => ({
                video_id: savedId!,
                article_id: articleId,
              })),
            );
          if (insertArticleError) throw insertArticleError;
        }

        await logAdminActivity(
          client,
          profile.id,
          form.id ? 'video_updated' : 'video_created',
          'educational_videos',
          savedId,
          { slug, status: targetStatus, processing_status: form.processingStatus },
        );
      }

      setForm((prev) => ({
        ...prev,
        id: savedId,
        slug,
        status: targetStatus,
      }));

      onToast(
        'success',
        targetStatus === 'published'
          ? 'ویدئو با موفقیت منتشر شد'
          : targetStatus === 'in_review'
            ? 'ویدئو برای بررسی مدیر ارسال شد'
            : 'اطلاعات ویدئو ذخیره شد',
      );

      if (
        canPublish &&
        savedId &&
        (targetStatus === 'published' || targetStatus === 'archived')
      ) {
        void notifyAdminPublishTrigger({
          client,
          role: profile.role,
          targetStatus,
          entityType: 'educational_videos',
          entityId: savedId,
          reason: `ویدئوی آموزشی: ${title}`,
          onToast,
        });
      }

      void loadVideos();
      onDataChanged?.();
    } catch (err) {
      setFormError(mapAuthErrorToPersian(err));
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || !canDelete) return;
    setDeleting(true);
    try {
      const { error: deleteErr } = await client
        .from('educational_videos')
        .delete()
        .eq('id', deleteTarget.id);
      if (deleteErr) {
        if (isSessionExpiredError(deleteErr)) {
          await onSessionExpired();
          return;
        }
        throw deleteErr;
      }

      await logAdminActivity(
        client,
        profile.id,
        'video_deleted',
        'educational_videos',
        deleteTarget.id,
        { slug: deleteTarget.slug },
      );

      onToast('success', 'ویدئو حذف شد', `«${deleteTarget.title}» از فهرست حذف گردید.`);
      setDeleteTarget(null);
      if (form.id === deleteTarget.id) {
        setViewMode('list');
      }
      void loadVideos();
      onDataChanged?.();
    } catch (err) {
      onToast('error', 'خطا در حذف ویدئو', mapAuthErrorToPersian(err));
    } finally {
      setDeleting(false);
    }
  }

  const lawyerMap = new Map(lawyers.map((l) => [l.id, l.label]));

  const columns: readonly CmsTableColumn<VideoListRow>[] = [
    {
      key: 'title',
      header: 'عنوان ویدئو',
      render: (row) => (
        <div className="min-w-[200px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="font-semibold text-ink">{row.title}</p>
            <DemoRecordBadge isDemo={row.is_demo} />
          </div>
          <p className="mt-0.5 text-xs text-ink-muted bidi-ltr">/{row.slug}</p>
        </div>
      ),
    },
    {
      key: 'presenter',
      header: 'ارائه‌دهنده',
      render: (row) => (
        <span className="text-xs text-ink-secondary">
          {row.presenter_lawyer_id ? lawyerMap.get(row.presenter_lawyer_id) ?? '—' : '—'}
        </span>
      ),
    },
    {
      key: 'duration',
      header: 'مدت',
      render: (row) => (
        <span className="text-xs font-medium text-ink-secondary tabular-nums bidi-ltr">
          {row.duration_display || '00:00'}
        </span>
      ),
    },
    {
      key: 'processing',
      header: 'وضعیت Mux',
      render: (row) => {
        const meta = getVideoProcessingMeta(row.processing_status);
        return (
          <span
            className={`inline-flex items-center rounded-[var(--radius-sm)] border px-2 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}
          >
            {meta.labelFa}
          </span>
        );
      },
    },
    {
      key: 'status',
      header: 'انتشار',
      render: (row) => <StatusIndicator status={row.status} />,
    },
    {
      key: 'updated',
      header: 'به‌روزرسانی',
      render: (row) => (
        <span className="text-xs text-ink-muted">{formatPersianDateTime(row.updated_at)}</span>
      ),
    },
    {
      key: 'actions',
      header: 'عملیات',
      render: (row) => {
        const canEditRow = canProfileEditEntity(profile, 'video', {
          status: row.status,
          createdBy: row.created_by,
          presenterLawyerId: row.presenter_lawyer_id,
        });
        return (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void openEditForm(row.id)}
              className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:border-primary/40 hover:bg-surface-subtle hover:text-primary"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{canEditRow ? 'ویرایش' : 'مشاهده'}</span>
            </button>
            {canDelete && (
              <button
                type="button"
                onClick={() => setDeleteTarget(row)}
                className="inline-flex items-center rounded-[var(--radius-sm)] border border-border bg-surface p-1.5 text-red-700 transition-colors hover:border-red-900/35 hover:bg-red-50"
                aria-label={`حذف ${row.title}`}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        );
      },
    },
  ];

  // ========================== FORM WORKSPACE ==========================
  if (viewMode === 'form') {
    const processingMeta = getVideoProcessingMeta(form.processingStatus);
    const muxPosterPreview = buildMuxPosterPreviewUrl(form.muxPlaybackId);

    return (
      <div className="space-y-6">
        <CmsPageHeader
          title={form.id ? 'ویرایش ویدئوی آموزشی' : 'ثبت ویدئوی آموزشی جدید'}
          description="آپلود مستقیم فایل به Mux بدون عبور از سرور میانی + مدیریت متادیتا و انتشار"
          backAction={{
            label: 'بازگشت به فهرست ویدئوها',
            onClick: () => {
              resetUploadControls();
              setViewMode('list');
            },
          }}
          statusBadge={
            <div className="flex flex-wrap items-center gap-2">
              <StatusIndicator status={form.status} />
              <span
                className={`inline-flex items-center rounded-[var(--radius-sm)] border px-2.5 py-0.5 text-xs font-medium ${processingMeta.badgeClass}`}
              >
                {processingMeta.labelFa}
              </span>
            </div>
          }
        />

        {loadingRecord ? (
          <div className="flex items-center justify-center gap-2 rounded-[var(--radius-md)] border border-border bg-surface p-12 text-sm text-ink-muted">
            <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
            <span>در حال بارگذاری اطلاعات ویدئو...</span>
          </div>
        ) : (
          <div className="space-y-6">
            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            {isFormReadOnly && (
              <div className="rounded-[var(--radius-md)] border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-6 text-amber-900">
                شما در حالت مشاهده فقط‌خواندنی هستید و امکان ویرایش یا آپلود فایل برای این رکورد را ندارید.
              </div>
            )}

            {/* 1. Direct-to-Mux Video Upload & Processing Card */}
            <CmsFormSection
              title="فایل ویدئو و پردازش استریم Mux"
              description="فایل ویدئویی مستقیماً از مرورگر شما به سرورهای Mux ارسال می‌شود. پس از تکمیل آپلود، وب‌هوک رسمی Mux شناسه پخش عمومی و مدت زمان ویدئو را به‌طور خودکار ذخیره می‌کند."
            >
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-border bg-surface-subtle p-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Film className="h-4 w-4 text-primary" aria-hidden="true" />
                      <span className="text-sm font-semibold text-ink">
                        وضعیت پردازش: {processingMeta.labelFa}
                      </span>
                      {form.durationDisplay && form.durationDisplay !== '00:00' && (
                        <span className="rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-0.5 text-xs text-ink-secondary tabular-nums bidi-ltr">
                          مدت: {form.durationDisplay}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-ink-muted">{processingMeta.descriptionFa}</p>
                    {form.muxPlaybackId && (
                      <p className="text-[11px] text-ink-muted">
                        شناسه پخش عمومی (Playback ID):{' '}
                        <code className="rounded-[4px] bg-surface px-1.5 py-0.5 text-ink bidi-ltr">
                          {form.muxPlaybackId}
                        </code>
                      </p>
                    )}
                  </div>

                  {form.id && (
                    <button
                      type="button"
                      disabled={refreshingMux}
                      onClick={() => void refreshMuxStatus()}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-canvas disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${refreshingMux ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>استعلام وضعیت پردازش</span>
                    </button>
                  )}
                </div>

                {muxPosterPreview && (
                  <div className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-border bg-surface p-3 sm:flex-row sm:items-center">
                    <img
                      src={muxPosterPreview}
                      alt={`پیش‌نمایش خودکار Mux برای ${form.title || 'ویدئو'}`}
                      className="aspect-video w-full rounded-[var(--radius-sm)] border border-border object-cover sm:w-44"
                      loading="lazy"
                    />
                    <div className="space-y-1 text-xs text-ink-secondary">
                      <p className="font-semibold text-emerald-900">
                        استریم HLS تطبیقی آماده پخش است
                      </p>
                      <p className="text-ink-muted">
                        اگر کاور اختصاصی از کتابخانه رسانه انتخاب نکنید، همین تصویر استخراج‌شده از Mux به عنوان پوستر ویدئو در سایت عمومی نمایش داده می‌شود.
                      </p>
                    </div>
                  </div>
                )}

                {!isFormReadOnly && (
                  <div className="space-y-3 rounded-[var(--radius-md)] border border-dashed border-border-strong bg-canvas p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <label htmlFor="mux-video-file" className="text-xs font-semibold text-ink">
                          {form.muxPlaybackId
                            ? 'جایگزینی فایل ویدئویی جدید (آپلود مستقیم به Mux)'
                            : 'انتخاب فایل ویدئویی برای آپلود مستقیم به Mux'}
                        </label>
                        <p className="mt-0.5 text-[11px] text-ink-muted">
                          فرمت‌های مجاز: MP4، MOV، WebM، MKV — حداکثر حجم ۲ گیگابایت.
                        </p>
                      </div>

                      <input
                        ref={fileInputRef}
                        id="mux-video-file"
                        type="file"
                        accept="video/mp4,video/quicktime,video/webm,video/x-matroska,video/ogg,.mp4,.mov,.webm,.mkv"
                        disabled={uploading}
                        onChange={(e) => handleSelectFile(e.target.files?.[0] ?? null)}
                        className="block w-full text-xs text-ink-secondary file:me-3 file:rounded-[var(--radius-sm)] file:border file:border-border file:bg-surface file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-ink hover:file:bg-surface-subtle sm:w-auto"
                      />
                    </div>

                    {selectedVideoFile && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-border bg-surface px-3.5 py-2.5 text-xs">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ink">{selectedVideoFile.name}</p>
                          <p className="text-ink-muted">
                            حجم: {formatFileSizeFa(selectedVideoFile.size)}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          {!uploading ? (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleStartDirectMuxUpload()}
                                className="btn-luxe inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-primary px-3.5 py-1.5 text-xs font-semibold text-ink-inverse hover:bg-primary-hover"
                              >
                                <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>شروع آپلود مستقیم به Mux</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSelectFile(null)}
                                className="inline-flex items-center rounded-[var(--radius-sm)] border border-border bg-surface px-2.5 py-1.5 text-xs text-ink-secondary hover:bg-surface-subtle"
                              >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={handleCancelUpload}
                              className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-800 hover:bg-red-100"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>لغو آپلود</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {uploading && uploadProgress && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-ink-secondary">
                          <span>در حال انتقال مستقیم به سرورهای Mux...</span>
                          <span className="font-semibold tabular-nums">
                            {uploadProgress.percent}% ({formatFileSizeFa(uploadProgress.loadedBytes)}{' '}
                            از {formatFileSizeFa(uploadProgress.totalBytes)})
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-border">
                          <div
                            className="h-full rounded-full bg-primary transition-all duration-200"
                            style={{ width: `${uploadProgress.percent}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {uploadError && (
                      <div
                        role="alert"
                        className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900"
                      >
                        <span>{uploadError}</span>
                        {selectedVideoFile && !uploading && (
                          <button
                            type="button"
                            onClick={() => void handleStartDirectMuxUpload()}
                            className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-red-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-900 hover:bg-red-50"
                          >
                            <RotateCcw className="h-3 w-3" aria-hidden="true" />
                            <span>تلاش مجدد</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </CmsFormSection>

            {/* 2. Core Video Information */}
            <CmsFormSection
              title="اطلاعات اصلی نشست ویدئویی"
              description="عنوان، نشانی یکتا، خلاصه کارت ویدئو و شرح کامل نشست آموزشی."
            >
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="md:col-span-2">
                  <label htmlFor="video-title" className={LABEL_CLASS}>
                    عنوان ویدئو *
                  </label>
                  <input
                    id="video-title"
                    type="text"
                    disabled={isFormReadOnly}
                    value={form.title}
                    onChange={(e) => {
                      const nextTitle = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        title: nextTitle,
                        slug: prev.id ? prev.slug : slugifyText(nextTitle),
                      }));
                    }}
                    className={INPUT_CLASS}
                    placeholder="مثال: نکات کلیدی تنظیم قراردادهای مشارکت مدنی"
                  />
                </div>

                <div>
                  <label htmlFor="video-slug" className={LABEL_CLASS}>
                    نشانی یکتا (Slug) *
                  </label>
                  <input
                    id="video-slug"
                    type="text"
                    disabled={isFormReadOnly}
                    value={form.slug}
                    onChange={(e) => setForm((prev) => ({ ...prev, slug: e.target.value }))}
                    className={`${INPUT_CLASS} bidi-ltr`}
                    placeholder="joint-venture-contract-key-clauses"
                  />
                </div>

                <div>
                  <label htmlFor="video-duration" className={LABEL_CLASS}>
                    مدت زمان نمایشی (خودکار از Mux)
                  </label>
                  <input
                    id="video-duration"
                    type="text"
                    disabled={isFormReadOnly}
                    value={form.durationDisplay}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, durationDisplay: e.target.value }))
                    }
                    className={`${INPUT_CLASS} bidi-ltr`}
                    placeholder="14:20"
                  />
                  <p className={HINT_CLASS}>
                    پس از تکمیل پردازش Mux به‌طور خودکار جایگزین می‌شود.
                  </p>
                </div>

                <div>
                  <label htmlFor="video-category" className={LABEL_CLASS}>
                    دسته‌بندی موضوعی
                  </label>
                  <select
                    id="video-category"
                    disabled={isFormReadOnly}
                    value={form.primaryCategoryId}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, primaryCategoryId: e.target.value }))
                    }
                    className={INPUT_CLASS}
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
                  <label htmlFor="video-presenter" className={LABEL_CLASS}>
                    وکیل ارائه‌دهنده
                  </label>
                  <select
                    id="video-presenter"
                    disabled={isFormReadOnly || (profile.role === 'lawyer' && Boolean(profile.lawyerId))}
                    value={form.presenterLawyerId}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, presenterLawyerId: e.target.value }))
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="">انتخاب وکیل...</option>
                    {lawyers.map((lawyer) => (
                      <option key={lawyer.id} value={lawyer.id}>
                        {lawyer.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label htmlFor="video-summary" className={LABEL_CLASS}>
                    خلاصه کوتاه (برای کارت ویدئو و متا)
                  </label>
                  <textarea
                    id="video-summary"
                    rows={2}
                    disabled={isFormReadOnly}
                    value={form.summary}
                    onChange={(e) => setForm((prev) => ({ ...prev, summary: e.target.value }))}
                    className={INPUT_CLASS}
                    placeholder="چکیده یک تا دو جمله‌ای درباره محور اصلی نشست..."
                  />
                </div>

                <div className="md:col-span-2">
                  <label htmlFor="video-description" className={LABEL_CLASS}>
                    شرح کامل نشست آموزشی
                  </label>
                  <textarea
                    id="video-description"
                    rows={5}
                    disabled={isFormReadOnly}
                    value={form.description}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, description: e.target.value }))
                    }
                    className={INPUT_CLASS}
                    placeholder="توضیحات جامع موضوعات حقوقی بررسی‌شده در این ویدئو..."
                  />
                </div>

                <div className="md:col-span-2">
                  <label htmlFor="video-takeaways" className={LABEL_CLASS}>
                    محورها و نکات کلیدی (هر نکته در یک خط)
                  </label>
                  <textarea
                    id="video-takeaways"
                    rows={4}
                    disabled={isFormReadOnly}
                    value={form.keyTakeawaysText}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, keyTakeawaysText: e.target.value }))
                    }
                    className={INPUT_CLASS}
                    placeholder="تفاوت وجه التزام و خسارت عدم انجام تعهد&#10;نحوه تنظیم شرط داوری معتبر..."
                  />
                </div>
              </div>
            </CmsFormSection>

            {/* 3. Cover Media & Relations */}
            <CmsFormSection
              title="تصویر کاور و پیوند با حوزه‌ها و مقالات"
              description="تصویر کاور اختصاصی (اختیاری؛ در صورت خالی بودن از تصویر بندانگشتی Mux استفاده می‌شود) و ارتباط با صفحات سایت."
            >
              <div className="space-y-5">
                <div className="flex flex-wrap items-center gap-4">
                  {form.coverPreviewUrl ? (
                    <img
                      src={form.coverPreviewUrl}
                      alt="کاور ویدئو"
                      className="aspect-video w-40 rounded-[var(--radius-sm)] border border-border object-cover"
                    />
                  ) : (
                    <div className="flex aspect-video w-40 items-center justify-center rounded-[var(--radius-sm)] border border-dashed border-border bg-surface-subtle text-xs text-ink-muted">
                      بدون کاور اختصاصی
                    </div>
                  )}

                  {!isFormReadOnly && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setMediaPickerOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle"
                      >
                        <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>انتخاب از کتابخانه رسانه</span>
                      </button>
                      {form.coverMediaId && (
                        <button
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              coverMediaId: null,
                              coverPreviewUrl: null,
                            }))
                          }
                          className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-border bg-surface px-2.5 py-1.5 text-xs text-red-700 transition-colors hover:bg-red-50"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>حذف کاور</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {practiceAreas.length > 0 && (
                  <div>
                    <p className={LABEL_CLASS}>حوزه‌های تخصصی مرتبط</p>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
                      {practiceAreas.map((pa) => {
                        const checked = form.selectedPracticeAreaIds.includes(pa.id);
                        return (
                          <label
                            key={pa.id}
                            className="flex cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] border border-border bg-surface px-3 py-2 text-xs text-ink-secondary transition-colors hover:border-primary/40"
                          >
                            <input
                              type="checkbox"
                              disabled={isFormReadOnly}
                              checked={checked}
                              onChange={(e) => {
                                setForm((prev) => ({
                                  ...prev,
                                  selectedPracticeAreaIds: e.target.checked
                                    ? [...prev.selectedPracticeAreaIds, pa.id]
                                    : prev.selectedPracticeAreaIds.filter((id) => id !== pa.id),
                                }));
                              }}
                              className="h-3.5 w-3.5 accent-primary"
                            />
                            <span className="truncate">{pa.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                {articles.length > 0 && (
                  <div>
                    <p className={LABEL_CLASS}>مقالات حقوقی مرتبط</p>
                    <div className="mt-2 grid max-h-44 grid-cols-1 gap-2 overflow-y-auto rounded-[var(--radius-sm)] border border-border bg-canvas p-3 sm:grid-cols-2">
                      {articles.map((art) => {
                        const checked = form.selectedArticleIds.includes(art.id);
                        return (
                          <label
                            key={art.id}
                            className="flex cursor-pointer items-center gap-2 text-xs text-ink-secondary"
                          >
                            <input
                              type="checkbox"
                              disabled={isFormReadOnly}
                              checked={checked}
                              onChange={(e) => {
                                setForm((prev) => ({
                                  ...prev,
                                  selectedArticleIds: e.target.checked
                                    ? [...prev.selectedArticleIds, art.id]
                                    : prev.selectedArticleIds.filter((id) => id !== art.id),
                                }));
                              }}
                              className="h-3.5 w-3.5 accent-primary"
                            />
                            <span className="truncate">{art.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </CmsFormSection>

            {/* 4. SEO & Publishing */}
            <CmsFormSection
              title="سئو و تنظیمات انتشار"
              description="متادیتای موتورهای جستجو، تاریخ انتشار و نمایش ویژه در کتابخانه ویدئوها."
            >
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label htmlFor="video-seo-title" className={LABEL_CLASS}>
                    عنوان سئو (SEO Title)
                  </label>
                  <input
                    id="video-seo-title"
                    type="text"
                    disabled={isFormReadOnly}
                    value={form.seoTitle}
                    onChange={(e) => setForm((prev) => ({ ...prev, seoTitle: e.target.value }))}
                    className={INPUT_CLASS}
                    placeholder="در صورت خالی بودن از عنوان اصلی استفاده می‌شود"
                  />
                </div>

                <div>
                  <label htmlFor="video-published-date" className={LABEL_CLASS}>
                    تاریخ انتشار
                  </label>
                  <input
                    id="video-published-date"
                    type="date"
                    disabled={isFormReadOnly || !canPublish}
                    value={form.publishedAtDate}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, publishedAtDate: e.target.value }))
                    }
                    className={`${INPUT_CLASS} bidi-ltr`}
                  />
                </div>

                <div className="md:col-span-2">
                  <label htmlFor="video-seo-desc" className={LABEL_CLASS}>
                    توضیحات سئو (Meta Description)
                  </label>
                  <textarea
                    id="video-seo-desc"
                    rows={2}
                    disabled={isFormReadOnly}
                    value={form.seoDescription}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, seoDescription: e.target.value }))
                    }
                    className={INPUT_CLASS}
                    placeholder="خلاصه سئو برای نمایش در نتایج گوگل..."
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-ink">
                    <input
                      type="checkbox"
                      disabled={isFormReadOnly}
                      checked={form.featured}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, featured: e.target.checked }))
                      }
                      className="h-4 w-4 accent-primary"
                    />
                    <span>نمایش به عنوان ویدئوی برگزیده در ابتدای کتابخانه ویدئوها</span>
                  </label>
                </div>
              </div>
            </CmsFormSection>

            {/* Publish readiness notice for Admin */}
            {canPublish && form.processingStatus !== 'ready' && (
              <div className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-6 text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-semibold">ویدئو هنوز در وضعیت «آماده پخش» نیست</p>
                  <p>
                    توصیه می‌شود پیش از انتشار عمومی، ابتدا فایل ویدئو را به Mux آپلود کرده و منتظر تکمیل پردازش بمانید. در صورت انتشار زودهنگام، در صفحه عمومی وضعیت «در حال آماده‌سازی» نمایش داده می‌شود.
                  </p>
                </div>
              </div>
            )}

            {/* Action bar */}
            {!isFormReadOnly && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={saving || uploading}
                    onClick={() => void saveVideo('draft')}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-border-strong bg-surface px-4 py-2 text-xs font-semibold text-ink transition-colors hover:bg-surface-subtle disabled:opacity-60"
                  >
                    {saving ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>ذخیره پیش‌نویس</span>
                  </button>

                  <button
                    type="button"
                    disabled={saving || uploading}
                    onClick={() => void saveVideo('in_review')}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100 disabled:opacity-60"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>ارسال برای بررسی</span>
                  </button>

                  {canPublish && (
                    <>
                      <button
                        type="button"
                        disabled={saving || uploading}
                        onClick={() => void saveVideo('published')}
                        className="btn-luxe inline-flex min-h-[42px] items-center gap-1.5 rounded-[var(--radius-sm)] bg-primary px-4 py-2 text-xs font-semibold text-ink-inverse shadow-subtle transition-colors hover:bg-primary-hover disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>انتشار عمومی</span>
                      </button>

                      {form.id && form.status !== 'archived' && (
                        <button
                          type="button"
                          disabled={saving || uploading}
                          onClick={() => void saveVideo('archived')}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-border bg-surface px-3.5 py-2 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-subtle disabled:opacity-60"
                        >
                          <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>بایگانی</span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        <MediaPickerModal
          open={mediaPickerOpen}
          client={client}
          profile={profile}
          selectedMediaId={form.coverMediaId}
          onClose={() => setMediaPickerOpen(false)}
          onSelect={(media) => {
            setForm((prev) => ({
              ...prev,
              coverMediaId: media.id,
              coverPreviewUrl: media.url,
            }));
            setMediaPickerOpen(false);
          }}
        />
      </div>
    );
  }

  // ========================== LIST WORKSPACE ==========================
  return (
    <div className="space-y-5">
      <CmsPageHeader
        title="مدیریت ویدئوهای آموزشی (Mux)"
        description="آپلود مستقیم ویدئوها به Mux، پیگیری وضعیت پردازش و مدیریت انتشار کتابخانه ویدئویی."
        count={totalItems}
        countLabel="ویدئو"
      />

      <CmsToolbar
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="جستجو در عنوان یا نشانی ویدئو..."
        createLabel={canCreate ? 'افزودن ویدئوی جدید' : undefined}
        onCreate={canCreate ? openCreateForm : undefined}
        onRefresh={() => void loadVideos()}
        loading={loading}
        onResetFilters={() => {
          setSearch('');
          setStatusFilter('all');
          setProcessingFilter('all');
          setPage(1);
        }}
        filters={[
          {
            label: 'فیلتر وضعیت انتشار',
            value: statusFilter,
            onChange: (val) => {
              setStatusFilter(val);
              setPage(1);
            },
            options: [
              { value: 'all', label: 'همه وضعیت‌های انتشار' },
              { value: 'draft', label: 'پیش‌نویس' },
              { value: 'in_review', label: 'در انتظار بررسی' },
              { value: 'published', label: 'منتشرشده' },
              { value: 'archived', label: 'بایگانی' },
            ],
          },
          {
            label: 'فیلتر وضعیت پردازش Mux',
            value: processingFilter,
            onChange: (val) => {
              setProcessingFilter(val);
              setPage(1);
            },
            options: [
              { value: 'all', label: 'همه وضعیت‌های Mux' },
              { value: 'draft', label: 'بدون فایل' },
              { value: 'uploading', label: 'در انتظار آپلود' },
              { value: 'processing', label: 'در حال پردازش' },
              { value: 'ready', label: 'آماده پخش' },
              { value: 'errored', label: 'خطا' },
            ],
          },
        ]}
      />

      <CmsDataTable
        columns={columns}
        rows={rows}
        loading={loading}
        error={error}
        emptyTitle="ویدئویی یافت نشد"
        emptyDescription="هنوز ویدئوی آموزشی مطابق با فیلتر فعلی ثبت نشده است."
        emptyAction={canCreate ? { label: 'ثبت اولین ویدئو', onClick: openCreateForm } : undefined}
        onRetry={() => void loadVideos()}
        renderMobileCard={(row) => {
          const meta = getVideoProcessingMeta(row.processing_status);
          const canEditRow = canProfileEditEntity(profile, 'video', {
            status: row.status,
            createdBy: row.created_by,
            presenterLawyerId: row.presenter_lawyer_id,
          });
          return (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="font-bold text-ink">{row.title}</p>
                    <DemoRecordBadge isDemo={row.is_demo} />
                  </div>
                  <p className="mt-0.5 truncate text-xs text-ink-muted bidi-ltr">/{row.slug}</p>
                </div>
                <StatusIndicator status={row.status} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
                <span
                  className={`inline-flex items-center rounded-[var(--radius-sm)] border px-2 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}
                >
                  {meta.labelFa}
                </span>
                <span className="tabular-nums bidi-ltr text-ink-muted">
                  {row.duration_display || '00:00'}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-soft">
                <span>
                  {row.presenter_lawyer_id ? lawyerMap.get(row.presenter_lawyer_id) ?? '—' : '—'}
                </span>
                <span>{formatPersianDateTime(row.updated_at)}</span>
              </div>
              <div className="flex items-center gap-2 border-t border-border pt-2.5">
                <button
                  type="button"
                  onClick={() => void openEditForm(row.id)}
                  className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-border-strong bg-canvas/40 px-3 text-xs font-medium text-ink transition-colors hover:border-primary/40 hover:text-primary"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{canEditRow ? 'ویرایش' : 'مشاهده'}</span>
                </button>
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(row)}
                    aria-label={`حذف ${row.title}`}
                    className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-[var(--radius-sm)] border border-border text-red-700 transition-colors hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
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
        open={Boolean(deleteTarget)}
        title="حذف ویدئوی آموزشی"
        description={`آیا از حذف دائمی ویدئوی «${deleteTarget?.title ?? ''}» اطمینان دارید؟ این عملیات قابل بازگشت نیست.`}
        confirmLabel="حذف ویدئو"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
