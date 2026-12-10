import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, RefreshCw, Scale } from 'lucide-react';
import {
  getPublicSupabaseConfigStatus,
  type TypedSupabaseClient,
} from '@/lib/supabase/client';
import {
  buildAdminSectionUrl,
  canRoleAccessSection,
  getSectionMeta,
  parseAdminSectionFromSearch,
} from './config';
import {
  AdminAuthClientManager,
  createBrowserAuthClient,
  verifyServerAuthenticatedUser,
} from './authClientManager';
import { mapAuthErrorToPersian } from './authUtils';
import {
  AdminSessionExpiredError,
  fetchAdminProfile,
  fetchDashboardOverview,
} from './dashboardData';
import type {
  AdminSectionId,
  AdminUserProfile,
  AuthScreenMode,
  DashboardOverviewData,
} from './types';
import { AccessDeniedState } from './components/AccessDeniedState';
import { AdminHeader } from './components/AdminHeader';
import { AdminSidebar } from './components/AdminSidebar';
import { AuthScreen } from './components/AuthScreen';
import { DashboardOverview } from './components/DashboardOverview';
import { SectionShellView } from './components/SectionShellView';
import { ToastRegion, type ToastMessage } from './components/cms/ToastRegion';
import { ArticlesManager } from './components/cms/ArticlesManager';
import { BlogManager } from './components/cms/BlogManager';
import { CommentsManager } from './components/cms/CommentsManager';
import { ConsultationsManager } from './components/cms/ConsultationsManager';
import { PracticeAreasManager } from './components/cms/PracticeAreasManager';
import { LawyersManager } from './components/cms/LawyersManager';
import { TaxonomyManager } from './components/cms/TaxonomyManager';
import { PagesAndBlocksManager } from './components/cms/PagesAndBlocksManager';
import { MediaManager } from './components/cms/MediaManager';
import { SiteSettingsManager } from './components/cms/SiteSettingsManager';
import { VideosManager } from './components/cms/VideosManager';

type BootPhase =
  | { readonly kind: 'loading' }
  | { readonly kind: 'unauthenticated'; readonly mode: AuthScreenMode }
  | { readonly kind: 'inactive_account'; readonly email: string }
  | { readonly kind: 'authenticated'; readonly profile: AdminUserProfile };

const ENV_FAILURE_CODE = 'SUPABASE_ENV_MISSING';
const SIDEBAR_COLLAPSED_STORAGE_KEY = 'mizan-admin-sidebar-collapsed';

function readInitialSidebarCollapsed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function resolveEnvFailureMessage(): string | null {
  const status = getPublicSupabaseConfigStatus();
  if (status.configured) {
    return null;
  }
  switch (status.issue) {
    case 'secret_key_in_public':
      return 'خطای امنیتی: کلید محرمانه (sb_secret_) نباید در متغیر عمومی PUBLIC_SUPABASE_PUBLISHABLE_KEY قرار گیرد.';
    case 'legacy_jwt_key':
      return 'کلید قدیمی JWT در PUBLIC_SUPABASE_PUBLISHABLE_KEY پشتیبانی نمی‌شود. لطفاً از کلید جدید sb_publishable_ استفاده کنید.';
    case 'invalid_url':
      return 'نشانی PUBLIC_SUPABASE_URL معتبر نیست. یک آدرس HTTPS معتبر Supabase تنظیم کنید.';
    case 'invalid_key_format':
      return 'فرمت PUBLIC_SUPABASE_PUBLISHABLE_KEY معتبر نیست و باید با sb_publishable_ آغاز شود.';
    case 'missing_url':
      return 'متغیر PUBLIC_SUPABASE_URL در تنظیمات محیطی یافت نشد.';
    case 'missing_key':
      return 'متغیر PUBLIC_SUPABASE_PUBLISHABLE_KEY در تنظیمات محیطی یافت نشد.';
    default:
      return 'تنظیمات اتصال به Supabase در متغیرهای محیطی یافت نشد. لطفاً متغیرهای PUBLIC_SUPABASE_URL و PUBLIC_SUPABASE_PUBLISHABLE_KEY را بررسی کنید.';
  }
}

