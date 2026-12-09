import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Mail,
  Phone,
  Save,
  ShieldCheck,
  Trash2,
  UserCheck,
  Video,
  Building2,
} from 'lucide-react';
import type { TypedSupabaseClient } from '@/lib/supabase/client';
import type { ConsultationStatus, PreferredContactMethod } from '@/types/supabase';
import {
  formatPersianDateTime,
  isSessionExpiredError,
  mapAuthErrorToPersian,
} from '../../authUtils';
import { logAdminActivity } from '../../cmsUtils';
import type { AdminUserProfile } from '../../types';
import {
  CmsDataTable,
  CmsFormSection,
  CmsPageHeader,
  CmsPagination,
  CmsToolbar,
  ConfirmDialog,
  INPUT_CLASS,
  LABEL_CLASS,
  StatusIndicator,
  type CmsTableColumn,
} from './CmsPrimitives';
import type { ToastTone } from './ToastRegion';

interface ConsultationsManagerProps {
  readonly client: TypedSupabaseClient;
  readonly profile: AdminUserProfile;
  readonly onToast: (tone: ToastTone, title: string, detail?: string) => void;
  readonly onSessionExpired: () => Promise<void>;
  readonly onDataChanged?: () => void;
}

interface ConsultationRow {
  readonly id: string;
  readonly full_name: string;
  readonly phone: string;
  readonly normalized_phone: string;
  readonly email: string | null;
  readonly practice_area_slug: string | null;
  readonly preferred_contact_method: PreferredContactMethod;
  readonly summary: string;
  readonly privacy_consent: boolean;
  readonly status: ConsultationStatus;
  readonly assigned_lawyer_id: string | null;
  readonly internal_notes: string;
  readonly created_at: string;
  readonly updated_at: string;
}

interface LawyerOption {
  readonly id: string;
  readonly fullName: string;
}

const PAGE_SIZE = 12;

const CONSULTATION_STATUS_OPTIONS: readonly {
  readonly value: ConsultationStatus;
  readonly label: string;
}[] = [
  { value: 'new', label: 'جدید (بررسی‌نشده)' },
  { value: 'reviewing', label: 'در حال بررسی' },
  { value: 'contacted', label: 'تماس گرفته شده' },
  { value: 'completed', label: 'تکمیل‌شده' },
  { value: 'archived', label: 'بایگانی‌شده' },
];

function getContactMethodMeta(method: PreferredContactMethod): {
  readonly label: string;
  readonly kind: PreferredContactMethod;
} {
  switch (method) {
    case 'phone':
      return { label: 'تماس تلفنی', kind: 'phone' };
    case 'video':
      return { label: 'جلسه آنلاین تصویری', kind: 'video' };
    case 'in_person':
      return { label: 'مشاوره حضوری', kind: 'in_person' };
    case 'email':
      return { label: 'پاسخ ایمیلی', kind: 'email' };
  }
}

