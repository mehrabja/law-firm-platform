import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  ChevronDown,
  ChevronLeft,
  ExternalLink,
  LogOut,
  Menu,
  RefreshCw,
} from 'lucide-react';
import { toPersianDigits } from '@/lib/formatters';
import {
  buildAdminSectionUrl,
  getBreadcrumbItems,
  getRoleDescriptionFa,
  getRoleLabelFa,
} from '../config';
import type {
  AdminNotificationItem,
  AdminSectionId,
  AdminUserProfile,
} from '../types';

interface AdminHeaderProps {
  readonly profile: AdminUserProfile;
  readonly activeSection: AdminSectionId;
  readonly notifications: readonly AdminNotificationItem[];
  readonly mobileMenuOpen: boolean;
  readonly refreshing: boolean;
  readonly onOpenMobileMenu: () => void;
  readonly onSelectSection: (section: AdminSectionId) => void;
  readonly onRefresh: () => void;
  readonly onSignOut: () => Promise<void>;
}

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ک';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`;
}

export function AdminHeader({
  profile,
  activeSection,
  notifications,
  mobileMenuOpen,
  refreshing,
  onOpenMobileMenu,
  onSelectSection,
  onRefresh,
  onSignOut,
}: AdminHeaderProps) {
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const notificationsRef = useRef<HTMLDivElement | null>(null);
  const profileRef = useRef<HTMLDivElement | null>(null);

  const breadcrumbs = getBreadcrumbItems(activeSection);
  const totalAlertCount = notifications.reduce((acc, item) => acc + item.count, 0);

  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (notificationsRef.current && !notificationsRef.current.contains(target)) {
        setNotificationsOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setNotificationsOpen(false);
        setProfileMenuOpen(false);
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  async function handleLogoutClick() {
    setSigningOut(true);
    try {
      await onSignOut();
    } finally {
      setSigningOut(false);
      setProfileMenuOpen(false);
    }
  }

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-surface px-4 sm:px-6 lg:px-8">
      {/* Right side: Mobile trigger + Breadcrumbs */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="باز کردن منوی پنل مدیریت"
          aria-expanded={mobileMenuOpen}
          aria-controls="admin-mobile-drawer"
          className="flex h-11 w-11 shrink-0 items-center justify-center border border-border text-ink transition-colors hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent lg:hidden"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        <nav aria-label="مسیر صفحه" className="min-w-0 max-w-[46vw] sm:max-w-none">
          <ol className="flex items-center gap-1.5 text-sm">
            {breadcrumbs.map((crumb, index) => {
              const isLast = index === breadcrumbs.length - 1;
              return (
                <li key={`${crumb.label}-${index}`} className="flex min-w-0 items-center gap-1.5">
                  {index > 0 && (
                    <ChevronLeft
                      className="h-3.5 w-3.5 shrink-0 text-ink-soft"
                      aria-hidden="true"
                    />
                  )}
                  {isLast || !crumb.sectionId ? (
                    <span
                      aria-current="page"
                      className="truncate font-semibold text-ink"
                    >
                      {crumb.label}
                    </span>
                  ) : (
                    <a
                      href={buildAdminSectionUrl(crumb.sectionId)}
                      onClick={(event) => {
                        event.preventDefault();
                        onSelectSection(crumb.sectionId!);
                      }}
                      className="truncate text-ink-muted transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      {crumb.label}
                    </a>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      </div>

      {/* Left side: Refresh + Notifications + User Profile */}
      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          aria-label="به‌روزرسانی داده‌های پنل"
          title="به‌روزرسانی داده‌ها"
          className="flex h-10 w-10 items-center justify-center border border-border text-ink-muted transition-colors hover:border-border-strong hover:bg-surface-subtle hover:text-primary disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
        </button>

        {/* Notifications Area */}
        <div ref={notificationsRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setNotificationsOpen((prev) => !prev);
              setProfileMenuOpen(false);
            }}
            aria-label="اعلان‌های صف بررسی و مشاوره"
            aria-expanded={notificationsOpen}
            aria-haspopup="true"
            className="relative flex h-10 items-center gap-1.5 border border-border px-3 text-ink-muted transition-colors hover:border-border-strong hover:bg-surface-subtle hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            {totalAlertCount > 0 && (
              <span className="font-medium text-xs tabular-nums text-accent">
                {toPersianDigits(totalAlertCount)}
              </span>
            )}
          </button>

          {notificationsOpen && (
            <div
              role="region"
              aria-label="فهرست اعلان‌ها"
              className="absolute end-0 mt-2 w-[min(calc(100vw-1.5rem),20rem)] border border-border bg-surface shadow-elevated"
            >
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <p className="text-xs font-semibold text-ink">اعلان‌های زنده</p>
                <span className="text-[11px] tabular-nums text-ink-soft">
                  {toPersianDigits(totalAlertCount)} مورد فعال
                </span>
              </div>

              {notifications.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs leading-6 text-ink-muted">
                  در حال حاضر مورد جدیدی در صف بازبینی یا مشاوره‌های ارجاع‌شده وجود ندارد.
                </div>
              ) : (
                <ul className="divide-y divide-border">
                  {notifications.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectSection(item.sectionTarget);
                          setNotificationsOpen(false);
                        }}
                        className="w-full px-4 py-3 text-start transition-colors hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-accent"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-ink">
                            {item.title}
                          </span>
                          <span className="text-xs font-semibold tabular-nums text-accent">
                            {toPersianDigits(item.count)}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] leading-5 text-ink-muted">
                          {item.description}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* User Profile Dropdown */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileMenuOpen((prev) => !prev);
              setNotificationsOpen(false);
            }}
            aria-expanded={profileMenuOpen}
            aria-haspopup="menu"
            className="flex min-h-[40px] items-center gap-2.5 border border-border px-2.5 py-1.5 text-start transition-colors hover:border-border-strong hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center bg-primary text-xs font-semibold text-ink-inverse">
              {getInitials(profile.fullName)}
            </span>
            <span className="hidden min-w-0 sm:block">
              <span className="block max-w-[140px] truncate text-xs font-semibold text-ink">
                {profile.fullName}
              </span>
              <span className="block text-[11px] text-ink-soft">
                {getRoleLabelFa(profile.role)}
              </span>
            </span>
            <ChevronDown
              className="h-3.5 w-3.5 text-ink-soft"
              aria-hidden="true"
            />
          </button>

          {profileMenuOpen && (
            <div
              role="menu"
              aria-label="منوی حساب کاربری"
              className="absolute end-0 mt-2 w-[min(calc(100vw-1.5rem),18rem)] border border-border bg-surface shadow-elevated"
            >
              <div className="border-b border-border px-4 py-3.5">
                <p className="text-sm font-semibold text-ink">{profile.fullName}</p>
                <p dir="ltr" className="mt-0.5 truncate text-left text-xs text-ink-muted">
                  {profile.email}
                </p>
                <p className="mt-2 text-xs font-medium text-primary">
                  نقش: {getRoleLabelFa(profile.role)}
                </p>
                <p className="mt-1 text-[11px] leading-5 text-ink-soft">
                  {getRoleDescriptionFa(profile.role)}
                </p>
              </div>

              <div className="divide-y divide-border text-xs">
                <a
                  href="/"
                  role="menuitem"
                  className="flex items-center justify-between px-4 py-3 text-ink transition-colors hover:bg-surface-subtle"
                >
                  <span>مشاهده وب‌سایت عمومی</span>
                  <ExternalLink className="h-3.5 w-3.5 text-ink-soft" aria-hidden="true" />
                </a>

                <button
                  type="button"
                  role="menuitem"
                  disabled={signingOut}
                  onClick={handleLogoutClick}
                  className="flex w-full items-center justify-between px-4 py-3 text-red-800 transition-colors hover:bg-red-50 disabled:opacity-60"
                >
                  <span>{signingOut ? 'در حال خروج...' : 'خروج از حساب کاربری'}</span>
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