interface AdminAppProps {
  readonly brandName?: string;
}

export function AdminApp({ brandName: initialBrandName = '' }: AdminAppProps) {
  const [brandName, setBrandName] = useState(initialBrandName);
  const [rememberSession, setRememberSession] = useState(true);
  const [boot, setBoot] = useState<BootPhase>({ kind: 'loading' });
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<AdminSectionId>('dashboard');
  const [unknownSectionBanner, setUnknownSectionBanner] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(readInitialSidebarCollapsed);

  const [overview, setOverview] = useState<DashboardOverviewData | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const authManagerRef = useRef<AdminAuthClientManager<TypedSupabaseClient> | null>(null);

  const pushToast = useCallback(
    (tone: ToastMessage['tone'], title: string, description?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev.slice(-3), { id, tone, title, description }]);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleToggleSidebarCollapse = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage quota errors safely
      }
      return next;
    });
  }, []);

  const handleExpiredSession = useCallback(
    async (client: TypedSupabaseClient, message?: string) => {
      try {
        await client.auth.signOut({ scope: 'local' });
      } catch {
        // Ignore signOut cleanup error when session is already invalidated
      }
      setOverview(null);
      setBoot({ kind: 'unauthenticated', mode: 'login' });
      setAuthError(
        message ??
          'نشست کاربری شما منقضی یا لغو شده است. لطفاً دوباره وارد پنل شوید.',
      );
    },
    [],
  );

  const hydrateAuthenticatedSession = useCallback(
    async (
      client: TypedSupabaseClient,
      userId: string,
      email: string,
      fallbackMode: AuthScreenMode = 'login',
    ) => {
      try {
        const profile = await fetchAdminProfile(client, userId);
        if (!profile || !profile.isActive) {
          setOverview(null);
          setBoot({ kind: 'inactive_account', email });
          return;
        }

        setBoot({ kind: 'authenticated', profile });
        setOverviewLoading(true);
        setOverviewError(null);

        try {
          const data = await fetchDashboardOverview(client, profile);
          setOverview(data);
        } catch (err) {
          if (err instanceof AdminSessionExpiredError) {
            await handleExpiredSession(client);
            return;
          }
          setOverviewError(mapAuthErrorToPersian(err));
        } finally {
          setOverviewLoading(false);
        }
      } catch (err) {
        if (err instanceof AdminSessionExpiredError) {
          await handleExpiredSession(client);
          return;
        }
        setAuthError(mapAuthErrorToPersian(err));
        setBoot({ kind: 'unauthenticated', mode: fallbackMode });
      }
    },
    [handleExpiredSession],
  );

  const ensureAuthClient = useCallback(
    (persistSession: boolean): TypedSupabaseClient | null => {
      const envError = resolveEnvFailureMessage();
      if (envError) {
        setConfigError(envError);
        return null;
      }

      if (!authManagerRef.current) {
        authManagerRef.current = new AdminAuthClientManager<TypedSupabaseClient>(
          (remember) => createBrowserAuthClient(remember),
          async (event, session, client) => {
            if (event === 'SIGNED_OUT') {
              setOverview(null);
              setBoot({ kind: 'unauthenticated', mode: 'login' });
              return;
            }

            if (event === 'PASSWORD_RECOVERY') {
              setBoot({ kind: 'unauthenticated', mode: 'reset-password' });
              setAuthInfo(
                'درخواست بازیابی تأیید شد. اکنون رمز عبور جدید خود را ثبت کنید.',
              );
              return;
            }

            if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
              const verification = await verifyServerAuthenticatedUser(client);
              if (verification.status === 'valid') {
                await hydrateAuthenticatedSession(
                  client,
                  verification.user.id,
                  verification.user.email ?? session?.user?.email ?? '',
                );
              } else if (verification.status === 'invalid') {
                await handleExpiredSession(
                  client,
                  verification.expired
                    ? 'نشست شما منقضی شده است. لطفاً مجدداً وارد شوید.'
                    : 'اعتبارسنجی نشست ناموفق بود. لطفاً دوباره وارد شوید.',
                );
              }
            }
          },
        );
      }

      try {
        setConfigError(null);
        return authManagerRef.current.ensureClient(persistSession).client;
      } catch (err) {
        if (err instanceof Error && err.message === ENV_FAILURE_CODE) {
          setConfigError(resolveEnvFailureMessage());
        } else {
          setConfigError(mapAuthErrorToPersian(err));
        }
        return null;
      }
    },
    [handleExpiredSession, hydrateAuthenticatedSession],
  );

  useEffect(() => {
    const syncSectionFromLocation = () => {
      const parsed = parseAdminSectionFromSearch(window.location.search);
      setActiveSection(parsed.section);
      setUnknownSectionBanner(parsed.isUnknown);
    };

    syncSectionFromLocation();
    window.addEventListener('popstate', syncSectionFromLocation);
    return () => window.removeEventListener('popstate', syncSectionFromLocation);
  }, []);

  useEffect(() => {
    let active = true;
    const isRecoveryHash = window.location.hash.includes('type=recovery');

    async function bootstrap() {
      const client = ensureAuthClient(rememberSession);
      if (!client) {
        if (active) {
          setBoot({ kind: 'unauthenticated', mode: 'login' });
        }
        return;
      }

      if (!initialBrandName) {
        void client
          .from('public_site_settings')
          .select('brand_name_fa')
          .limit(1)
          .maybeSingle()
          .then(({ data }) => {
            if (active && data?.brand_name_fa) {
              setBrandName(data.brand_name_fa);
            }
          });
      }

      if (isRecoveryHash) {
        if (active) {
          setBoot({ kind: 'unauthenticated', mode: 'reset-password' });
          setAuthInfo('لطفاً رمز عبور جدید حساب خود را وارد کنید.');
        }
        return;
      }

      const verification = await verifyServerAuthenticatedUser(client);
      if (!active) return;

      if (verification.status === 'none') {
        setBoot({ kind: 'unauthenticated', mode: 'login' });
        return;
      }

      if (verification.status === 'invalid') {
        setOverview(null);
        setBoot({ kind: 'unauthenticated', mode: 'login' });
        setAuthError(
          verification.expired
            ? 'نشست قبلی شما منقضی شده بود. لطفاً دوباره وارد شوید.'
            : 'نشست کاربری معتبر نیست. لطفاً مجدداً وارد شوید.',
        );
        return;
      }

      await hydrateAuthenticatedSession(
        client,
        verification.user.id,
        verification.user.email ?? '',
      );
    }

    void bootstrap();

    return () => {
      active = false;
      authManagerRef.current?.dispose();
      authManagerRef.current = null;
    };
  }, [ensureAuthClient, hydrateAuthenticatedSession, rememberSession]);

  const handleSelectSection = useCallback((section: AdminSectionId) => {
    setActiveSection(section);
    setUnknownSectionBanner(false);
    const targetUrl = buildAdminSectionUrl(section);
    if (window.location.pathname + window.location.search !== targetUrl) {
      window.history.pushState(null, '', targetUrl);
    }
  }, []);

  const handleLogin = useCallback(
    async (input: {
      readonly email: string;
      readonly password: string;
      readonly remember: boolean;
    }) => {
      setAuthBusy(true);
      setAuthError(null);
      setAuthInfo(null);

      try {
        setRememberSession(input.remember);
        const client = ensureAuthClient(input.remember);
        if (!client) return;

        const { data, error } = await client.auth.signInWithPassword({
          email: input.email,
          password: input.password,
        });

        if (error) {
          setAuthError(mapAuthErrorToPersian(error));
          return;
        }

        if (data.user) {
          const verification = await verifyServerAuthenticatedUser(client);
          if (verification.status === 'valid') {
            await hydrateAuthenticatedSession(
              client,
              verification.user.id,
              verification.user.email ?? data.user.email ?? input.email,
            );
          } else {
            await handleExpiredSession(
              client,
              'احراز هویت نشست توسط سرور تأیید نشد. لطفاً دوباره تلاش کنید.',
            );
          }
        }
      } catch (err) {
        setAuthError(mapAuthErrorToPersian(err));
      } finally {
        setAuthBusy(false);
      }
    },
    [ensureAuthClient, handleExpiredSession, hydrateAuthenticatedSession],
  );

  const handleRequestPasswordReset = useCallback(
    async (email: string) => {
      setAuthBusy(true);
      setAuthError(null);
      setAuthInfo(null);
      try {
        const client = ensureAuthClient(rememberSession);
        if (!client) return;

        const redirectTo = `${window.location.origin}/admin`;
        const { error } = await client.auth.resetPasswordForEmail(email, {
          redirectTo,
        });

        if (error) {
          setAuthError(mapAuthErrorToPersian(error));
          return;
        }

        setAuthInfo(
          'اگر این ایمیل در سیستم ثبت شده باشد، لینک تغییر رمز عبور برایتان ارسال خواهد شد.',
        );
      } catch (err) {
        setAuthError(mapAuthErrorToPersian(err));
      } finally {
        setAuthBusy(false);
      }
    },
    [ensureAuthClient, rememberSession],
  );

  const handleCompletePasswordRecovery = useCallback(
    async (newPassword: string) => {
      setAuthBusy(true);
      setAuthError(null);
      setAuthInfo(null);
      try {
        const client = ensureAuthClient(rememberSession);
        if (!client) return;

        const { error } = await client.auth.updateUser({
          password: newPassword,
        });
        if (error) {
          setAuthError(mapAuthErrorToPersian(error));
          return;
        }

        window.history.replaceState(null, '', '/admin');
        const verification = await verifyServerAuthenticatedUser(client);
        if (verification.status === 'valid') {
          await hydrateAuthenticatedSession(
            client,
            verification.user.id,
            verification.user.email ?? '',
          );
          return;
        }

        setBoot({ kind: 'unauthenticated', mode: 'login' });
        setAuthInfo('رمز عبور با موفقیت تغییر یافت. اکنون با رمز جدید وارد شوید.');
      } catch (err) {
        setAuthError(mapAuthErrorToPersian(err));
      } finally {
        setAuthBusy(false);
      }
    },
    [ensureAuthClient, hydrateAuthenticatedSession, rememberSession],
  );

  const handleSignOut = useCallback(async () => {
    const client = authManagerRef.current?.getActiveClient();
    if (client) {
      await client.auth.signOut();
    }
    setOverview(null);
    setAuthError(null);
    setAuthInfo('با موفقیت از حساب کاربری خارج شدید.');
    setBoot({ kind: 'unauthenticated', mode: 'login' });
  }, []);

  const handleRefreshOverview = useCallback(async () => {
    if (boot.kind !== 'authenticated') return;
    const client = authManagerRef.current?.getActiveClient();
    if (!client) return;

    setOverviewLoading(true);
    setOverviewError(null);
    try {
      const data = await fetchDashboardOverview(client, boot.profile);
      setOverview(data);
    } catch (err) {
      if (err instanceof AdminSessionExpiredError) {
        await handleExpiredSession(client);
        return;
      }
      setOverviewError(mapAuthErrorToPersian(err));
    } finally {
      setOverviewLoading(false);
    }
  }, [boot, handleExpiredSession]);

  const triggerSessionExpired = useCallback(async () => {
    const client = authManagerRef.current?.getActiveClient();
    if (client) {
      await handleExpiredSession(client);
    }
  }, [handleExpiredSession]);

  if (boot.kind === 'loading') {
    return (
      <div
        data-admin-shell
        className="flex min-h-screen items-center justify-center bg-canvas bg-arch-grid p-6"
      >
        <div className="admin-enter flex flex-col items-center gap-4 rounded-[var(--radius-md)] border border-border bg-surface px-10 py-8 shadow-elevated">
          <div className="flex h-12 w-12 items-center justify-center rounded-[var(--radius-sm)] border border-accent-gold/35 bg-surface-deep text-accent-gold-bright">
            <Scale className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="flex items-center gap-2 text-xs font-medium text-ink-muted">
            <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
            <span>در حال بررسی نشست و بارگذاری پنل مدیریت...</span>
          </div>
        </div>
      </div>
    );
  }

  if (boot.kind === 'unauthenticated') {
    return (
      <AuthScreen
        mode={boot.mode}
        busy={authBusy}
        errorMessage={authError}
        infoMessage={authInfo}
        configError={configError}
        brandName={brandName}
        onSwitchMode={(mode) => {
          setAuthError(null);
          setAuthInfo(null);
          setBoot({ kind: 'unauthenticated', mode });
        }}
        onLogin={handleLogin}
        onRequestPasswordReset={handleRequestPasswordReset}
        onCompletePasswordRecovery={handleCompletePasswordRecovery}
      />
    );
  }

  if (boot.kind === 'inactive_account') {
    return (
      <AccessDeniedState
        kind="inactive_account"
        email={boot.email}
        onSignOut={() => void handleSignOut()}
      />
    );
  }

  const profile = boot.profile;
  const activeClient = authManagerRef.current?.getActiveClient() ?? null;
  const hasSectionPermission = canRoleAccessSection(profile.role, activeSection);
  const currentSectionMeta = getSectionMeta(activeSection);

  return (
    <div
      data-admin-shell
      className="flex min-h-screen bg-canvas text-ink selection:bg-accent-soft"
    >
      <AdminSidebar
        profile={profile}
        activeSection={activeSection}
        mobileOpen={mobileMenuOpen}
        collapsed={sidebarCollapsed}
        brandName={brandName}
        overview={overview}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onToggleCollapse={handleToggleSidebarCollapse}
        onSelectSection={handleSelectSection}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <AdminHeader
          profile={profile}
          activeSection={activeSection}
          overview={overview}
          refreshing={overviewLoading}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onRefresh={() => void handleRefreshOverview()}
          onSelectSection={handleSelectSection}
          onSignOut={() => void handleSignOut()}
        />

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6 lg:p-8">
          {unknownSectionBanner && (
            <div
              role="status"
              className="admin-enter mb-5 flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900"
            >
              <span>بخش درخواستی در آدرس صفحه معتبر نبود؛ داشبورد نمایش داده شد.</span>
              <button
                type="button"
                onClick={() => setUnknownSectionBanner(false)}
                className="font-semibold underline underline-offset-4"
              >
                بستن
              </button>
            </div>
          )}

          {overviewError && activeSection === 'dashboard' && (
            <div
              role="alert"
              className="admin-enter mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900"
            >
              <span>خطا در دریافت آمار داشبورد: {overviewError}</span>
              <button
                type="button"
                onClick={() => void handleRefreshOverview()}
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-900 hover:bg-red-100"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>تلاش مجدد</span>
              </button>
            </div>
          )}

          <div key={activeSection} className="admin-enter">
            {!hasSectionPermission ? (
              <AccessDeniedState
                kind="forbidden_section"
                email={profile.email}
                role={profile.role}
                sectionTitle={currentSectionMeta.labelFa}
                onReturnDashboard={() => handleSelectSection('dashboard')}
                onSignOut={() => void handleSignOut()}
              />
            ) : activeSection === 'dashboard' ? (
              <DashboardOverview
                profile={profile}
                client={activeClient}
                brandName={brandName}
                data={overview}
                loading={overviewLoading}
                error={overviewError}
                onRetry={() => void handleRefreshOverview()}
                onSelectSection={handleSelectSection}
                onToast={pushToast}
              />
            ) : activeSection === 'articles' && activeClient ? (
              <ArticlesManager
                client={activeClient}
                profile={profile}
                onToast={pushToast}
                onSessionExpired={triggerSessionExpired}
                onDataChanged={() => void handleRefreshOverview()}
              />
            ) : activeSection === 'blog' && activeClient ? (
              <BlogManager
                client={activeClient}
                profile={profile}
                onToast={pushToast}
                onSessionExpired={triggerSessionExpired}
                onDataChanged={() => void handleRefreshOverview()}
              />
            ) : activeSection === 'videos' && activeClient ? (
              <VideosManager
                client={activeClient}
                profile={profile}
                onToast={pushToast}
                onSessionExpired={triggerSessionExpired}
                onDataChanged={() => void handleRefreshOverview()}
              />
            ) : activeSection === 'practice-areas' && activeClient ? (
              <PracticeAreasManager
                client={activeClient}
                profile={profile}
                onToast={pushToast}
                onSessionExpired={triggerSessionExpired}
                onDataChanged={() => void handleRefreshOverview()}
              />
            ) : activeSection === 'lawyers' && activeClient ? (
              <LawyersManager
                client={activeClient}
                profile={profile}
                onToast={pushToast}
                onSessionExpired={triggerSessionExpired}
                onDataChanged={() => void handleRefreshOverview()}
              />
            ) : activeSection === 'categories' && activeClient ? (
              <TaxonomyManager
                mode="categories"
                client={activeClient}
                profile={profile}
                onToast={pushToast}
                onSessionExpired={triggerSessionExpired}
                onDataChanged={() => void handleRefreshOverview()}
              />
            ) : activeSection === 'tags' && activeClient ? (
              <TaxonomyManager
                mode="tags"
                client={activeClient}
                profile={profile}
                onToast={pushToast}
                onSessionExpired={triggerSessionExpired}
                onDataChanged={() => void handleRefreshOverview()}
              />
            ) : activeSection === 'comments' && activeClient ? (
              <CommentsManager
                client={activeClient}
                profile={profile}
                onToast={pushToast}
                onSessionExpired={triggerSessionExpired}
                onDataChanged={() => void handleRefreshOverview()}
              />
            ) : activeSection === 'consultations' && activeClient ? (
              <ConsultationsManager
                client={activeClient}
                profile={profile}
                onToast={pushToast}
                onSessionExpired={triggerSessionExpired}
                onDataChanged={() => void handleRefreshOverview()}
              />
            ) : activeSection === 'pages' && activeClient ? (
              <PagesAndBlocksManager
                client={activeClient}
                profile={profile}
                onToast={pushToast}
                onSessionExpired={triggerSessionExpired}
                onDataChanged={() => void handleRefreshOverview()}
              />
            ) : activeSection === 'media' && activeClient ? (
              <MediaManager
                client={activeClient}
                profile={profile}
                onToast={pushToast}
                onSessionExpired={triggerSessionExpired}
              />
            ) : activeSection === 'settings' && activeClient ? (
              <SiteSettingsManager
                client={activeClient}
                profile={profile}
                onToast={pushToast}
                onSessionExpired={triggerSessionExpired}
                onDataChanged={() => void handleRefreshOverview()}
                onBrandUpdated={(name) => setBrandName(name)}
              />
            ) : (
              <SectionShellView
                sectionId={activeSection}
                profile={profile}
                client={activeClient}
                onReturnDashboard={() => handleSelectSection('dashboard')}
                onSessionExpired={triggerSessionExpired}
              />
            )}
          </div>
        </main>
      </div>

      <ToastRegion toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
