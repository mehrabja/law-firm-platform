import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Scale } from 'lucide-react';
import {
  createPublicSupabaseClient,
  hasPublicSupabaseConfig,
  type TypedSupabaseClient,
} from '@/lib/supabase/client';
import { mapAuthErrorToPersian } from './authUtils';
import {
  ADMIN_BASE_PATH,
  buildAdminSectionUrl,
  canRoleAccessSection,
  getRoleLabelFa,
  getSectionMeta,
  parseAdminSectionFromSearch,
} from './config';
import {
  AdminSessionExpiredError,
  fetchAdminProfile,
  fetchDashboardOverview,
  fetchSectionPreview,
} from './dashboardData';
import type {
  AdminBootstrapState,
  AdminSectionId,
  DashboardOverviewData,
  SectionPreviewData,
} from './types';
import { AccessDeniedState } from './components/AccessDeniedState';
import { AdminHeader } from './components/AdminHeader';
import { AdminSidebar } from './components/AdminSidebar';
import { AuthScreen } from './components/AuthScreen';
import { DashboardOverview } from './components/DashboardOverview';
import { SectionShellView } from './components/SectionShellView';

const REMEMBER_PREF_KEY = 'mizan_admin_remember_session';

function readRememberPreference(): boolean {
  try {
    const saved = window.localStorage.getItem(REMEMBER_PREF_KEY);
    return saved !== '0';
  } catch {
    return true;
  }
}

function writeRememberPreference(remember: boolean): void {
  try {
    window.localStorage.setItem(REMEMBER_PREF_KEY, remember ? '1' : '0');
  } catch {
    // Storage may be restricted in private browsing contexts.
  }
}

function getBrowserStorage(remember: boolean): Storage | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }
  try {
    return remember ? window.localStorage : window.sessionStorage;
  } catch {
    return undefined;
  }
}

