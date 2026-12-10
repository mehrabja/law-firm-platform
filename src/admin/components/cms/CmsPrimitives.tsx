import { useEffect, useRef, type ReactNode } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { toPersianDigits } from '@/lib/formatters';
import { FOCUSABLE_SELECTOR, getWrappedFocusIndex } from '@/lib/focusTrap';
import { getPublicationStatusLabelFa } from '../../config';

/**
 * Clean typographic status indicator (zero pill clutter).
 */
export function StatusIndicator({ status }: { readonly status: string }) {
  const { label, tone } = getPublicationStatusLabelFa(status);
  const dotClass =
    tone === 'published'
      ? 'bg-primary'
      : tone === 'review'
        ? 'bg-accent'
        : tone === 'draft'
          ? 'bg-ink-soft'
          : 'bg-border-strong';
  const textClass =
    tone === 'published'
      ? 'text-primary font-semibold'
      : tone === 'review'
        ? 'text-accent font-semibold'
        : 'text-ink-muted';

  return (
    <span className={`inline-flex items-center gap-2 text-xs ${textClass}`}>
      <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} />
      <span>{label}</span>
    </span>
  );
}

/**
 * Explicit non-production marker for seeded/demo records (`is_demo = true`).
 */
export function DemoRecordBadge({ isDemo }: { readonly isDemo?: boolean }) {
  if (!isDemo) return null;
  return (
    <span
      title="رکورد آزمایشی (Demo) در وب‌سایت عمومی منتشرشده نمایش داده نمی‌شود"
      className="inline-flex items-center rounded-[var(--radius-sm)] border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900"
    >
      آزمایشی (Demo)
    </span>
  );
}

interface CmsPageHeaderProps {
  readonly title: string;
  readonly description?: string;
  readonly count?: number | null;
  readonly countLabel?: string;
  readonly backAction?: {
    readonly label: string;
    readonly onClick: () => void;
  };
  readonly statusBadge?: ReactNode;
  readonly actions?: ReactNode;
}

