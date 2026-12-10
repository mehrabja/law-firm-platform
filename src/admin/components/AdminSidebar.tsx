import { useEffect } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Scale,
  X,
} from 'lucide-react';
import {
  getRoleLabelFa,
  getVisibleSectionsForRole,
} from '../config';
import type {
  AdminSectionGroupId,
  AdminSectionId,
  AdminUserProfile,
  DashboardOverviewData,
} from '../types';
import { AdminIcon } from './AdminIcon';

interface AdminSidebarProps {
  readonly profile: AdminUserProfile;
  readonly activeSection: AdminSectionId;
  readonly mobileOpen: boolean;
  readonly collapsed?: boolean;
  readonly brandName?: string;
  readonly overview?: DashboardOverviewData | null;
  readonly onCloseMobile: () => void;
  readonly onToggleCollapse?: () => void;
  readonly onSelectSection: (section: AdminSectionId) => void;
}

const GROUP_LABELS: Record<AdminSectionGroupId, string> = {
  overview: 'میز کار',
  editorial: 'انتشارات و رسانه',
  engagement: 'تعامل با موکلان',
  system: 'ساختار و راهبری',
};

const GROUP_ORDER: readonly AdminSectionGroupId[] = [
  'overview',
  'editorial',
  'engagement',
  'system',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'م';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`;
}

export function AdminSidebar({
  profile,
  activeSection,
  mobileOpen,
  collapsed = false,
  brandName,
  overview = null,
  onCloseMobile,
  onToggleCollapse,
  onSelectSection,
}: AdminSidebarProps) {
  const visibleSections = getVisibleSectionsForRole(profile.role);
  const displayBrand = brandName?.trim() || 'پنل مدیریت';

  useEffect(() => {
    if (!mobileOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onCloseMobile();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, onCloseMobile]);

  function getSectionBadgeCount(sectionId: AdminSectionId): number | null {
    if (!overview) return null;
    if (
      sectionId === 'consultations' &&
      overview.newConsultationRequests.status === 'ok' &&
      overview.newConsultationRequests.value > 0
    ) {
      return overview.newConsultationRequests.value;
    }
    return null;
  }

  function renderNavContent(isMobileDrawer: boolean) {
    const isRail = !isMobileDrawer && collapsed;

    return (
      <div className="flex h-full flex-col bg-surface-deep text-ink-inverse select-none">
        {/* Top Brand Masthead */}
        <div
          className={`flex min-h-[72px] shrink-0 items-center border-b border-white/10 ${
            isRail ? 'justify-center px-2.5' : 'justify-between gap-2.5 px-5'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              onSelectSection('dashboard');
              if (isMobileDrawer) onCloseMobile();
            }}
            className={`group flex min-w-0 items-center text-start focus-visible:outline-none ${
              isRail ? 'justify-center' : 'gap-3'
            }`}
            title="بازگشت به داشبورد"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-accent-gold/35 bg-white/[0.06] text-accent-gold shadow-inner transition-colors group-hover:border-accent-gold/65 group-hover:bg-white/[0.1]">
              <Scale className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            {!isRail && (
              <div className="min-w-0">
                <p className="truncate font-display text-[15px] font-bold tracking-normal text-ink-inverse">
                  {displayBrand}
                </p>
                <p className="truncate text-[11px] font-medium text-accent-gold/85">
                  سامانه مدیریت محتوا
                </p>
              </div>
            )}
          </button>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="بستن منوی ناوبری"
              className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-sm)] border border-white/15 bg-white/[0.04] text-ink-inverse/80 transition-colors hover:bg-white/10 hover:text-ink-inverse"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            onToggleCollapse &&
            !isRail && (
              <button
                type="button"
                onClick={onToggleCollapse}
                title="جمع کردن نوار کناری"
                aria-label="جمع کردن نوار کناری"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-white/10 text-ink-inverse/65 transition-colors hover:border-white/25 hover:bg-white/[0.07] hover:text-ink-inverse"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )
          )}
        </div>

        {/* Expand Button when collapsed */}
        {isRail && onToggleCollapse && (
          <div className="flex justify-center border-b border-white/[0.07] py-2.5">
            <button
              type="button"
              onClick={onToggleCollapse}
              title="باز کردن نوار کناری"
              aria-label="باز کردن نوار کناری"
              className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-sm)] border border-white/10 text-ink-inverse/70 transition-colors hover:border-accent-gold/40 hover:bg-white/[0.08] hover:text-accent-gold"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Grouped Navigation Links */}
        <nav
          aria-label="منوی اصلی پنل مدیریت"
          className={`admin-sidebar-scroll flex-1 overflow-y-auto py-4 ${
            isRail ? 'space-y-4 px-2.5' : 'space-y-5 px-3.5'
          }`}
        >
          {GROUP_ORDER.map((groupId) => {
            const items = visibleSections.filter((item) => item.group === groupId);
            if (items.length === 0) return null;

            return (
              <div key={groupId}>
                {!isRail ? (
                  <p className="mb-1.5 px-2.5 text-[10.5px] font-semibold text-ink-inverse/45">
                    {GROUP_LABELS[groupId]}
                  </p>
                ) : (
                  <div className="mx-auto mb-2 h-px w-6 bg-white/10" aria-hidden="true" />
                )}

                <ul className="space-y-1">
                  {items.map((item) => {
                    const isActive = item.id === activeSection;
                    const badgeCount = getSectionBadgeCount(item.id);

                    return (
                      <li key={item.id} className="relative">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectSection(item.id);
                            if (isMobileDrawer) {
                              onCloseMobile();
                            }
                          }}
                          title={isRail ? item.labelFa : undefined}
                          aria-current={isActive ? 'page' : undefined}
                          className={`group relative flex min-h-[42px] w-full items-center rounded-[var(--radius-sm)] text-[13px] transition-all ${
                            isRail
                              ? 'justify-center px-0 py-2'
                              : 'justify-between gap-2.5 px-3 py-2 text-start'
                          } ${
                            isActive
                              ? 'bg-white/[0.11] font-semibold text-accent-gold-bright ring-1 ring-inset ring-accent-gold/35 shadow-sm'
                              : 'font-normal text-ink-inverse/75 hover:bg-white/[0.06] hover:text-ink-inverse'
                          }`}
                        >
                          <span
                            className={`flex min-w-0 items-center ${
                              isRail ? 'justify-center' : 'gap-2.5'
                            }`}
                          >
                            <AdminIcon
                              name={item.icon}
                              className={`h-[17px] w-[17px] shrink-0 transition-colors ${
                                isActive
                                  ? 'text-accent-gold-bright'
                                  : 'text-ink-inverse/55 group-hover:text-accent-gold/90'
                              }`}
                            />
                            {!isRail && <span className="truncate">{item.labelFa}</span>}
                          </span>

                          {badgeCount !== null && !isRail && (
                            <span className="tabular-nums rounded-[4px] bg-accent-gold/20 px-1.5 py-0.5 text-[11px] font-semibold text-accent-gold-bright">
                              {badgeCount.toLocaleString('fa-IR')}
                            </span>
                          )}

                          {badgeCount !== null && isRail && (
                            <span
                              className="absolute top-1.5 end-1.5 h-2 w-2 rounded-full bg-accent-gold-bright ring-2 ring-surface-deep"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        {/* Bottom Identity & Public Site Link */}
        <div
          className={`shrink-0 border-t border-white/10 bg-black/15 ${
            isRail ? 'p-2.5' : 'p-4'
          }`}
        >
          {isRail ? (
            <div className="flex flex-col items-center gap-2">
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.fullName}
                  className="h-9 w-9 rounded-[var(--radius-sm)] border border-white/20 object-cover"
                />
              ) : (
                <span
                  title={`${profile.fullName} — ${getRoleLabelFa(profile.role)}`}
                  className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-sm)] border border-accent-gold/30 bg-white/[0.08] text-xs font-semibold text-accent-gold-bright"
                >
                  {getInitials(profile.fullName)}
                </span>
              )}
              <a
                href="/"
                target="_blank"
                rel="noopener noreferrer"
                title="مشاهده وب‌سایت عمومی"
                aria-label="مشاهده وب‌سایت عمومی"
                className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-sm)] border border-white/10 text-ink-inverse/70 transition-colors hover:border-accent-gold/40 hover:bg-white/[0.08] hover:text-accent-gold-bright"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-2.5 rounded-[var(--radius-sm)] border border-white/10 bg-white/[0.04] px-3 py-2.5">
                {profile.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt={profile.fullName}
                    className="h-9 w-9 shrink-0 rounded-[var(--radius-sm)] border border-white/15 object-cover"
                  />
                ) : (
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-accent-gold/30 bg-white/[0.07] text-xs font-bold text-accent-gold-bright">
                    {getInitials(profile.fullName)}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-ink-inverse">
                    {profile.fullName}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] font-medium text-accent-gold/90">
                    {getRoleLabelFa(profile.role)}
                  </p>
                </div>
              </div>

              <a
                href="/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[38px] w-full items-center justify-between rounded-[var(--radius-sm)] border border-white/15 px-3 py-2 text-xs text-ink-inverse/80 transition-colors hover:border-accent-gold/45 hover:bg-white/[0.06] hover:text-ink-inverse"
              >
                <span>مشاهده وب‌سایت عمومی</span>
                <ExternalLink className="h-3.5 w-3.5 text-accent-gold/80" aria-hidden="true" />
              </a>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Desktop Sticky Sidebar Rail */}
      <aside
        className={`hidden shrink-0 border-e border-border-deep transition-[width] duration-300 ease-out lg:sticky lg:top-0 lg:block lg:h-screen ${
          collapsed ? 'lg:w-[78px]' : 'lg:w-[272px]'
        }`}
      >
        {renderNavContent(false)}
      </aside>

      {/* Smooth Animated Mobile RTL Drawer */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="منوی پنل مدیریت"
        aria-hidden={!mobileOpen}
        className={`fixed inset-0 z-50 lg:hidden transition-[visibility] duration-300 ${
          mobileOpen ? 'visible pointer-events-auto' : 'invisible pointer-events-none'
        }`}
      >
        <div
          onClick={onCloseMobile}
          aria-hidden="true"
          className={`fixed inset-0 bg-surface-deep/65 backdrop-blur-xs transition-opacity duration-300 ${
            mobileOpen ? 'opacity-100' : 'opacity-0'
          }`}
        />
        <aside
          className={`relative z-10 h-full w-[min(86vw,300px)] border-e border-border-deep shadow-elevated transition-transform duration-300 ease-out ${
            mobileOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          {renderNavContent(true)}
        </aside>
      </div>
    </>
  );
}