export function AdminApp() {
  const isConfigured = hasPublicSupabaseConfig();

  const clientRef = useRef<TypedSupabaseClient | null>(null);
  const [authState, setAuthState] = useState<AdminBootstrapState>(() =>
    isConfigured ? { status: 'loading' } : { status: 'unconfigured' },
  );

  const [activeSection, setActiveSection] = useState<AdminSectionId>(() => {
    if (typeof window === 'undefined') return 'dashboard';
    return parseAdminSectionFromSearch(window.location.search).section;
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [overview, setOverview] = useState<DashboardOverviewData | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const [sectionPreview, setSectionPreview] = useState<SectionPreviewData | null>(null);
  const [sectionLoading, setSectionLoading] = useState(false);
  const [sectionError, setSectionError] = useState<string | null>(null);

  const getOrCreateClient = useCallback((remember?: boolean): TypedSupabaseClient => {
    const useRemember = remember ?? readRememberPreference();
    if (!clientRef.current || remember !== undefined) {
      clientRef.current = createPublicSupabaseClient({
        persistSession: true,
        storage: getBrowserStorage(useRemember),
      });
    }
    return clientRef.current;
  }, []);

  const handleExpiredSession = useCallback(async () => {
    try {
      await clientRef.current?.auth.signOut();
    } catch {
      // Ignore sign-out errors during expired-session cleanup.
    }
    setOverview(null);
    setSectionPreview(null);
    setAuthState({
      status: 'unauthenticated',
      notice: 'نشست کاربری شما منقضی شده است. برای ادامه فعالیت لطفاً دوباره وارد شوید.',
    });
  }, []);

  const hydrateUserProfile = useCallback(
    async (client: TypedSupabaseClient, userId: string, fallbackEmail: string) => {
      try {
        const profile = await fetchAdminProfile(client, userId);
        if (!profile) {
          setAuthState({
            status: 'inactive_account',
            email: fallbackEmail,
            reason: 'missing_profile',
          });
          return;
        }
        if (!profile.isActive) {
          setAuthState({
            status: 'inactive_account',
            email: profile.email,
            reason: 'inactive',
          });
          return;
        }
        setAuthState({ status: 'authenticated', profile });
      } catch (error) {
        if (error instanceof AdminSessionExpiredError) {
          await handleExpiredSession();
          return;
        }
        setAuthState({
          status: 'unauthenticated',
          notice: mapAuthErrorToPersian(error),
        });
      }
    },
    [handleExpiredSession],
  );

  // Sync URL ?section=... on browser Back / Forward
  useEffect(() => {
    function handlePopState() {
      const parsed = parseAdminSectionFromSearch(window.location.search);
      setActiveSection(parsed.section);
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Bootstrap Supabase session + listen to auth state changes
  useEffect(() => {
    if (!isConfigured) {
      setAuthState({ status: 'unconfigured' });
      return;
    }

    let cancelled = false;
    const client = getOrCreateClient();

    async function bootstrap() {
      try {
        const { data, error } = await client.auth.getSession();
        if (cancelled) return;
        if (error) {
          setAuthState({
            status: 'unauthenticated',
            notice: mapAuthErrorToPersian(error),
          });
          return;
        }
        const session = data.session;
        if (!session?.user) {
          setAuthState({ status: 'unauthenticated' });
          return;
        }
        await hydrateUserProfile(client, session.user.id, session.user.email ?? '');
      } catch (error) {
        if (cancelled) return;
        setAuthState({
          status: 'unauthenticated',
          notice: mapAuthErrorToPersian(error),
        });
      }
    }

    void bootstrap();

    const { data: subscription } = client.auth.onAuthStateChange((event, session) => {
      if (cancelled) return;

      if (event === 'PASSWORD_RECOVERY') {
        setAuthState({ status: 'recovery' });
        return;
      }

      if (event === 'SIGNED_OUT' || !session?.user) {
        setOverview(null);
        setSectionPreview(null);
        setAuthState((prev) =>
          prev.status === 'unauthenticated' && prev.notice
            ? prev
            : { status: 'unauthenticated' },
        );
        return;
      }

      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        void hydrateUserProfile(client, session.user.id, session.user.email ?? '');
      }
    });

    return () => {
      cancelled = true;
      subscription.subscription.unsubscribe();
    };
  }, [getOrCreateClient, hydrateUserProfile, isConfigured]);

  const loadOverview = useCallback(async () => {
    if (authState.status !== 'authenticated' || !clientRef.current) {
      return;
    }
    setOverviewLoading(true);
    setOverviewError(null);
    try {
      const result = await fetchDashboardOverview(
        clientRef.current,
        authState.profile.role,
      );
      setOverview(result);
    } catch (error) {
      if (error instanceof AdminSessionExpiredError) {
        await handleExpiredSession();
        return;
      }
      setOverviewError(mapAuthErrorToPersian(error));
    } finally {
      setOverviewLoading(false);
    }
  }, [authState, handleExpiredSession]);

  const loadSectionData = useCallback(
    async (section: AdminSectionId) => {
      if (
        authState.status !== 'authenticated' ||
        !clientRef.current ||
        section === 'dashboard' ||
        !canRoleAccessSection(authState.profile.role, section)
      ) {
        return;
      }
      setSectionLoading(true);
      setSectionError(null);
      try {
        const result = await fetchSectionPreview(clientRef.current, section);
        setSectionPreview(result);
      } catch (error) {
        if (error instanceof AdminSessionExpiredError) {
          await handleExpiredSession();
          return;
        }
        setSectionError(mapAuthErrorToPersian(error));
      } finally {
        setSectionLoading(false);
      }
    },
    [authState, handleExpiredSession],
  );

  useEffect(() => {
    if (authState.status === 'authenticated') {
      void loadOverview();
    }
  }, [authState.status, loadOverview]);

  useEffect(() => {
    if (authState.status !== 'authenticated') {
      return;
    }
    if (activeSection === 'dashboard') {
      setSectionPreview(null);
      setSectionError(null);
      return;
    }
    void loadSectionData(activeSection);
  }, [activeSection, authState.status, loadSectionData]);

  function handleSelectSection(section: AdminSectionId) {
    setActiveSection(section);
    const nextUrl = buildAdminSectionUrl(section);
    if (typeof window !== 'undefined' && window.location.pathname + window.location.search !== nextUrl) {
      window.history.pushState({ section }, '', nextUrl);
    }
  }

  async function handleSignIn(credentials: {
    readonly email: string;
    readonly password: string;
    readonly rememberSession: boolean;
  }) {
    writeRememberPreference(credentials.rememberSession);
    const client = getOrCreateClient(credentials.rememberSession);

    const { data, error } = await client.auth.signInWithPassword({
      email: credentials.email,
      password: credentials.password,
    });

    if (error) {
      throw error;
    }

    if (data.user) {
      await hydrateUserProfile(client, data.user.id, data.user.email ?? credentials.email);
    }
  }

  async function handleRequestPasswordReset(email: string) {
    const client = getOrCreateClient();
    const redirectTo =
      typeof window !== 'undefined'
        ? `${window.location.origin}${ADMIN_BASE_PATH}`
        : undefined;

    const { error } = await client.auth.resetPasswordForEmail(email, {
      redirectTo,
    });

    if (error) {
      throw error;
    }
  }

  async function handleUpdateRecoveredPassword(newPassword: string) {
    const client = getOrCreateClient();
    const { error } = await client.auth.updateUser({ password: newPassword });
    if (error) {
      throw error;
    }
    await client.auth.signOut();
    setAuthState({
      status: 'unauthenticated',
      notice: 'رمز عبور جدید با موفقیت ثبت شد. اکنون با رمز عبور تازه وارد شوید.',
    });
  }

  async function handleSignOut() {
    try {
      await clientRef.current?.auth.signOut();
    } catch {
      // Clear local dashboard state even if network signOut fails.
    }
    setOverview(null);
    setSectionPreview(null);
    setAuthState({ status: 'unauthenticated' });
  }

  function handleRefreshCurrentView() {
    void loadOverview();
    if (activeSection !== 'dashboard') {
      void loadSectionData(activeSection);
    }
  }

  // 1. Loading Session Bootstrap
  if (authState.status === 'loading') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 text-center">
        <div className="flex h-12 w-12 items-center justify-center border border-border bg-surface text-primary">
          <Scale className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="mt-4 flex items-center gap-2 text-sm text-ink-muted">
          <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
          <span>در حال بررسی نشست کاربری...</span>
        </div>
      </div>
    );
  }

  // 2. Unconfigured, Unauthenticated, or Password Recovery
  if (
    authState.status === 'unconfigured' ||
    authState.status === 'unauthenticated' ||
    authState.status === 'recovery'
  ) {
    return (
      <AuthScreen
        initialMode={authState.status === 'recovery' ? 'reset-password' : 'login'}
        isSupabaseConfigured={isConfigured}
        initialNotice={
          authState.status === 'unauthenticated' ? authState.notice : undefined
        }
        onSignIn={handleSignIn}
        onRequestPasswordReset={handleRequestPasswordReset}
        onUpdateRecoveredPassword={handleUpdateRecoveredPassword}
        onCancelRecovery={() => setAuthState({ status: 'unauthenticated' })}
      />
    );
  }

  // 3. Inactive or Unprovisioned Profile Block
  if (authState.status === 'inactive_account') {
    return (
      <div className="min-h-screen bg-canvas">
        <AccessDeniedState
          title="حساب کاربری مجاز به ورود نیست"
          description={
            authState.reason === 'inactive'
              ? 'حساب کاربری شما در حال حاضر غیرفعال است و دسترسی به پنل مدیریت محدود شده است.'
              : 'پروفایل سازمانی مرتبط با این حساب در جدول profiles یافت نشد.'
          }
          detail={`نشانی حساب: ${authState.email} — برای فعال‌سازی یا تخصیص نقش با مدیر سامانه تماس بگیرید.`}
          actionLabel="خروج از این حساب"
          actionType="sign-out"
          onAction={() => {
            void handleSignOut();
          }}
        />
      </div>
    );
  }

  // 4. Authenticated Role-Scoped Dashboard Shell
  const { profile } = authState;
  const isSectionAuthorized = canRoleAccessSection(profile.role, activeSection);
  const sectionMeta = getSectionMeta(activeSection);

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      <AdminSidebar
        profile={profile}
        activeSection={activeSection}
        mobileOpen={mobileMenuOpen}
        onSelectSection={handleSelectSection}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <AdminHeader
          profile={profile}
          activeSection={activeSection}
          notifications={overview?.notifications ?? []}
          mobileMenuOpen={mobileMenuOpen}
          refreshing={overviewLoading || sectionLoading}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onSelectSection={handleSelectSection}
          onRefresh={handleRefreshCurrentView}
          onSignOut={handleSignOut}
        />

        <div className="flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          <div className="mx-auto max-w-6xl">
            {!isSectionAuthorized ? (
              <AccessDeniedState
                title={`عدم دسترسی به بخش «${sectionMeta.labelFa}»`}
                description={`نقش فعلی شما (${getRoleLabelFa(profile.role)}) مجوز مشاهده یا مدیریت این بخش را ندارد.`}
                detail="این محدودیت علاوه بر رابط کاربری، در سطح سیاست‌های امنیتی پایگاه داده (RLS) نیز اعمال می‌شود."
                actionLabel="بازگشت به داشبورد"
                actionType="back-dashboard"
                onAction={() => handleSelectSection('dashboard')}
              />
            ) : activeSection === 'dashboard' ? (
              <DashboardOverview
                profile={profile}
                data={overview}
                loading={overviewLoading}
                error={overviewError}
                onRetry={() => {
                  void loadOverview();
                }}
                onSelectSection={handleSelectSection}
              />
            ) : (
              <SectionShellView
                sectionId={activeSection}
                profile={profile}
                preview={sectionPreview}
                loading={sectionLoading}
                error={sectionError}
                onRetry={() => {
                  void loadSectionData(activeSection);
                }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