export function CmsPageHeader({
  title,
  description,
  count,
  countLabel = 'رکورد',
  backAction,
  statusBadge,
  actions,
}: CmsPageHeaderProps) {
  return (
    <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {backAction && (
          <button
            type="button"
            onClick={backAction.onClick}
            className="mb-2.5 inline-flex min-h-[34px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-border bg-surface px-3 py-1 text-xs font-medium text-ink-muted transition-colors hover:border-primary/40 hover:bg-surface-subtle hover:text-primary"
          >
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{backAction.label}</span>
          </button>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="font-display text-xl font-bold text-ink sm:text-2xl">
            {title}
          </h2>
          {typeof count === 'number' && (
            <span className="tabular-nums rounded-[var(--radius-sm)] border border-border bg-surface-subtle px-2.5 py-0.5 text-xs font-medium text-ink-secondary">
              {toPersianDigits(count)} {countLabel}
            </span>
          )}
          {statusBadge}
        </div>

        {description && (
          <p className="mt-1.5 max-w-2xl text-xs leading-6 text-ink-muted sm:text-sm">
            {description}
          </p>
        )}
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}

export interface CmsFilterOption {
  readonly value: string;
  readonly label: string;
}

export interface CmsToolbarFilter {
  readonly label: string;
  readonly value: string;
  readonly options: readonly CmsFilterOption[];
  readonly onChange: (value: string) => void;
}

interface CmsToolbarProps {
  readonly searchValue: string;
  readonly searchPlaceholder?: string;
  readonly onSearchChange: (value: string) => void;
  readonly statusFilter?: string;
  readonly statusOptions?: readonly CmsFilterOption[];
  readonly onStatusFilterChange?: (value: string) => void;
  readonly filters?: readonly CmsToolbarFilter[];
  readonly extraFilters?: ReactNode;
  readonly activeFilterCount?: number;
  readonly onResetFilters?: () => void;
  readonly createLabel?: string;
  readonly onCreate?: () => void;
  readonly primaryAction?: {
    readonly label: string;
    readonly onClick: () => void;
  };
  readonly onRefresh?: () => void;
  readonly loading?: boolean;
}

export function CmsToolbar({
  searchValue,
  searchPlaceholder = 'جستجو در عنوان یا شناسه...',
  onSearchChange,
  statusFilter,
  statusOptions,
  onStatusFilterChange,
  filters,
  extraFilters,
  activeFilterCount,
  onResetFilters,
  createLabel,
  onCreate,
  primaryAction,
  onRefresh,
  loading = false,
}: CmsToolbarProps) {
  const resolvedCreateLabel = primaryAction?.label ?? createLabel;
  const resolvedOnCreate = primaryAction?.onClick ?? onCreate;

  const hasCustomFilter =
    Boolean(searchValue.trim()) ||
    Boolean(statusFilter && statusFilter !== 'all') ||
    Boolean(filters?.some((f) => f.value !== 'all')) ||
    Boolean(activeFilterCount && activeFilterCount > 0);

  return (
    <div className="admin-card-surface flex flex-col gap-3 border border-border bg-surface p-3.5 sm:p-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-1 flex-wrap items-center gap-2.5">
        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search
            className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="min-h-[40px] w-full rounded-[var(--radius-sm)] border border-border-strong bg-canvas/40 py-2 ps-9 pe-9 text-base text-ink placeholder:text-ink-soft/75 focus:border-primary focus:bg-surface focus:outline-none sm:text-sm"
          />
          {searchValue.length > 0 && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="پاک کردن عبارت جستجو"
              className="absolute end-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-[var(--radius-sm)] text-ink-soft hover:bg-surface-subtle hover:text-ink"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {statusOptions && onStatusFilterChange && (
          <select
            value={statusFilter ?? 'all'}
            onChange={(e) => onStatusFilterChange(e.target.value)}
            aria-label="فیلتر بر اساس وضعیت"
            className="min-h-[40px] rounded-[var(--radius-sm)] border border-border-strong bg-canvas/40 px-3 py-2 text-base text-ink focus:border-primary focus:bg-surface focus:outline-none sm:text-xs"
          >
            {statusOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        )}

        {filters?.map((filter) => (
          <select
            key={filter.label}
            value={filter.value}
            onChange={(e) => filter.onChange(e.target.value)}
            aria-label={filter.label}
            className="min-h-[40px] rounded-[var(--radius-sm)] border border-border-strong bg-canvas/40 px-3 py-2 text-base text-ink focus:border-primary focus:bg-surface focus:outline-none sm:text-xs"
          >
            {filter.options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        ))}

        {extraFilters}

        {onResetFilters && hasCustomFilter && (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-border bg-surface-subtle px-3 py-1.5 text-xs font-medium text-ink-muted hover:border-border-strong hover:text-ink"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>بازنشانی فیلترها</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="به‌روزرسانی فهرست"
            title="به‌روزرسانی فهرست"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-[var(--radius-sm)] border border-border-strong bg-surface px-3 text-ink-muted transition-colors hover:border-primary/40 hover:bg-surface-subtle hover:text-primary disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-primary' : ''}`} aria-hidden="true" />
          </button>
        )}

        {resolvedCreateLabel && resolvedOnCreate && (
          <button
            type="button"
            onClick={resolvedOnCreate}
            className="btn-luxe inline-flex min-h-[40px] items-center gap-2 rounded-[var(--radius-sm)] bg-primary px-4 py-2 text-xs font-semibold text-ink-inverse shadow-subtle transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{resolvedCreateLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
}

export interface CmsTableColumn<T> {
  readonly key: string;
  readonly header: string;
  readonly className?: string;
  readonly render: (row: T) => ReactNode;
}

interface CmsDataTableProps<T extends { readonly id: string }> {
  readonly columns: readonly CmsTableColumn<T>[];
  readonly rows: readonly T[];
  readonly rowKey?: (row: T) => string;
  readonly renderMobileCard?: (row: T) => ReactNode;
  readonly loading: boolean;
  readonly error: string | null;
  readonly emptyTitle: string;
  readonly emptyDescription: string;
  readonly emptyAction?: {
    readonly label: string;
    readonly onClick: () => void;
  };
  readonly onRetry?: () => void;
}

export function CmsDataTable<T extends { readonly id: string }>({
  columns,
  rows,
  rowKey,
  renderMobileCard,
  loading,
  error,
  emptyTitle,
  emptyDescription,
  emptyAction,
  onRetry,
}: CmsDataTableProps<T>) {
  if (error) {
    return (
      <div
        role="alert"
        className="flex flex-col items-start justify-between gap-4 rounded-[var(--radius-md)] border border-red-200 bg-red-50 px-5 py-5 sm:flex-row sm:items-center"
      >
        <div className="flex items-start gap-2.5 text-xs leading-6 text-red-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
          <span>{error}</span>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] border border-red-300 bg-surface px-3.5 py-1.5 text-xs font-medium text-red-900 hover:bg-red-100"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>تلاش مجدد</span>
          </button>
        )}
      </div>
    );
  }

  if (loading && rows.length === 0) {
    return (
      <div
        className="divide-y divide-border overflow-hidden rounded-[var(--radius-md)] border border-border bg-surface px-5 shadow-subtle"
        aria-hidden="true"
      >
        {Array.from({ length: 5 }).map((_, idx) => (
          <div key={idx} className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div className="space-y-2">
              <div className="admin-skeleton h-4 w-52 rounded-[4px]" />
              <div className="admin-skeleton h-3 w-32 rounded-[4px]" />
            </div>
            <div className="flex items-center gap-3">
              <div className="admin-skeleton h-4 w-20 rounded-[4px]" />
              <div className="admin-skeleton h-8 w-20 rounded-[4px]" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-[var(--radius-md)] border border-border bg-surface px-6 py-14 text-center shadow-subtle">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[var(--radius-sm)] border border-border bg-canvas text-ink-soft">
          <FolderOpen className="h-5 w-5" aria-hidden="true" />
        </div>
        <p className="mt-4 text-sm font-bold text-ink">{emptyTitle}</p>
        <p className="mx-auto mt-1.5 max-w-md text-xs leading-6 text-ink-muted">
          {emptyDescription}
        </p>
        {emptyAction && (
          <button
            type="button"
            onClick={emptyAction.onClick}
            className="mt-5 inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--radius-sm)] bg-primary px-4 py-2 text-xs font-semibold text-ink-inverse hover:bg-primary-hover"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{emptyAction.label}</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      {renderMobileCard && (
        <div className="space-y-3 md:hidden">
          {rows.map((row) => (
            <div
              key={rowKey ? rowKey(row) : row.id}
              className="admin-card-surface border border-border bg-surface p-4"
            >
              {renderMobileCard(row)}
            </div>
          ))}
        </div>
      )}

      <div
        className={`overflow-hidden rounded-[var(--radius-md)] border border-border bg-surface shadow-subtle ${
          renderMobileCard ? 'hidden md:block' : 'block'
        }`}
      >
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-start text-sm">
            <thead>
              <tr className="border-b border-border bg-canvas/75 text-xs text-ink-muted">
                {columns.map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    className={`px-4 py-3.5 text-start font-semibold ${col.className ?? ''}`}
                  >
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr
                  key={rowKey ? rowKey(row) : row.id}
                  className="transition-colors hover:bg-canvas/55"
                >
                  {columns.map((col) => (
                    <td key={col.key} className={`px-4 py-3.5 align-middle ${col.className ?? ''}`}>
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

interface CmsPaginationProps {
  readonly page: number;
  readonly pageSize: number;
  readonly totalItems: number;
  readonly onPageChange: (nextPage: number) => void;
}

export function CmsPagination({
  page,
  pageSize,
  totalItems,
  onPageChange,
}: CmsPaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalItems <= pageSize) return null;

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-border bg-surface px-4 py-3 text-xs text-ink-muted shadow-subtle">
      <p className="tabular-nums">
        صفحه <span className="font-semibold text-ink">{toPersianDigits(page)}</span> از{' '}
        <span className="font-semibold text-ink">{toPersianDigits(totalPages)}</span> · مجموع{' '}
        <span className="font-semibold text-ink">{toPersianDigits(totalItems)}</span> رکورد
      </p>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-[var(--radius-sm)] border border-border-strong bg-surface px-3 py-1 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <span>قبلی</span>
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-[var(--radius-sm)] border border-border-strong bg-surface px-3 py-1 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-45"
        >
          <span>بعدی</span>
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

interface ConfirmDialogProps {
  readonly open: boolean;
  readonly title: string;
  readonly description?: string;
  readonly message?: string;
  readonly confirmLabel: string;
  readonly cancelLabel?: string;
  readonly tone?: 'danger' | 'primary';
  readonly busy?: boolean;
  readonly loading?: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  message,
  confirmLabel,
  cancelLabel = 'انصراف',
  tone = 'danger',
  busy: busyProp,
  loading: loadingProp,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const busy = Boolean(busyProp ?? loadingProp);
  const bodyText = description ?? message ?? '';
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const prevFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const timer = window.setTimeout(() => {
      const focusables = dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      focusables?.[0]?.focus();
    }, 10);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !busy) {
        event.preventDefault();
        onCancel();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      );
      if (focusables.length === 0) return;
      const idx = focusables.indexOf(document.activeElement as HTMLElement);
      const next = getWrappedFocusIndex(idx, focusables.length, event.shiftKey);
      if (next !== null) {
        event.preventDefault();
        focusables[next]?.focus();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      prevFocus?.focus();
    };
  }, [busy, onCancel, open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        aria-hidden="true"
        onClick={() => {
          if (!busy) onCancel();
        }}
        className="fixed inset-0 bg-surface-deep/60 backdrop-blur-xs"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        className="admin-modal-enter relative z-10 w-full max-w-md rounded-[var(--radius-md)] border border-border bg-surface p-6 shadow-elevated"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border ${
                tone === 'danger'
                  ? 'border-red-200 bg-red-50 text-red-700'
                  : 'border-primary/25 bg-primary/10 text-primary'
              }`}
            >
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 id="confirm-dialog-title" className="font-display text-base font-bold text-ink">
                {title}
              </h2>
              <p className="mt-2 text-xs leading-6 text-ink-muted">{bodyText}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="بستن پنجره"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-ink-soft hover:bg-surface-subtle hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-border pt-4">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-[38px] rounded-[var(--radius-sm)] border border-border-strong bg-surface px-4 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`inline-flex min-h-[38px] items-center gap-2 rounded-[var(--radius-sm)] px-4 py-1.5 text-xs font-semibold text-ink-inverse transition-colors disabled:opacity-60 ${
              tone === 'danger'
                ? 'bg-red-700 hover:bg-red-800'
                : 'bg-primary hover:bg-primary-hover'
            }`}
          >
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface CmsFormSectionProps {
  readonly title: string;
  readonly description?: string;
  readonly children: ReactNode;
}

export function CmsFormSection({ title, description, children }: CmsFormSectionProps) {
  return (
    <section className="admin-card-surface border border-border bg-surface">
      <div className="rounded-t-[var(--radius-md)] border-b border-border bg-canvas/45 px-5 py-4">
        <h2 className="font-display text-sm font-bold text-ink">{title}</h2>
        {description && (
          <p className="mt-0.5 text-xs leading-5 text-ink-muted">{description}</p>
        )}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

export const INPUT_CLASS =
  'w-full rounded-[var(--radius-sm)] border border-border-strong bg-canvas/35 px-3 py-2 text-base text-ink placeholder:text-ink-soft/70 focus:border-primary focus:bg-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:text-ink-muted sm:text-sm';

export const LABEL_CLASS = 'block text-xs font-semibold text-ink';
export const HINT_CLASS = 'mt-1 text-[11px] leading-5 text-ink-soft';
