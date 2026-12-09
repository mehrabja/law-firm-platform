import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Scale } from 'lucide-react';
import {
  getPublicSupabaseConfigStatus,
  hasPublicSupabaseConfig,
  type TypedSupabaseClient,
} from '@/lib/supabase/client';
import {
  AdminAuthClientManager,
  createBrowserAuthClient,
  verifyServerAuthenticatedUser,
} from './authClientManager';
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
import { ArticlesManager } from './components/cms/ArticlesManager';
import { BlogManager } from './components/cms/BlogManager';
import { CommentsManager } from './components/cms/CommentsManager';
import { ConsultationsManager } from './components/cms/ConsultationsManager';
import { LawyersManager } from './components/cms/LawyersManager';
import { MediaManager } from './components/cms/MediaManager';
import { PagesAndBlocksManager } from './components/cms/PagesAndBlocksManager';
import { PracticeAreasManager } from './components/cms/PracticeAreasManager';
import { SiteSettingsManager } from './components/cms/SiteSettingsManager';
import { TaxonomyManager } from './components/cms/TaxonomyManager';
import { ToastRegion, useToasts } from './components/cms/ToastRegion';
import { VideosManager } from './components/cms/VideosManager';

const PHASE6_CMS_SECTIONS: ReadonlySet<AdminSectionId> = new Set<AdminSectionId>([
  'articles',
  'blog',
  'videos',
  'practice-areas',
  'lawyers',
  'categories',
  'tags',
  'comments',
  'consultations',
  'pages',
  'media',
  'settings',
]);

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

