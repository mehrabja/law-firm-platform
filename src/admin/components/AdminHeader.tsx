import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Calendar,
  ChevronDown,
  Command,
  ExternalLink,
  LogOut,
  Menu,
  RefreshCw,
  Search,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  getBreadcrumbItems,
  getRoleLabelFa,
  getSectionMeta,
  getVisibleSectionsForRole,
} from '../config';
import type {
  AdminSectionId,
  AdminUserProfile,
  DashboardOverviewData,
} from '../types';
import { AdminIcon } from './AdminIcon';

interface AdminHeaderProps {
  readonly profile: AdminUserProfile;
  readonly activeSection: AdminSectionId;
  readonly overview: DashboardOverviewData | null;
  readonly refreshing: boolean;
  readonly onOpenMobileMenu: () => void;
  readonly onRefresh: () => void;
  readonly onSelectSection: (section: AdminSectionId) => void;
  readonly onSignOut: () => void;
}

interface NotificationItem {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly section: AdminSectionId;
}

function getTodayPersianLabel(): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      weekday: 'short',
      day: 'numeric',
      month: 'long',
    }).format(new Date());
  } catch {
    return '';
  }
}

export function AdminHeader({
  profile,
  activeSection,
  overview,
  refreshing,
  onOpenMobileMenu,
  onRefresh,
  onSelectSection,
  onSignOut,
}: AdminHeaderProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [jumpQuery, setJumpQuery] = useState('');

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const jumpRef = useRef<HTMLDivElement>(null);
  const jumpInputRef = useRef<HTMLInputElement>(null);

  const sectionMeta = getSectionMeta(activeSection);
  const breadcrumbs = getBreadcrumbItems(activeSection);
  const visibleSections = useMemo(
    () => getVisibleSectionsForRole(profile.role),
    [profile.role],
  );
  const todayLabel = useMemo(() => getTodayPersianLabel(), []);

  const filteredSections = useMemo(() => {
    const q = jumpQuery.trim().toLowerCase();
    if (!q) return visibleSections;
    return visibleSections.filter(
      (s) =>
        s.labelFa.toLowerCase().includes(q) ||
        s.descriptionFa.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q),
    );
  }, [jumpQuery, visibleSections]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      const target = event.target as Node;
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
      if (jumpRef.current && !jumpRef.current.contains(target)) {
        setJumpOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setJumpOpen((prev) => !prev);
        setNotifOpen(false);
        setProfileOpen(false);
      } else if (event.key === 'Escape') {
        setNotifOpen(false);
        setProfileOpen(false);
        setJumpOpen(false);
      }
    }

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (jumpOpen) {
      requestAnimationFrame(() => jumpInputRef.current?.focus());
    } else {
      setJumpQuery('');
    }
  }, [jumpOpen]);

  const notifications: NotificationItem[] = [];
  if (
    overview &&
    overview.newConsultationRequests.status === 'ok' &&
    overview.newConsultationRequests.value > 0
  ) {
    notifications.push({
      id: 'new-consultations',
      title: `${overview.newConsultationRequests.value.toLocaleString('fa-IR')} درخواست مشاوره جدید`,
      description: 'درخواست‌های ثبت‌شده نیازمند بررسی یا ارجاع هستند.',
      section: 'consultations',
    });
  }
  if (
    overview &&
    overview.pendingReviews.status === 'ok' &&
    overview.pendingReviews.value > 0
  ) {
    notifications.push({
      id: 'pending-reviews',
      title: `${overview.pendingReviews.value.toLocaleString('fa-IR')} محتوا در انتظار بازبینی`,
      description: 'مقالات یا مطالب وبلاگ آماده تأیید و انتشار هستند.',
      section: 'articles',
    });
  }
  if (profile.role === 'lawyer' && !profile.lawyerId) {
    notifications.push({
      id: 'unlinked-lawyer',
      title: 'حساب کاربری به پروفایل وکیل متصل نیست',
      description: 'برای مشاهده پرونده‌های مشاوره، اتصال پروفایل توسط مدیر سامانه ضروری است.',
      section: 'lawyers',
    });
  }

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur-md">
      <div className="flex min-h-[68px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        {/* Right: Mobile Trigger + Breadcrumb / Active Section */}
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="باز کردن منوی ناوبری"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-border bg-canvas/50 text-ink hover:border-primary/40 hover:bg-surface-subtle lg:hidden"
          >
            <Menu className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>

          <div className="min-w-0">
            <nav aria-label="مسیر کنونی" className="flex items-center gap-1.5 text-[11px] text-ink-soft">
              {breadcrumbs.map((crumb, index) => (
                <span key={crumb.label} className="inline-flex items-center gap-1.5">
                  {index > 0 && <span aria-hidden="true">/</span>}
                  {crumb.sectionId ? (
                    <button
                      type="button"
                      onClick={() => onSelectSection(crumb.sectionId!)}
                      className="hover:text-primary"
                    >
                      {crumb.label}
                    </button>
                  ) : (
                    <span className="font-medium text-accent">{crumb.label}</span>
                  )}
                </span>
              ))}
            </nav>

            <div className="mt-0.5 flex items-center gap-2">
              <h1 className="truncate font-display text-base font-bold text-ink sm:text-lg">
                {sectionMeta.labelFa}
              </h1>
            </div>
          </div>
        </div>

        {/* Left: Quick Jump + Date + Refresh + Notifications + User Menu */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {/* Today Date Readout (Desktop) */}
          {todayLabel && (
            <div className="hidden items-center gap-1.5 rounded-[var(--radius-sm)] border border-border/80 bg-canvas/70 px-2.5 py-1.5 text-[11px] text-ink-muted xl:flex">
              <Calendar className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span>{todayLabel}</span>
            </div>
          )}

          {/* Quick Jump Section Switcher */}
          <div className="relative" ref={jumpRef}>
            <button
              type="button"
              onClick={() => {
                setJumpOpen((prev) => !prev);
                setNotifOpen(false);
                setProfileOpen(false);
              }}
              aria-expanded={jumpOpen}
              aria-label="پرش سریع به بخش‌ها"
              className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-sm)] border border-border bg-canvas/55 px-2.5 text-xs text-ink-muted hover:border-primary/40 hover:bg-surface hover:text-ink sm:px-3"
            >
              <Search className="h-3.5 w-3.5 text-ink-soft" aria-hidden="true" />
              <span className="hidden md:inline">پرش سریع بخش‌ها...</span>
              <span className="hidden items-center gap-0.5 rounded-[4px] border border-border bg-surface px-1.5 py-0.5 text-[10px] text-ink-soft lg:inline-flex bidi-ltr">
                <Command className="h-2.5 w-2.5" aria-hidden="true" />K
              </span>
            </button>

            {jumpOpen && (
              <div
                role="dialog"
                aria-label="جستجوی سریع بخش‌های پنل"
                className="admin-popover-enter fixed inset-x-3 top-[74px] z-50 rounded-[var(--radius-md)] border border-border bg-surface shadow-popover sm:absolute sm:inset-x-auto sm:end-0 sm:top-full sm:mt-2 sm:w-80"
              >
                <div className="flex items-center gap-2 border-b border-border px-3 py-2.5">
                  <Search className="h-4 w-4 shrink-0 text-ink-soft" aria-hidden="true" />
                  <input
                    ref={jumpInputRef}
                    type="text"
                    value={jumpQuery}
                    onChange={(e) => setJumpQuery(e.target.value)}
                    placeholder="نام بخش مورد نظر را بنویسید..."
                    className="w-full bg-transparent text-base text-ink placeholder:text-ink-soft focus:outline-none sm:text-xs"
                  />
                  {jumpQuery && (
                    <button
                      type="button"
                      onClick={() => setJumpQuery('')}
                      aria-label="پاک کردن جستجو"
                      className="text-ink-soft hover:text-ink"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="max-h-72 overflow-y-auto p-1.5">
                  {filteredSections.length === 0 ? (
                    <p className="px-3 py-6 text-center text-xs text-ink-muted">
                      بخشی با این عنوان یافت نشد.
                    </p>
                  ) : (
                    filteredSections.map((sec) => {
                      const isCurrent = sec.id === activeSection;
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => {
                            onSelectSection(sec.id);
                            setJumpOpen(false);
                          }}
                          className={`flex w-full items-start gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-start transition-colors ${
                            isCurrent
                              ? 'bg-primary/10 text-primary'
                              : 'text-ink hover:bg-surface-subtle'
                          }`}
                        >
                          <AdminIcon
                            name={sec.icon}
                            className={`mt-0.5 h-4 w-4 shrink-0 ${
                              isCurrent ? 'text-primary' : 'text-ink-soft'
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold">{sec.labelFa}</p>
                            <p className="mt-0.5 truncate text-[11px] text-ink-muted">
                              {sec.descriptionFa}
                            </p>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Refresh Action */}
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            title="به‌روزرسانی داده‌ها"
            aria-label="به‌روزرسانی داده‌ها"
            className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-sm)] border border-border bg-surface text-ink-muted hover:border-primary/40 hover:bg-surface-subtle hover:text-primary disabled:opacity-50"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? 'animate-spin text-primary' : ''}`}
              aria-hidden="true"
            />
          </button>

          {/* Notifications Dropdown */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                setNotifOpen((prev) => !prev);
                setProfileOpen(false);
                setJumpOpen(false);
              }}
              aria-label="اعلان‌های سیستم"
              aria-expanded={notifOpen}
              className="relative flex h-10 w-10 items-center justify-center rounded-[var(--radius-sm)] border border-border bg-surface text-ink-muted hover:border-primary/40 hover:bg-surface-subtle hover:text-primary"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {notifications.length > 0 && (
                <span
                  className="absolute top-2 end-2 h-2 w-2 rounded-full bg-accent ring-2 ring-surface"
                  aria-hidden="true"
                />
              )}
            </button>

            {notifOpen && (
              <div
                role="region"
                aria-label="مرکز اعلان‌ها"
                className="admin-popover-enter fixed inset-x-3 top-[74px] z-50 rounded-[var(--radius-md)] border border-border bg-surface shadow-popover sm:absolute sm:inset-x-auto sm:end-0 sm:top-full sm:mt-2 sm:w-80"
              >
                <div className="flex items-center justify-between border-b border-border px-4 py-3">
                  <span className="text-xs font-bold text-ink">اعلان‌های عملیاتی</span>
                  {notifications.length > 0 && (
                    <span className="tabular-nums text-[11px] font-medium text-accent">
                      {notifications.length.toLocaleString('fa-IR')} مورد
                    </span>
                  )}
                </div>

                {notifications.length === 0 ? (
                  <p className="px-4 py-7 text-center text-xs text-ink-muted">
                    در حال حاضر اعلان جدیدی وجود ندارد.
                  </p>
                ) : (
                  <ul className="divide-y divide-border p-1.5">
                    {notifications.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectSection(item.section);
                            setNotifOpen(false);
                          }}
                          className="block w-full rounded-[var(--radius-sm)] px-3 py-2.5 text-start transition-colors hover:bg-surface-subtle"
                        >
                          <p className="text-xs font-semibold text-ink">{item.title}</p>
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

          {/* Profile Menu Dropdown */}
          <div className="relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => {
                setProfileOpen((prev) => !prev);
                setNotifOpen(false);
                setJumpOpen(false);
              }}
              aria-expanded={profileOpen}
              className="flex h-10 items-center gap-2 rounded-[var(--radius-sm)] border border-border bg-surface px-2.5 text-start hover:border-primary/40 hover:bg-surface-subtle"
            >
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.fullName}
                  className="h-6 w-6 rounded-[4px] object-cover"
                />
              ) : (
                <span className="flex h-6 w-6 items-center justify-center rounded-[4px] bg-primary/10 text-primary">
                  <UserIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              )}
              <span className="hidden max-w-[130px] truncate text-xs font-medium text-ink sm:inline">
                {profile.fullName}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-ink-soft transition-transform duration-200 ${
                  profileOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {profileOpen && (
              <div
                role="menu"
                className="admin-popover-enter absolute end-0 top-full z-50 mt-2 w-64 rounded-[var(--radius-md)] border border-border bg-surface shadow-popover"
              >
                <div className="border-b border-border px-4 py-3">
                  <p className="truncate text-xs font-bold text-ink">{profile.fullName}</p>
                  <p className="mt-0.5 truncate text-[11px] text-ink-muted bidi-ltr">
                    {profile.email}
                  </p>
                  <p className="mt-1.5 inline-block text-[11px] font-semibold text-accent">
                    {getRoleLabelFa(profile.role)}
                  </p>
                </div>

                <div className="space-y-1 p-1.5">
                  <a
                    href="/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-[38px] w-full items-center gap-2 rounded-[var(--radius-sm)] px-3 py-2 text-xs text-ink hover:bg-surface-subtle"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-ink-soft" aria-hidden="true" />
                    <span>باز کردن وب‌سایت عمومی</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onSignOut();
                    }}
                    className="flex min-h-[38px] w-full items-center gap-2 rounded-[var(--radius-sm)] px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>خروج امن از حساب کاربری</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
