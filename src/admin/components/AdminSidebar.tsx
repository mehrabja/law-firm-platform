import { useEffect, useRef } from 'react';
import { ExternalLink, Scale, X } from 'lucide-react';
import { SITE_CONFIG } from '@/data/site';
import { FOCUSABLE_SELECTOR, getWrappedFocusIndex } from '@/lib/focusTrap';
import {
  ADMIN_SECTION_GROUPS,
  buildAdminSectionUrl,
  getRoleLabelFa,
  getVisibleSectionsForRole,
} from '../config';
import type { AdminSectionId, AdminUserProfile } from '../types';
import { AdminIcon } from './AdminIcon';

interface AdminSidebarProps {
  readonly profile: AdminUserProfile;
  readonly activeSection: AdminSectionId;
  readonly mobileOpen: boolean;
  readonly onSelectSection: (section: AdminSectionId) => void;
  readonly onCloseMobile: () => void;
}

export function AdminSidebar({
  profile,
  activeSection,
  mobileOpen,
  onSelectSection,
  onCloseMobile,
}: AdminSidebarProps) {
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const visibleSections = getVisibleSectionsForRole(profile.role);

  useEffect(() => {
    if (!mobileOpen) {
      return;
    }

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      const container = drawerRef.current;
      if (!container) return;
      const focusables = container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      focusables[0]?.focus();
    }, 10);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseMobile();
        return;
      }

      if (event.key !== 'Tab') {
        return;
      }

      const container = drawerRef.current;
      if (!container) return;
      const focusables = Array.from(
        container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      );
      if (focusables.length === 0) return;

      const currentIndex = focusables.indexOf(document.activeElement as HTMLElement);
      const wrapped = getWrappedFocusIndex(currentIndex, focusables.length, event.shiftKey);
      if (wrapped !== null) {
        event.preventDefault();
        focusables[wrapped]?.focus();
      }
    }

    function handleResize() {
      if (window.innerWidth >= 1024) {
        onCloseMobile();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
      previousFocusRef.current?.focus();
    };
  }, [mobileOpen, onCloseMobile]);

  function renderNavContent(isMobile: boolean) {
    return (
      <div className="flex h-full flex-col bg-surface-deep text-ink-inverse">
        {/* Brand Header */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center border border-accent-gold/40 bg-primary text-accent-gold">
              <Scale className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink-inverse">
                {SITE_CONFIG.brandName}
              </p>
              <p className="text-[11px] text-accent-gold">پنل مدیریت محتوا</p>
            </div>
          </div>

          {isMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="بستن منوی ناوبری"
              className="flex h-10 w-10 items-center justify-center text-ink-inverse/80 transition-colors hover:bg-white/10 hover:text-ink-inverse focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-gold"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Grouped Navigation */}
        <nav
          aria-label="بخش‌های پنل مدیریت"
          className="flex-1 overflow-y-auto px-3 py-4"
        >
          {ADMIN_SECTION_GROUPS.map((group) => {
            const groupItems = visibleSections.filter((item) => item.group === group.id);
            if (groupItems.length === 0) {
              return null;
            }
            return (
              <div key={group.id} className="mb-5 last:mb-0">
                <p className="px-3 pb-2 text-[11px] font-medium text-ink-inverse/45">
                  {group.labelFa}
                </p>
                <ul className="space-y-0.5">
                  {groupItems.map((item) => {
                    const isActive = activeSection === item.id;
                    return (
                      <li key={item.id}>
                        <a
                          href={buildAdminSectionUrl(item.id)}
                          aria-current={isActive ? 'page' : undefined}
                          onClick={(event) => {
                            event.preventDefault();
                            onSelectSection(item.id);
                            if (isMobile) {
                              onCloseMobile();
                            }
                          }}
                          className={`flex min-h-[42px] items-center gap-3 border-s-2 px-3 py-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-gold ${
                            isActive
                              ? 'border-accent-gold bg-white/12 font-medium text-ink-inverse'
                              : 'border-transparent text-ink-inverse/75 hover:bg-white/6 hover:text-ink-inverse'
                          }`}
                        >
                          <AdminIcon
                            name={item.icon}
                            className={`h-4 w-4 shrink-0 ${
                              isActive ? 'text-accent-gold' : 'text-ink-inverse/55'
                            }`}
                          />
                          <span className="truncate">{item.labelFa}</span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        {/* Role & Site Footer */}
        <div className="shrink-0 border-t border-white/10 px-5 py-4 text-xs">
          <p className="font-medium text-ink-inverse/90">{profile.fullName}</p>
          <p className="mt-0.5 text-[11px] text-accent-gold">
            {getRoleLabelFa(profile.role)}
          </p>
          <a
            href="/"
            className="mt-3 inline-flex min-h-[36px] items-center gap-1.5 text-[11px] text-ink-inverse/70 transition-colors hover:text-ink-inverse focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-gold"
          >
            <span>مشاهده وب‌سایت عمومی</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Desktop Permanent Sidebar */}
      <aside className="hidden w-[272px] shrink-0 border-e border-white/10 lg:block">
        <div className="sticky top-0 h-screen">{renderNavContent(false)}</div>
      </aside>

      {/* Mobile Accessible Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            aria-hidden="true"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-ink/55 backdrop-blur-[1px]"
          />
          <div
            ref={drawerRef}
            id="admin-mobile-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="منوی ناوبری پنل مدیریت"
            className="fixed inset-y-0 start-0 z-10 w-[min(85vw,300px)] shadow-elevated"
          >
            {renderNavContent(true)}
          </div>
        </div>
      )}
    </>
  );
}