export function AdminApp() {
  const isConfigured = hasPublicSupabaseConfig();
  const configStatus = getPublicSupabaseConfigStatus();

  const managerRef = useRef<AdminAuthClientManager<TypedSupabaseClient> | null>(null);
  const authSequenceRef = useRef(0);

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
  const [cmsRefreshNonce, setCmsRefreshNonce] = useState(0);
  const { toasts, pushToast, dismissToast } = useToasts();

  const clearDashboardData = useCallback(() => {
    setOverview(null);
    setOverviewError(null);
    setSectionPreview(null);
    setSectionError(null);
  }, []);

  const handleExpiredSession = useCallback(async () => {
    authSequenceRef.current += 1;
    await managerRef.current?.signOutActive();
    clearDashboardData();
    setAuthState({
      status: 'unauthenticated',
      notice: 'نشست کاربری شما منقضی شده است. برای ادامه فعالیت لطفاً دوباره وارد شوید.',
    });
  }, [clearDashboardData]);

  const hydrateVerifiedUser = useCallback(
    async (
      client: TypedSupabaseClient,
      userId: string,
      fallbackEmail: string,
      generation: number,
      sequence: number,
    ) => {
      try {
        const profile = await fetchAdminProfile(client, userId);
        if (
          !managerRef.current?.isCurrentGeneration(generation) ||
          authSequenceRef.current !== sequence
        ) {
          return;
        }

        if (!profile) {
          clearDashboardData();
          setAuthState({
            status: 'inactive_account',
            email: fallbackEmail,
            reason: 'missing_profile',
          });
          return;
        }

        if (!profile.isActive) {
          clearDashboardData();
          setAuthState({
            status: 'inactive_account',
            email: profile.email,
            reason: 'inactive',
          });
          return;
        }

        setAuthState({ status: 'authenticated', profile });
      } catch (error) {
        if (
          !managerRef.current?.isCurrentGeneration(generation) ||
          authSequenceRef.current !== sequence
        ) {
          return;
        }

        if (error instanceof AdminSessionExpiredError) {
          await handleExpiredSession();
          return;
        }

        await managerRef.current?.signOutActive();
        clearDashboardData();
        setAuthState({
          status: 'unauthenticated',
          notice: mapAuthErrorToPersian(error),
        });
      }
    },
    [clearDashboardData, handleExpiredSession],
  );

  const verifyAndHydrateSession = useCallback(
    async (client: TypedSupabaseClient, generation: number) => {
      const sequence = ++authSequenceRef.current;

      try {
        const verification = await verifyServerAuthenticatedUser(client);
        if (
          !managerRef.current?.isCurrentGeneration(generation) ||
          authSequenceRef.current !== sequence
        ) {
          return;
        }

        if (verification.status === 'none') {
          clearDashboardData();
          setAuthState({ status: 'unauthenticated' });
          return;
        }

        if (verification.status === 'invalid') {
          clearDashboardData();
          setAuthState({
            status: 'unauthenticated',
            notice: verification.message,
          });
          return;
        }

        await hydrateVerifiedUser(
          client,
          verification.user.id,
          verification.user.email ?? '',
          generation,
          sequence,
        );
      } catch (error) {
        if (
          !managerRef.current?.isCurrentGeneration(generation) ||
          authSequenceRef.current !== sequence
        ) {
          return;
        }
        await managerRef.current?.signOutActive();
        clearDashboardData();
        setAuthState({
          status: 'unauthenticated',
          notice: mapAuthErrorToPersian(error),
        });
      }
    },
    [clearDashboardData, hydrateVerifiedUser],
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

  // Single authoritative client manager lifecycle + server-validated session bootstrap
  useEffect(() => {
    if (!isConfigured) {
      setAuthState({ status: 'unconfigured' });
      return;
    }

    const manager = new AdminAuthClientManager<TypedSupabaseClient>(
      createBrowserAuthClient,
      (event, session, activeClient, generation) => {
        if (event === 'PASSWORD_RECOVERY') {
          authSequenceRef.current += 1;
          clearDashboardData();
          setAuthState({ status: 'recovery' });
          return;
        }

        if (event === 'SIGNED_OUT' || !session?.user) {
          authSequenceRef.current += 1;
          clearDashboardData();
          setAuthState((prev) =>
            prev.status === 'unauthenticated' && prev.notice
              ? prev
              : { status: 'unauthenticated' },
          );
          return;
        }

        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
          void verifyAndHydrateSession(activeClient, generation);
        }
      },
    );

    managerRef.current = manager;
    const { client, generation } = manager.ensureClient(readRememberPreference());
    void verifyAndHydrateSession(client, generation);

    return () => {
      authSequenceRef.current += 1;
      manager.dispose();
      if (managerRef.current === manager) {
        managerRef.current = null;
      }
    };
  }, [clearDashboardData, isConfigured, verifyAndHydrateSession]);

  const loadOverview = useCallback(async () => {
    const activeClient = managerRef.current?.getActiveClient();
    const generation = managerRef.current?.getGeneration() ?? -1;
    if (authState.status !== 'authenticated' || !activeClient) {
      return;
    }
    setOverviewLoading(true);
    setOverviewError(null);
    try {
      const result = await fetchDashboardOverview(activeClient, authState.profile);
      if (!managerRef.current?.isCurrentGeneration(generation)) {
        return;
      }
      setOverview(result);
    } catch (error) {
      if (!managerRef.current?.isCurrentGeneration(generation)) {
        return;
      }
      if (error instanceof AdminSessionExpiredError) {
        await handleExpiredSession();
        return;
      }
      setOverviewError(mapAuthErrorToPersian(error));
    } finally {
      if (managerRef.current?.isCurrentGeneration(generation)) {
        setOverviewLoading(false);
      }
    }
  }, [authState, handleExpiredSession]);

  const loadSectionData = useCallback(
    async (section: AdminSectionId) => {
      const activeClient = managerRef.current?.getActiveClient();
      const generation = managerRef.current?.getGeneration() ?? -1;
      if (
        authState.status !== 'authenticated' ||
        !activeClient ||
        section === 'dashboard' ||
        !canRoleAccessSection(authState.profile.role, section)
      ) {
        return;
      }
      setSectionLoading(true);
      setSectionError(null);
      try {
        const result = await fetchSectionPreview(
          activeClient,
          section,
          authState.profile,
        );
        if (!managerRef.current?.isCurrentGeneration(generation)) {
          return;
        }
        setSectionPreview(result);
      } catch (error) {
        if (!managerRef.current?.isCurrentGeneration(generation)) {
          return;
        }
        if (error instanceof AdminSessionExpiredError) {
          await handleExpiredSession();
          return;
        }
        setSectionError(mapAuthErrorToPersian(error));
      } finally {
        if (managerRef.current?.isCurrentGeneration(generation)) {
          setSectionLoading(false);
        }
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
    if (activeSection === 'dashboard' || PHASE6_CMS_SECTIONS.has(activeSection)) {
      setSectionPreview(null);
      setSectionError(null);
      return;
    }
    void loadSectionData(activeSection);
  }, [activeSection, authState.status, loadSectionData]);

  function handleSelectSection(section: AdminSectionId) {
    setActiveSection(section);
    const nextUrl = buildAdminSectionUrl(section);
    if (
      typeof window !== 'undefined' &&
      window.location.pathname + window.location.search !== nextUrl
    ) {
      window.history.pushState({ section }, '', nextUrl);
    }
  }

  async function handleSignIn(credentials: {
    readonly email: string;
    readonly password: string;
    readonly rememberSession: boolean;
  }) {
    const manager = managerRef.current;
    if (!manager) {
      throw new Error('Auth client manager is not initialized.');
    }

    writeRememberPreference(credentials.rememberSession);

    // If storage preference changed, sign out stale tokens on the old client first
    // before switching so AdminAuthClientManager cleanly unsubscribes & replaces it.
    if (
      manager.getRememberSession() !== null &&
      manager.getRememberSession() !== credentials.rememberSession
    ) {
      await manager.signOutActive();
    }

    const { client, generation } = manager.ensureClient(credentials.rememberSession);

    const { data, error } = await client.auth.signInWithPassword({
      email: credentials.email,
      password: credentials.password,
    });

    if (error) {
      throw error;
    }

    if (!data.user || !data.session) {
      throw new Error('Invalid login credentials');
    }

    await verifyAndHydrateSession(client, generation);
  }

  async function handleRequestPasswordReset(email: string) {
    const manager = managerRef.current;
    if (!manager) {
      throw new Error('Auth client manager is not initialized.');
    }
    const { client } = manager.ensureClient(readRememberPreference());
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
    const manager = managerRef.current;
    if (!manager) {
      throw new Error('Auth client manager is not initialized.');
    }
    const { client } = manager.ensureClient(readRememberPreference());
    const { error } = await client.auth.updateUser({ password: newPassword });
    if (error) {
      throw error;
    }
    await manager.signOutActive();
    clearDashboardData();
    setAuthState({
      status: 'unauthenticated',
      notice: 'رمز عبور جدید با موفقیت ثبت شد. اکنون با رمز عبور تازه وارد شوید.',
    });
  }

  async function handleSignOut() {
    authSequenceRef.current += 1;
    await managerRef.current?.signOutActive();
    clearDashboardData();
    setAuthState({ status: 'unauthenticated' });
  }

  function handleRefreshCurrentView() {
    void loadOverview();
    if (PHASE6_CMS_SECTIONS.has(activeSection)) {
      setCmsRefreshNonce((n) => n + 1);
    } else if (activeSection !== 'dashboard') {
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
          <span>در حال بررسی و اعتبارسنجی نشست کاربری...</span>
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
        supabaseConfigStatus={configStatus}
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
  const activeClient = managerRef.current?.getActiveClient() ?? null;
  const isSectionAuthorized = canRoleAccessSection(profile.role, activeSection);
  const sectionMeta = getSectionMeta(activeSection);

  function renderActiveWorkspace() {
    if (!isSectionAuthorized) {
      return (
        <AccessDeniedState
          title={`عدم دسترسی به بخش «${sectionMeta.labelFa}»`}
          description={`نقش فعلی شما (${getRoleLabelFa(profile.role)}) مجوز مشاهده یا مدیریت این بخش را ندارد.`}
          detail="این محدودیت علاوه بر رابط کاربری، در سطح سیاست‌های امنیتی پایگاه داده (RLS) نیز اعمال می‌شود."
          actionLabel="بازگشت به داشبورد"
          actionType="back-dashboard"
          onAction={() => handleSelectSection('dashboard')}
        />
      );
    }

    if (activeSection === 'dashboard') {
      return (
        <DashboardOverview
          profile={profile}
          client={activeClient}
          data={overview}
          loading={overviewLoading}
          error={overviewError}
          onRetry={() => {
            void loadOverview();
          }}
          onSelectSection={handleSelectSection}
          onToast={pushToast}
        />
      );
    }

    if (activeClient) {
      const commonProps = {
        client: activeClient,
        profile,
        onToast: pushToast,
        onSessionExpired: handleExpiredSession,
        onDataChanged: () => {
          void loadOverview();
        },
      };

      switch (activeSection) {
        case 'articles':
          return <ArticlesManager key={`articles-${cmsRefreshNonce}`} {...commonProps} />;
        case 'blog':
          return <BlogManager key={`blog-${cmsRefreshNonce}`} {...commonProps} />;
        case 'videos':
          return <VideosManager key={`videos-${cmsRefreshNonce}`} {...commonProps} />;
        case 'practice-areas':
          return (
            <PracticeAreasManager key={`pa-${cmsRefreshNonce}`} {...commonProps} />
          );
        case 'lawyers':
          return <LawyersManager key={`lawyers-${cmsRefreshNonce}`} {...commonProps} />;
        case 'categories':
          return (
            <TaxonomyManager
              key={`categories-${cmsRefreshNonce}`}
              mode="categories"
              client={activeClient}
              profile={profile}
              onToast={pushToast}
              onSessionExpired={handleExpiredSession}
            />
          );
        case 'tags':
          return (
            <TaxonomyManager
              key={`tags-${cmsRefreshNonce}`}
              mode="tags"
              client={activeClient}
              profile={profile}
              onToast={pushToast}
              onSessionExpired={handleExpiredSession}
            />
          );
        case 'comments':
          return <CommentsManager key={`comments-${cmsRefreshNonce}`} {...commonProps} />;
        case 'consultations':
          return (
            <ConsultationsManager key={`consultations-${cmsRefreshNonce}`} {...commonProps} />
          );
        case 'pages':
          return (
            <PagesAndBlocksManager key={`pages-${cmsRefreshNonce}`} {...commonProps} />
          );
        case 'media':
          return <MediaManager key={`media-${cmsRefreshNonce}`} {...commonProps} />;
        case 'settings':
          return (
            <SiteSettingsManager
              key={`settings-${cmsRefreshNonce}`}
              client={activeClient}
              profile={profile}
              onToast={pushToast}
              onSessionExpired={handleExpiredSession}
            />
          );
        default:
          break;
      }
    }

    return (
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
    );
  }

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
          <div className="mx-auto max-w-6xl">{renderActiveWorkspace()}</div>
        </div>
      </div>

      <ToastRegion toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