export function ConsultationsManager({
  client,
  profile,
  onToast,
  onSessionExpired,
  onDataChanged,
}: ConsultationsManagerProps) {
  const isAdmin = profile.role === 'admin';
  const isLawyer = profile.role === 'lawyer';

  const [rows, setRows] = useState<readonly ConsultationRow[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [lawyers, setLawyers] = useState<readonly LawyerOption[]>([]);
  const [practiceAreaTitles, setPracticeAreaTitles] = useState<ReadonlyMap<string, string>>(
    () => new Map(),
  );

  // Selected request triage detail state
  const [selected, setSelected] = useState<ConsultationRow | null>(null);
  const [editStatus, setEditStatus] = useState<ConsultationStatus>('new');
  const [editAssignedLawyerId, setEditAssignedLawyerId] = useState<string>('');
  const [editInternalNotes, setEditInternalNotes] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<ConsultationRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadLookups = useCallback(async () => {
    try {
      const [lawyerRes, paRes] = await Promise.all([
        client.from('lawyers').select('id, full_name').order('full_name', { ascending: true }),
        client.from('practice_areas').select('slug, title'),
      ]);
      setLawyers((lawyerRes.data ?? []).map((l) => ({ id: l.id, fullName: l.full_name })));
      const map = new Map<string, string>();
      for (const pa of paRes.data ?? []) {
        map.set(pa.slug, pa.title);
      }
      map.set('other', 'سایر موضوعات حقوقی');
      setPracticeAreaTitles(map);
    } catch {
      // Non-fatal lookup failure
    }
  }, [client]);

  const loadConsultations = useCallback(async () => {
    // Lawyers without a linked lawyer profile cannot hold assigned consultations
    if (isLawyer && !profile.lawyerId) {
      setRows([]);
      setTotalItems(0);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      let query = client
        .from('consultation_requests')
        .select(
          'id, full_name, phone, normalized_phone, email, practice_area_slug, preferred_contact_method, summary, privacy_consent, status, assigned_lawyer_id, internal_notes, created_at, updated_at',
          { count: 'exact' },
        )
        .order('created_at', { ascending: false })
        .range(from, to);

      if (isLawyer && profile.lawyerId) {
        query = query.eq('assigned_lawyer_id', profile.lawyerId);
      } else if (isAdmin && assigneeFilter !== 'all') {
        if (assigneeFilter === 'unassigned') {
          query = query.is('assigned_lawyer_id', null);
        } else {
          query = query.eq('assigned_lawyer_id', assigneeFilter);
        }
      }

      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter as ConsultationStatus);
      }

      if (search.trim()) {
        const clean = search.trim().replace(/[,%]/g, '');
        query = query.or(
          `full_name.ilike.%${clean}%,phone.ilike.%${clean}%,normalized_phone.ilike.%${clean}%,email.ilike.%${clean}%,summary.ilike.%${clean}%`,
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
  }, [
    assigneeFilter,
    client,
    isAdmin,
    isLawyer,
    onSessionExpired,
    page,
    profile.lawyerId,
    search,
    statusFilter,
  ]);

  useEffect(() => {
    void loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    void loadConsultations();
  }, [loadConsultations]);

  function openDetail(row: ConsultationRow) {
    setSelected(row);
    setEditStatus(row.status);
    setEditAssignedLawyerId(row.assigned_lawyer_id ?? '');
    setEditInternalNotes(row.internal_notes ?? '');
    setSaveError(null);
  }

  async function handleSaveTriage() {
    if (!selected) return;
    setSaving(true);
    setSaveError(null);
    try {
      const updatePatch: {
        status: ConsultationStatus;
        internal_notes: string;
        assigned_lawyer_id?: string | null;
      } = {
        status: editStatus,
        internal_notes: editInternalNotes.trim(),
      };

      // Only admin may assign/reassign lawyers (RLS enforces lawyer keeps own assigned_lawyer_id)
      if (isAdmin) {
        updatePatch.assigned_lawyer_id = editAssignedLawyerId || null;
      }

      const { error: updateErr } = await client
        .from('consultation_requests')
        .update(updatePatch)
        .eq('id', selected.id);

      if (updateErr) {
        if (isSessionExpiredError(updateErr)) {
          await onSessionExpired();
          return;
        }
        throw updateErr;
      }

      // Sanitized audit log — zero raw visitor PII stored in activity_logs
      await logAdminActivity(
        client,
        profile.id,
        'consultation_triaged',
        'consultation_requests',
        selected.id,
        {
          status: editStatus,
          assigned_lawyer_id: isAdmin ? editAssignedLawyerId || null : selected.assigned_lawyer_id,
        },
      );

      setSelected((prev) =>
        prev
          ? {
              ...prev,
              status: editStatus,
              internal_notes: editInternalNotes.trim(),
              assigned_lawyer_id: isAdmin
                ? editAssignedLawyerId || null
                : prev.assigned_lawyer_id,
            }
          : null,
      );

      onToast('success', 'وضعیت درخواست مشاوره به‌روزرسانی شد');
      void loadConsultations();
      onDataChanged?.();
    } catch (err) {
      setSaveError(mapAuthErrorToPersian(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || !isAdmin) return;
    setDeleting(true);
    try {
      const { error: delErr } = await client
        .from('consultation_requests')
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
        'consultation_deleted',
        'consultation_requests',
        deleteTarget.id,
        { previous_status: deleteTarget.status },
      );

      onToast('success', 'درخواست مشاوره حذف شد');
      if (selected?.id === deleteTarget.id) {
        setSelected(null);
      }
      setDeleteTarget(null);
      void loadConsultations();
      onDataChanged?.();
    } catch (err) {
      onToast('error', 'خطا در حذف درخواست مشاوره', mapAuthErrorToPersian(err));
    } finally {
      setDeleting(false);
    }
  }

  const lawyerMap = new Map(lawyers.map((l) => [l.id, l.fullName]));

  const columns: readonly CmsTableColumn<ConsultationRow>[] = [
    {
      key: 'applicant',
      header: 'متقاضی و تماس',
      render: (row) => (
        <div className="min-w-[180px]">
          <p className="font-semibold text-ink">{row.full_name}</p>
          <p className="mt-0.5 text-xs text-ink-muted bidi-ltr">
            {row.normalized_phone || row.phone}
          </p>
        </div>
      ),
    },
    {
      key: 'practice',
      header: 'حوزه موضوعی',
      render: (row) => (
        <span className="text-xs text-ink-secondary">
          {row.practice_area_slug
            ? practiceAreaTitles.get(row.practice_area_slug) ?? row.practice_area_slug
            : '—'}
        </span>
      ),
    },
    {
      key: 'method',
      header: 'روش تماس',
      render: (row) => (
        <span className="text-xs text-ink-secondary">
          {getContactMethodMeta(row.preferred_contact_method).label}
        </span>
      ),
    },
    {
      key: 'assignee',
      header: 'وکیل مسئول',
      render: (row) => (
        <span className="text-xs text-ink-secondary">
          {row.assigned_lawyer_id ? lawyerMap.get(row.assigned_lawyer_id) ?? 'تخصیص‌یافته' : 'ارجاع‌نشده'}
        </span>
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
    {
      key: 'actions',
      header: 'عملیات',
      render: (row) => (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openDetail(row)}
            className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:border-primary/40 hover:bg-surface-subtle hover:text-primary"
          >
            <span>بررسی و پیگیری</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setDeleteTarget(row)}
              className="inline-flex items-center rounded-[var(--radius-sm)] border border-border bg-surface p-1.5 text-red-700 hover:bg-red-50"
              aria-label={`حذف درخواست ${row.full_name}`}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      ),
    },
  ];

  // ========================== DETAIL TRIAGE VIEW ==========================
  if (selected) {
    const contactMeta = getContactMethodMeta(selected.preferred_contact_method);
    const dialNumber = (selected.normalized_phone || selected.phone).replace(/[^\d+]/g, '');

    return (
      <div className="space-y-6">
        <CmsPageHeader
          title={`پرونده مشاوره: ${selected.full_name}`}
          description={`ثبت‌شده در ${formatPersianDateTime(selected.created_at)}`}
          backAction={{
            label: 'بازگشت به فهرست درخواست‌ها',
            onClick: () => setSelected(null),
          }}
          statusBadge={<StatusIndicator status={selected.status} />}
        />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Submitted Visitor Details */}
          <div className="space-y-6 lg:col-span-7">
            <CmsFormSection
              title="مشخصات متقاضی و خلاصه موضوع"
              description="اطلاعات محرمانه ثبت‌شده توسط متقاضی از طریق فرم عمومی مشاوره."
            >
              <div className="space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-[var(--radius-sm)] border border-border bg-canvas/50 p-3.5">
                    <p className="text-[11px] text-ink-muted">نام و نام خانوادگی</p>
                    <p className="mt-1 text-sm font-semibold text-ink">{selected.full_name}</p>
                  </div>

                  <div className="rounded-[var(--radius-sm)] border border-border bg-canvas/50 p-3.5">
                    <p className="text-[11px] text-ink-muted">شماره تماس استانداردشده</p>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <a
                        href={`tel:${dialNumber}`}
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-accent bidi-ltr"
                      >
                        <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{selected.normalized_phone || selected.phone}</span>
                      </a>
                    </div>
                  </div>

                  <div className="rounded-[var(--radius-sm)] border border-border bg-canvas/50 p-3.5">
                    <p className="text-[11px] text-ink-muted">نشانی ایمیل</p>
                    {selected.email ? (
                      <a
                        href={`mailto:${selected.email}`}
                        className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:text-accent bidi-ltr"
                      >
                        <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{selected.email}</span>
                      </a>
                    ) : (
                      <p className="mt-1 text-xs text-ink-muted">ثبت نشده</p>
                    )}
                  </div>

                  <div className="rounded-[var(--radius-sm)] border border-border bg-canvas/50 p-3.5">
                    <p className="text-[11px] text-ink-muted">حوزه تخصصی و روش تماس</p>
                    <p className="mt-1 text-xs font-semibold text-ink">
                      {selected.practice_area_slug
                        ? practiceAreaTitles.get(selected.practice_area_slug) ??
                          selected.practice_area_slug
                        : 'نامشخص'}
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-ink-secondary">
                      {contactMeta.kind === 'video' ? (
                        <Video className="h-3 w-3" aria-hidden="true" />
                      ) : contactMeta.kind === 'in_person' ? (
                        <Building2 className="h-3 w-3" aria-hidden="true" />
                      ) : contactMeta.kind === 'email' ? (
                        <Mail className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <Phone className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>{contactMeta.label}</span>
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-ink">خلاصه شرح موضوع</p>
                  <div className="mt-2 whitespace-pre-wrap rounded-[var(--radius-sm)] border border-border bg-canvas p-4 text-sm leading-8 text-ink-secondary">
                    {selected.summary}
                  </div>
                </div>

                <div className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
                  <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {selected.privacy_consent
                      ? 'متقاضی سلب مسئولیت حقوقی و سیاست حریم خصوصی را پیش از ارسال تایید کرده است.'
                      : 'تاییدیه حریم خصوصی ثبت نشده است.'}
                  </span>
                </div>
              </div>
            </CmsFormSection>
          </div>

          {/* Right: Triage Controls */}
          <div className="space-y-6 lg:col-span-5">
            <CmsFormSection
              title="تریاژ، ارجاع و یادداشت داخلی"
              description="تغییرات وضعیت و یادداشت‌های داخلی محرمانه هستند و هرگز در سایت عمومی نمایش داده نمی‌شوند."
            >
              <div className="space-y-4">
                {saveError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{saveError}</span>
                  </div>
                )}

                <div>
                  <label htmlFor="triage-status" className={LABEL_CLASS}>
                    وضعیت پیگیری
                  </label>
                  <select
                    id="triage-status"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as ConsultationStatus)}
                    className={INPUT_CLASS}
                  >
                    {CONSULTATION_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="triage-lawyer" className={LABEL_CLASS}>
                    ارجاع به وکیل مسئول
                  </label>
                  {isAdmin ? (
                    <select
                      id="triage-lawyer"
                      value={editAssignedLawyerId}
                      onChange={(e) => setEditAssignedLawyerId(e.target.value)}
                      className={INPUT_CLASS}
                    >
                      <option value="">ارجاع‌نشده (صف دبیرخانه)</option>
                      {lawyers.map((lawyer) => (
                        <option key={lawyer.id} value={lawyer.id}>
                          {lawyer.fullName}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="mt-1 flex items-center gap-2 border border-border bg-surface-subtle px-3 py-2 text-xs text-ink-secondary">
                      <UserCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      <span>
                        {selected.assigned_lawyer_id
                          ? lawyerMap.get(selected.assigned_lawyer_id) ?? 'ارجاع‌شده به شما'
                          : 'ارجاع‌نشده'}
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <label htmlFor="triage-notes" className={LABEL_CLASS}>
                    یادداشت‌های داخلی دبیرخانه / وکیل
                  </label>
                  <textarea
                    id="triage-notes"
                    rows={6}
                    value={editInternalNotes}
                    onChange={(e) => setEditInternalNotes(e.target.value)}
                    placeholder="نتیجه بررسی تعارض منافع، زمان تماس، خلاصه هماهنگی جلسه..."
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveTriage()}
                    className="btn-luxe inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--radius-sm)] bg-primary px-4 py-2 text-xs font-semibold text-ink-inverse hover:bg-primary-hover disabled:opacity-60"
                  >
                    {saving ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>ذخیره تغییرات تریاژ</span>
                  </button>

                  {editStatus !== 'completed' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setEditStatus('contacted')}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-[var(--radius-sm)] border border-border bg-surface px-3 py-2 text-xs font-medium text-ink hover:bg-surface-subtle"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      <span>علامت «تماس گرفته شده»</span>
                    </button>
                  )}
                </div>
              </div>
            </CmsFormSection>
          </div>
        </div>
      </div>
    );
  }

  // ========================== LIST WORKSPACE ==========================
  return (
    <div className="space-y-5">
      <CmsPageHeader
        title="مدیریت درخواست‌های مشاوره حقوقی"
        description={
          isAdmin
            ? 'مشاهده، بررسی تعارض منافع، ارجاع به وکیل مسئول و ثبت یادداشت‌های داخلی.'
            : 'در این بخش صرفاً درخواست‌های مشاوره‌ای که توسط مدیر سامانه به شما ارجاع داده شده است نمایش داده می‌شوند.'
        }
        count={totalItems}
        countLabel="درخواست"
      />

      {isLawyer && !profile.lawyerId && (
        <div className="rounded-[var(--radius-md)] border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-6 text-amber-900">
          حساب کاربری شما هنوز به پروفایل وکیل در جدول <code>lawyers</code> متصل نشده است؛ بنابراین درخواست مشاوره‌ای به نام شما قابل نمایش نیست. برای اتصال پروفایل با مدیر سامانه تماس بگیرید.
        </div>
      )}

      <CmsToolbar
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="جستجو در نام، شماره تماس، ایمیل یا خلاصه موضوع..."
        onResetFilters={() => {
          setSearch('');
          setStatusFilter('all');
          setAssigneeFilter('all');
          setPage(1);
        }}
        onRefresh={() => void loadConsultations()}
        loading={loading}
        filters={[
          {
            label: 'فیلتر وضعیت پیگیری',
            value: statusFilter,
            onChange: (val) => {
              setStatusFilter(val);
              setPage(1);
            },
            options: [
              { value: 'all', label: 'همه وضعیت‌ها' },
              ...CONSULTATION_STATUS_OPTIONS,
            ],
          },
          ...(isAdmin
            ? [
                {
                  label: 'فیلتر وکیل مسئول',
                  value: assigneeFilter,
                  onChange: (val: string) => {
                    setAssigneeFilter(val);
                    setPage(1);
                  },
                  options: [
                    { value: 'all', label: 'همه وکلا' },
                    { value: 'unassigned', label: 'ارجاع‌نشده (صف دبیرخانه)' },
                    ...lawyers.map((l) => ({ value: l.id, label: l.fullName })),
                  ],
                },
              ]
            : []),
        ]}
      />

      <CmsDataTable
        columns={columns}
        rows={rows}
        loading={loading}
        error={error}
        emptyTitle="درخواست مشاوره‌ای یافت نشد"
        emptyDescription={
          isAdmin
            ? 'درخواست مشاوره‌ای مطابق با فیلتر فعلی ثبت نشده است.'
            : 'هنوز درخواست مشاوره‌ای به شما ارجاع داده نشده است.'
        }
        onRetry={() => void loadConsultations()}
        renderMobileCard={(row) => (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">{row.full_name}</p>
                <p className="mt-0.5 text-xs text-ink-muted bidi-ltr">
                  {row.normalized_phone || row.phone}
                </p>
              </div>
              <StatusIndicator status={row.status} />
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-muted">
              <span>
                {row.practice_area_slug
                  ? practiceAreaTitles.get(row.practice_area_slug) ?? row.practice_area_slug
                  : 'موضوع عمومی'}
              </span>
              <span>·</span>
              <span>{getContactMethodMeta(row.preferred_contact_method).label}</span>
              <span>·</span>
              <span>
                {row.assigned_lawyer_id
                  ? lawyerMap.get(row.assigned_lawyer_id) ?? 'تخصیص‌یافته'
                  : 'ارجاع‌نشده'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5">
              <span className="text-[11px] tabular-nums text-ink-soft">
                {formatPersianDateTime(row.created_at)}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openDetail(row)}
                  className="inline-flex min-h-[34px] items-center rounded-[var(--radius-sm)] border border-border bg-surface px-3 text-xs font-medium text-ink hover:border-primary/40 hover:text-primary"
                >
                  بررسی و پیگیری
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(row)}
                    className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-[var(--radius-sm)] border border-border text-red-700 hover:bg-red-50"
                    aria-label={`حذف درخواست ${row.full_name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      />

      <CmsPagination
        page={page}
        pageSize={PAGE_SIZE}
        totalItems={totalItems}
        onPageChange={setPage}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="حذف درخواست مشاوره"
        description={`آیا از حذف دائمی درخواست مشاوره «${deleteTarget?.full_name ?? ''}» اطمینان دارید؟`}
        confirmLabel="حذف درخواست"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
