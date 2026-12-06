import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Info,
  Loader2,
  ShieldAlert,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { TypedSupabaseClient } from '@/lib/supabase/client';
import type { CommentStatus, CommentTargetType } from '@/types/supabase';
import {
  formatPersianDateTime,
  isSessionExpiredError,
  mapAuthErrorToPersian,
} from '../../authUtils';
import { logAdminActivity } from '../../cmsUtils';
import type { AdminUserProfile } from '../../types';
import {
  CmsDataTable,
  CmsPagination,
  CmsToolbar,
  ConfirmDialog,
  StatusIndicator,
  type CmsTableColumn,
} from './CmsPrimitives';
import type { ToastTone } from './ToastRegion';

interface CommentsManagerProps {
  readonly client: TypedSupabaseClient;
  readonly profile: AdminUserProfile;
  readonly onToast: (tone: ToastTone, title: string, detail?: string) => void;
  readonly onSessionExpired: () => Promise<void>;
  readonly onDataChanged?: () => void;
}

interface CommentRow {
  readonly id: string;
  readonly target_type: CommentTargetType;
  readonly target_id: string;
  readonly author_name: string;
  readonly author_email: string;
  readonly body: string;
  readonly status: CommentStatus;
  readonly moderated_at: string | null;
  readonly created_at: string;
}

const PAGE_SIZE = 12;

function getTargetTypeLabelFa(type: CommentTargetType): string {
  switch (type) {
    case 'article':
      return 'مقاله حقوقی';
    case 'blog':
      return 'وبلاگ';
    case 'video':
      return 'ویدئوی آموزشی';
  }
}

export function CommentsManager({
  client,
  profile,
  onToast,
  onSessionExpired,
  onDataChanged,
}: CommentsManagerProps) {
  const canModerate = profile.role === 'admin';

  const [rows, setRows] = useState<readonly CommentRow[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [commentsEnabled, setCommentsEnabled] = useState<boolean | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CommentRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadComments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      let query = client
        .from('comments')
        .select(
          'id, target_type, target_id, author_name, author_email, body, status, moderated_at, created_at',
          { count: 'exact' },
        )
        .order('created_at', { ascending: false })
        .range(from, to);

      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter as CommentStatus);
      }

      if (search.trim()) {
        const clean = search.trim().replace(/[,%]/g, '');
        query = query.or(
          `author_name.ilike.%${clean}%,author_email.ilike.%${clean}%,body.ilike.%${clean}%`,
        );
      }

      const [commentsRes, settingsRes] = await Promise.all([
        query,
        client.from('site_settings').select('comments_enabled').limit(1).maybeSingle(),
      ]);

      if (commentsRes.error) {
        if (isSessionExpiredError(commentsRes.error)) {
          await onSessionExpired();
          return;
        }
        throw commentsRes.error;
      }

      setRows(commentsRes.data ?? []);
      setTotalItems(commentsRes.count ?? 0);
      setCommentsEnabled(
        settingsRes.data ? Boolean(settingsRes.data.comments_enabled) : false,
      );
    } catch (err) {
      setError(mapAuthErrorToPersian(err));
    } finally {
      setLoading(false);
    }
  }, [client, onSessionExpired, page, search, statusFilter]);

  useEffect(() => {
    void loadComments();
  }, [loadComments]);

  async function moderateComment(row: CommentRow, nextStatus: CommentStatus) {
    if (!canModerate) return;
    setBusyId(row.id);
    try {
      const { error: updateErr } = await client
        .from('comments')
        .update({
          status: nextStatus,
          moderated_by: profile.id,
          moderated_at: new Date().toISOString(),
        })
        .eq('id', row.id);

      if (updateErr) {
        if (isSessionExpiredError(updateErr)) {
          await onSessionExpired();
          return;
        }
        throw updateErr;
      }

      await logAdminActivity(
        client,
        profile.id,
        `comment_moderated_${nextStatus}`,
        'comments',
        row.id,
        { target_type: row.target_type, status: nextStatus },
      );

      onToast(
        'success',
        nextStatus === 'approved'
          ? 'دیدگاه تایید شد'
          : nextStatus === 'spam'
            ? 'دیدگاه به عنوان هرزنامه علامت‌گذاری شد'
            : 'دیدگاه رد شد',
      );
      void loadComments();
      onDataChanged?.();
    } catch (err) {
      onToast('error', 'خطا در به‌روزرسانی وضعیت دیدگاه', mapAuthErrorToPersian(err));
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || !canModerate) return;
    setDeleting(true);
    try {
      const { error: delErr } = await client
        .from('comments')
        .delete()
        .eq('id', deleteTarget.id);
      if (delErr) {
        if (isSessionExpiredError(delErr)) {
          await onSessionExpired();
          return;
        }
        throw delErr;
      }

      await logAdminActivity(client, profile.id, 'comment_deleted', 'comments', deleteTarget.id, {
        target_type: deleteTarget.target_type,
      });

      onToast('success', 'دیدگاه حذف شد');
      setDeleteTarget(null);
      void loadComments();
      onDataChanged?.();
    } catch (err) {
      onToast('error', 'خطا در حذف دیدگاه', mapAuthErrorToPersian(err));
    } finally {
      setDeleting(false);
    }
  }

  const columns: readonly CmsTableColumn<CommentRow>[] = [
    {
      key: 'author',
      header: 'نویسنده دیدگاه',
      render: (row) => (
        <div className="min-w-[150px]">
          <p className="font-semibold text-ink">{row.author_name}</p>
          <p className="mt-0.5 text-[11px] text-ink-muted bidi-ltr">{row.author_email}</p>
        </div>
      ),
    },
    {
      key: 'body',
      header: 'متن دیدگاه',
      render: (row) => (
        <div className="max-w-md space-y-1">
          <p className="line-clamp-3 text-xs leading-6 text-ink-secondary">{row.body}</p>
          <p className="text-[11px] text-ink-soft">
            بخش: {getTargetTypeLabelFa(row.target_type)}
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
      key: 'created',
      header: 'تاریخ ثبت',
      render: (row) => (
        <span className="text-xs text-ink-muted">{formatPersianDateTime(row.created_at)}</span>
      ),
    },
    ...(canModerate
      ? [
          {
            key: 'actions',
            header: 'تایید / مدیریت',
            render: (row: CommentRow) => {
              const isBusy = busyId === row.id;
              return (
                <div className="flex flex-wrap items-center gap-1.5">
                  {isBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
                  ) : (
                    <>
                      {row.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => void moderateComment(row, 'approved')}
                          className="inline-flex items-center gap-1 border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-900 hover:bg-emerald-100"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>تایید</span>
                        </button>
                      )}
                      {row.status !== 'rejected' && (
                        <button
                          type="button"
                          onClick={() => void moderateComment(row, 'rejected')}
                          className="inline-flex items-center gap-1 border border-border bg-surface px-2 py-1 text-[11px] font-medium text-ink-secondary hover:bg-surface-subtle"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>رد</span>
                        </button>
                      )}
                      {row.status !== 'spam' && (
                        <button
                          type="button"
                          onClick={() => void moderateComment(row, 'spam')}
                          className="inline-flex items-center gap-1 border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100"
                        >
                          <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>هرزنامه</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(row)}
                        className="inline-flex items-center border border-border bg-surface p-1.5 text-red-700 hover:bg-red-50"
                        aria-label={`حذف دیدگاه ${row.author_name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </>
                  )}
                </div>
              );
            },
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-bold text-ink">صف بررسی و مدیریت دیدگاه‌ها</h2>
        <p className="text-xs text-ink-muted">
          تمامی دیدگاه‌های ارسالی ابتدا در وضعیت «در انتظار تایید» ذخیره می‌شوند و تا پیش از تایید مدیر در سایت عمومی نمایش داده نمی‌شوند.
        </p>
      </div>

      {commentsEnabled !== null && (
        <div
          className={`flex items-start gap-2.5 border px-4 py-3 text-xs leading-6 ${
            commentsEnabled
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-border bg-surface-subtle text-ink-secondary'
          }`}
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {commentsEnabled
              ? 'سامانه ثبت دیدگاه عمومی در تنظیمات سایت فعال است.'
              : 'سامانه ثبت دیدگاه عمومی به‌طور پیش‌فرض غیرفعال است. در صورت نیاز، مدیر سامانه می‌تواند آن را از بخش «تنظیمات» فعال کند.'}
          </span>
        </div>
      )}

      {!canModerate && (
        <div className="border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          دسترسی شما به بخش دیدگاه‌ها مطابق سیاست‌های امنیتی فقط‌خواندنی است؛ تایید، رد یا حذف دیدگاه‌ها صرفاً توسط مدیر سامانه انجام می‌شود.
        </div>
      )}

      <CmsToolbar
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="جستجو در نام نویسنده، ایمیل یا متن دیدگاه..."
        onRefresh={() => void loadComments()}
        loading={loading}
        filters={[
          {
            label: 'فیلتر وضعیت دیدگاه',
            value: statusFilter,
            onChange: (val) => {
              setStatusFilter(val);
              setPage(1);
            },
            options: [
              { value: 'all', label: 'همه وضعیت‌ها' },
              { value: 'pending', label: 'در انتظار تایید' },
              { value: 'approved', label: 'تاییدشده' },
              { value: 'rejected', label: 'ردشده' },
              { value: 'spam', label: 'هرزنامه' },
            ],
          },
        ]}
      />

      <CmsDataTable
        columns={columns}
        rows={rows}
        loading={loading}
        error={error}
        emptyTitle="دیدگاهی ثبت نشده است"
        emptyDescription="در حال حاضر دیدگاهی مطابق با فیلتر انتخاب‌شده وجود ندارد."
        onRetry={() => void loadComments()}
      />

      <CmsPagination
        page={page}
        pageSize={PAGE_SIZE}
        totalItems={totalItems}
        onPageChange={setPage}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="حذف دیدگاه"
        description={`آیا از حذف دائمی دیدگاه «${deleteTarget?.author_name ?? ''}» اطمینان دارید؟`}
        confirmLabel="حذف دیدگاه"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
