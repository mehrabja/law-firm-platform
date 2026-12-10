import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js';
import type { TypedSupabaseClient } from '@/lib/supabase/client';
import {
  ADMIN_SECTIONS,
  buildAdminSectionUrl,
  canRoleAccessSection,
  getBreadcrumbItems,
  getRoleLabelFa,
  getVisibleSectionsForRole,
  parseAdminSectionFromSearch,
} from './config';
import {
  isSessionExpiredError,
  mapAuthErrorToPersian,
  validateEmailAddress,
  validateLoginInput,
  validatePasswordUpdate,
} from './authUtils';
import {
  AdminAuthClientManager,
  verifyServerAuthenticatedUser,
  type AuthClientLike,
} from './authClientManager';
import {
  AdminSessionExpiredError,
  buildLawyerMediaScopeFilter,
  buildLawyerOwnershipFilter,
  combineCountMetrics,
  fetchAdminProfile,
  fetchDashboardOverview,
  fetchSectionPreview,
  resolveCountMetric,
} from './dashboardData';
import type { AdminUserProfile } from './types';

// ---------------------------------------------------------------------------
// Minimal Credential-Free In-Memory Supabase Stubs for Unit Tests
// ---------------------------------------------------------------------------

interface RecordedQuery {
  readonly table: string;
  readonly filters: Array<{ readonly method: string; readonly args: readonly unknown[] }>;
}

interface FakeQueryResult {
  readonly data?: unknown;
  readonly count?: number | null;
  readonly error?: unknown;
}

function createFakeSupabaseClient(
  resolver: (query: RecordedQuery) => FakeQueryResult,
): {
  readonly client: TypedSupabaseClient;
  readonly queries: RecordedQuery[];
} {
  const queries: RecordedQuery[] = [];

  function buildChain(table: string) {
    const record: RecordedQuery = { table, filters: [] };
    queries.push(record);

    const execute = async () => {
      const res = resolver(record);
      return {
        data: res.data ?? null,
        count: res.count === undefined ? null : res.count,
        error: res.error ?? null,
      };
    };

    const chain: Record<string, unknown> = {
      select: (...args: unknown[]) => {
        record.filters.push({ method: 'select', args });
        return chain;
      },
      eq: (...args: unknown[]) => {
        record.filters.push({ method: 'eq', args });
        return chain;
      },
      in: (...args: unknown[]) => {
        record.filters.push({ method: 'in', args });
        return chain;
      },
      or: (...args: unknown[]) => {
        record.filters.push({ method: 'or', args });
        return chain;
      },
      order: (...args: unknown[]) => {
        record.filters.push({ method: 'order', args });
        return chain;
      },
      limit: (...args: unknown[]) => {
        record.filters.push({ method: 'limit', args });
        return chain;
      },
      maybeSingle: () => execute(),
      then: (
        onFulfilled?: (value: unknown) => unknown,
        onRejected?: (reason: unknown) => unknown,
      ) => execute().then(onFulfilled, onRejected),
    };

    return chain;
  }

  const client = {
    from: (table: string) => buildChain(table),
  } as unknown as TypedSupabaseClient;

  return { client, queries };
}

function createFakeAuthClient(options: {
  readonly session?: Session | null;
  readonly sessionError?: unknown;
  readonly user?: User | null;
  readonly userError?: unknown;
}) {
  let activeCallback: ((event: AuthChangeEvent, session: Session | null) => void) | null = null;
  let subscribeCalls = 0;
  let unsubscribeCalls = 0;
  let signOutCalls = 0;
  let getUserCalls = 0;

  const authClient: AuthClientLike = {
    auth: {
      getSession: async () => ({
        data: { session: options.session ?? null },
        error: options.sessionError ?? null,
      }),
      getUser: async () => {
        getUserCalls += 1;
        return {
          data: { user: options.user ?? null },
          error: options.userError ?? null,
        };
      },
      signInWithPassword: async () => ({
        data: { user: options.user ?? null, session: options.session ?? null },
        error: null,
      }),
      signOut: async () => {
        signOutCalls += 1;
        return { error: null };
      },
      resetPasswordForEmail: async () => ({ error: null }),
      updateUser: async () => ({ error: null }),
      onAuthStateChange: (cb) => {
        subscribeCalls += 1;
        activeCallback = cb;
        return {
          data: {
            subscription: {
              unsubscribe: () => {
                unsubscribeCalls += 1;
              },
            },
          },
        };
      },
    },
  };

  return {
    authClient,
    emit: (event: AuthChangeEvent, session: Session | null) => {
      activeCallback?.(event, session);
    },
    stats: () => ({
      subscribeCalls,
      unsubscribeCalls,
      signOutCalls,
      getUserCalls,
    }),
  };
}

// ---------------------------------------------------------------------------
// 1. Canonical Sections, Role Matrix & Routing
// ---------------------------------------------------------------------------

test('defines all 14 canonical Persian sidebar sections in exact specification order', () => {
  const expectedLabels = [
    'داشبورد',
    'مقالات حقوقی',
    'وبلاگ',
    'ویدئوهای آموزشی',
    'حوزه‌های تخصصی',
    'وکلا',
    'دسته‌بندی‌ها',
    'برچسب‌ها',
    'نظرات',
    'درخواست‌های مشاوره',
    'صفحات سایت',
    'رسانه‌ها',
    'کاربران',
    'تنظیمات',
  ];

  assert.equal(ADMIN_SECTIONS.length, 14);
  assert.deepEqual(
    ADMIN_SECTIONS.map((s) => s.labelFa),
    expectedLabels,
  );
});

test('enforces role-based section access aligned with Phase 4.1 Migration 005', () => {
  assert.equal(getVisibleSectionsForRole('admin').length, 14);
  assert.equal(canRoleAccessSection('admin', 'users'), true);
  assert.equal(canRoleAccessSection('admin', 'settings'), true);
  assert.equal(canRoleAccessSection('admin', 'consultations'), true);

  assert.equal(canRoleAccessSection('editor', 'articles'), true);
  assert.equal(canRoleAccessSection('editor', 'categories'), true);
  assert.equal(canRoleAccessSection('editor', 'consultations'), false);
  assert.equal(canRoleAccessSection('editor', 'users'), false);
  assert.equal(canRoleAccessSection('editor', 'settings'), false);

  assert.equal(canRoleAccessSection('lawyer', 'consultations'), true);
  assert.equal(canRoleAccessSection('lawyer', 'articles'), true);
  assert.equal(canRoleAccessSection('lawyer', 'media'), true);
  assert.equal(canRoleAccessSection('lawyer', 'users'), false);
  assert.equal(canRoleAccessSection('lawyer', 'settings'), false);
  assert.equal(canRoleAccessSection('lawyer', 'comments'), false);

  assert.equal(canRoleAccessSection('reviewer', 'articles'), true);
  assert.equal(canRoleAccessSection('reviewer', 'comments'), true);
  assert.equal(canRoleAccessSection('reviewer', 'pages'), true);
  assert.equal(canRoleAccessSection('reviewer', 'consultations'), false);
  assert.equal(canRoleAccessSection('reviewer', 'users'), false);
  assert.equal(canRoleAccessSection('reviewer', 'settings'), false);
  assert.equal(canRoleAccessSection('reviewer', 'media'), false);
});

test('parses ?section= URL query safely and generates clean breadcrumbs', () => {
  assert.deepEqual(parseAdminSectionFromSearch(''), {
    section: 'dashboard',
    isUnknown: false,
  });
  assert.deepEqual(parseAdminSectionFromSearch('?section=consultations'), {
    section: 'consultations',
    isUnknown: false,
  });
  assert.deepEqual(parseAdminSectionFromSearch('?section=nonexistent'), {
    section: 'dashboard',
    isUnknown: true,
  });

  assert.equal(buildAdminSectionUrl('dashboard'), '/admin');
  assert.equal(buildAdminSectionUrl('articles'), '/admin?section=articles');

  assert.deepEqual(getBreadcrumbItems('dashboard'), [
    { label: 'پنل مدیریت', sectionId: 'dashboard' },
    { label: 'داشبورد', sectionId: null },
  ]);
  assert.deepEqual(getBreadcrumbItems('lawyers'), [
    { label: 'پنل مدیریت', sectionId: 'dashboard' },
    { label: 'وکلا', sectionId: null },
  ]);

  assert.equal(getRoleLabelFa('admin'), 'مدیر سامانه');
  assert.equal(getRoleLabelFa('reviewer'), 'بازبین محتوا');
});

// ---------------------------------------------------------------------------
// 2. Auth Validation & Error Mapping
// ---------------------------------------------------------------------------

test('validates Persian login, forgot-password, and password-recovery inputs', () => {
  const emptyLogin = validateLoginInput('', '');
  assert.equal(emptyLogin.isValid, false);
  assert.ok(emptyLogin.emailError);
  assert.ok(emptyLogin.passwordError);

  assert.ok(validateEmailAddress('not-an-email'));
  assert.equal(validateEmailAddress('counsel@mizanlaw.ir'), null);

  const validLogin = validateLoginInput('counsel@mizanlaw.ir', 'secure123');
  assert.equal(validLogin.isValid, true);

  assert.equal(validatePasswordUpdate('short', 'short').isValid, false);
  assert.equal(validatePasswordUpdate('StrongPass1234', 'DifferentPass1234').isValid, false);
  assert.equal(validatePasswordUpdate('StrongPass1234', 'StrongPass1234').isValid, true);
});

test('maps Supabase Auth errors to safe Persian messages and detects expired sessions', () => {
  assert.equal(isSessionExpiredError({ status: 401, message: 'JWT expired' }), true);
  assert.equal(isSessionExpiredError({ code: 'refresh_token_not_found' }), true);
  assert.equal(isSessionExpiredError({ message: 'Invalid login credentials' }), false);

  assert.match(mapAuthErrorToPersian({ status: 401, message: 'JWT expired' }), /منقضی/);
  const invalidCredsMsg = mapAuthErrorToPersian({ message: 'Invalid login credentials' });
  assert.match(invalidCredsMsg, /ایمیل یا رمز عبور نادرست/);
  assert.doesNotMatch(invalidCredsMsg, /Invalid login credentials/i);
  assert.match(mapAuthErrorToPersian({ status: 429 }), /بیش از حد مجاز/);
});

// ---------------------------------------------------------------------------
// 3. Phase 5.1 — Single Client Lifecycle, Switching & Server Session Verification
// ---------------------------------------------------------------------------

test('AdminAuthClientManager maintains one active client/listener and unsubscribes cleanly when rememberSession switches', () => {
  const created: Array<{
    remember: boolean;
    stub: ReturnType<typeof createFakeAuthClient>;
  }> = [];
  const receivedEvents: Array<{ event: AuthChangeEvent; generation: number }> = [];

  const manager = new AdminAuthClientManager<AuthClientLike>(
    (remember) => {
      const stub = createFakeAuthClient({});
      created.push({ remember, stub });
      return stub.authClient;
    },
    (event, _session, _client, generation) => {
      receivedEvents.push({ event, generation });
    },
  );

  // Initial creation (remember = true)
  const first = manager.ensureClient(true);
  assert.equal(first.switched, true);
  assert.equal(created.length, 1);
  assert.equal(created[0].stub.stats().subscribeCalls, 1);
  assert.equal(created[0].stub.stats().unsubscribeCalls, 0);

  // Re-ensuring with same remember mode reuses existing client without extra subscription
  const reused = manager.ensureClient(true);
  assert.equal(reused.switched, false);
  assert.equal(reused.client, first.client);
  assert.equal(created.length, 1);
  assert.equal(created[0].stub.stats().subscribeCalls, 1);

  // Switching to remember = false tears down old listener and subscribes new client
  const second = manager.ensureClient(false);
  assert.equal(second.switched, true);
  assert.notEqual(second.client, first.client);
  assert.equal(created.length, 2);
  assert.equal(created[0].stub.stats().unsubscribeCalls, 1);
  assert.equal(created[1].stub.stats().subscribeCalls, 1);
  assert.equal(created[1].stub.stats().unsubscribeCalls, 0);

  // Stale callback firing from old client MUST be ignored by generation guard
  created[0].stub.emit('SIGNED_IN', null);
  assert.equal(receivedEvents.length, 0);

  // Active client events ARE delivered cleanly
  created[1].stub.emit('SIGNED_OUT', null);
  assert.deepEqual(receivedEvents, [{ event: 'SIGNED_OUT', generation: second.generation }]);

  // Dispose unsubscribes active listener and ignores subsequent events
  manager.dispose();
  assert.equal(created[1].stub.stats().unsubscribeCalls, 1);
  created[1].stub.emit('TOKEN_REFRESHED', null);
  assert.equal(receivedEvents.length, 1);
});

test('verifyServerAuthenticatedUser validates session via getUser() and rejects stale/revoked/mismatched sessions', async () => {
  const validUser = { id: 'user-1', email: 'admin@mizanlaw.ir' } as User;
  const validSession = { user: validUser, access_token: 'tok' } as Session;

  // 1. Valid session + matching getUser()
  const okStub = createFakeAuthClient({ session: validSession, user: validUser });
  const okRes = await verifyServerAuthenticatedUser(okStub.authClient);
  assert.equal(okRes.status, 'valid');
  assert.equal(okStub.stats().getUserCalls, 1);
  assert.equal(okStub.stats().signOutCalls, 0);

  // 2. No local session -> does not hit getUser()
  const noneStub = createFakeAuthClient({ session: null });
  const noneRes = await verifyServerAuthenticatedUser(noneStub.authClient);
  assert.equal(noneRes.status, 'none');
  assert.equal(noneStub.stats().getUserCalls, 0);

  // 3. Cached session exists, but server getUser() rejects with 401 -> forces signOut
  const expiredStub = createFakeAuthClient({
    session: validSession,
    userError: { status: 401, message: 'JWT expired' },
  });
  const expiredRes = await verifyServerAuthenticatedUser(expiredStub.authClient);
  assert.equal(expiredRes.status, 'invalid');
  assert.equal(expiredRes.expired, true);
  assert.equal(expiredStub.stats().signOutCalls, 1);

  // 4. Cached session user ID mismatches server getUser() -> forces signOut
  const mismatchStub = createFakeAuthClient({
    session: validSession,
    user: { id: 'different-user', email: 'other@mizanlaw.ir' } as User,
  });
  const mismatchRes = await verifyServerAuthenticatedUser(mismatchStub.authClient);
  assert.equal(mismatchRes.status, 'invalid');
  assert.equal(mismatchStub.stats().signOutCalls, 1);

  // 5. Network failure on getSession() -> cleans up & rejects
  const networkStub = createFakeAuthClient({
    sessionError: { message: 'Failed to fetch' },
  });
  const networkRes = await verifyServerAuthenticatedUser(networkStub.authClient);
  assert.equal(networkRes.status, 'invalid');
  assert.equal(networkStub.stats().signOutCalls, 1);
});

// ---------------------------------------------------------------------------
// 4. Phase 5.1 — Schema-Accurate Role & Lawyer Ownership Data Scoping
// ---------------------------------------------------------------------------

test('fetchAdminProfile resolves linked lawyers.id via lawyers.profile_id only for active lawyer role', async () => {
  const { client, queries } = createFakeSupabaseClient((q) => {
    if (q.table === 'profiles') {
      return {
        data: {
          id: 'prof-lawyer-1',
          full_name: 'وکیل تست',
          email: 'lawyer@mizanlaw.ir',
          role: 'lawyer',
          is_active: true,
          avatar_url: null,
        },
      };
    }
    if (q.table === 'lawyers') {
      return { data: { id: 'lawyer-row-99' } };
    }
    return { data: null };
  });

  const profile = await fetchAdminProfile(client, 'prof-lawyer-1');
  assert.ok(profile);
  assert.equal(profile.lawyerId, 'lawyer-row-99');

  const lawyerQuery = queries.find((q) => q.table === 'lawyers');
  assert.ok(lawyerQuery, 'Expected lookup in public.lawyers');
  assert.ok(
    lawyerQuery.filters.some(
      (f) => f.method === 'eq' && f.args[0] === 'profile_id' && f.args[1] === 'prof-lawyer-1',
    ),
  );
});

test('lawyer dashboard & section queries enforce exact schema ownership and assigned_lawyer_id scoping', async () => {
  const lawyerProfile: AdminUserProfile = {
    id: 'prof-lawyer-1',
    fullName: 'دکتر مریم کریمی',
    email: 'karimi@mizanlaw.ir',
    role: 'lawyer',
    isActive: true,
    avatarUrl: null,
    lawyerId: 'lawyer-row-99',
  };

  assert.equal(
    buildLawyerOwnershipFilter('prof-lawyer-1', 'lawyer-row-99', 'author_lawyer_id'),
    'created_by.eq.prof-lawyer-1,author_lawyer_id.eq.lawyer-row-99',
  );
  assert.equal(
    buildLawyerOwnershipFilter('prof-lawyer-1', 'lawyer-row-99', 'presenter_lawyer_id'),
    'created_by.eq.prof-lawyer-1,presenter_lawyer_id.eq.lawyer-row-99',
  );
  assert.equal(
    buildLawyerMediaScopeFilter('prof-lawyer-1'),
    'and(bucket_id.eq.public-media,visibility.eq.public),and(bucket_id.eq.private-documents,uploaded_by.eq.prof-lawyer-1)',
  );

  const { client, queries } = createFakeSupabaseClient((q) => {
    if (q.table === 'consultation_requests') {
      return { count: 2, data: [] };
    }
    return { count: 1, data: [] };
  });

  const overview = await fetchDashboardOverview(client, lawyerProfile);
  assert.deepEqual(overview.consultationRequests, { status: 'ok', value: 2 });
  assert.deepEqual(overview.practiceAreas, { status: 'ok', value: 1 });
  assert.deepEqual(overview.lawyers, { status: 'ok', value: 1 });
  assert.equal(overview.categories.status, 'restricted');
  assert.equal(overview.tags.status, 'restricted');

  // Must NEVER query pages, categories, tags, or activity_logs for lawyer
  assert.equal(queries.some((q) => q.table === 'pages'), false);
  assert.equal(queries.some((q) => q.table === 'categories'), false);
  assert.equal(queries.some((q) => q.table === 'tags'), false);
  assert.equal(queries.some((q) => q.table === 'activity_logs'), false);

  // Lawyers overview query MUST filter by profile_id
  const lawyersOverviewQuery = queries.find((q) => q.table === 'lawyers');
  assert.ok(
    lawyersOverviewQuery?.filters.some(
      (f) => f.method === 'eq' && f.args[0] === 'profile_id' && f.args[1] === 'prof-lawyer-1',
    ),
  );

  // Every consultation_requests query MUST filter by assigned_lawyer_id = lawyer-row-99
  const consultationQueries = queries.filter((q) => q.table === 'consultation_requests');
  assert.ok(consultationQueries.length >= 2);
  for (const cq of consultationQueries) {
    assert.ok(
      cq.filters.some(
        (f) => f.method === 'eq' && f.args[0] === 'assigned_lawyer_id' && f.args[1] === 'lawyer-row-99',
      ),
    );
  }

  // Every legal_articles query MUST include exact lawyer ownership OR filter
  const articleQueries = queries.filter((q) => q.table === 'legal_articles');
  assert.ok(articleQueries.length >= 3);
  for (const aq of articleQueries) {
    assert.ok(
      aq.filters.some(
        (f) =>
          f.method === 'or' &&
          f.args[0] === 'created_by.eq.prof-lawyer-1,author_lawyer_id.eq.lawyer-row-99',
      ),
    );
  }

  // Lawyers section preview MUST filter by profile_id
  const lawyersPreview = await fetchSectionPreview(client, 'lawyers', lawyerProfile);
  assert.equal(lawyersPreview.totalCount.status, 'ok');
  const lawyersSectionQuery = queries.find((q) => q.table === 'lawyers');
  assert.ok(
    lawyersSectionQuery?.filters.some(
      (f) => f.method === 'eq' && f.args[0] === 'profile_id' && f.args[1] === 'prof-lawyer-1',
    ),
  );
});

test('lawyer without linked lawyers record never runs unfiltered consultation query and shows restricted state (not 0)', async () => {
  const unlinkedLawyer: AdminUserProfile = {
    id: 'prof-lawyer-unlinked',
    fullName: 'وکیل جدید',
    email: 'new-lawyer@mizanlaw.ir',
    role: 'lawyer',
    isActive: true,
    avatarUrl: null,
    lawyerId: null,
  };

  const { client, queries } = createFakeSupabaseClient(() => ({ count: 0, data: [] }));
  const overview = await fetchDashboardOverview(client, unlinkedLawyer);

  assert.equal(overview.consultationRequests.status, 'restricted');
  assert.equal(queries.some((q) => q.table === 'consultation_requests'), false);

  const preview = await fetchSectionPreview(client, 'consultations', unlinkedLawyer);
  assert.equal(preview.totalCount.status, 'restricted');
  assert.equal(queries.some((q) => q.table === 'consultation_requests'), false);
});

test('reviewer role restricts draft metric without faking 0 and filters content to in_review/published', async () => {
  const reviewerProfile: AdminUserProfile = {
    id: 'prof-rev-1',
    fullName: 'بازبین حقوقی',
    email: 'reviewer@mizanlaw.ir',
    role: 'reviewer',
    isActive: true,
    avatarUrl: null,
    lawyerId: null,
  };

  const { client, queries } = createFakeSupabaseClient(() => ({ count: 3, data: [] }));
  const overview = await fetchDashboardOverview(client, reviewerProfile);

  assert.equal(overview.draftArticles.status, 'restricted');
  assert.equal(overview.consultationRequests.status, 'restricted');
  assert.equal(overview.categories.status, 'restricted');
  assert.equal(overview.tags.status, 'restricted');
  assert.deepEqual(overview.practiceAreas, { status: 'ok', value: 3 });
  assert.deepEqual(overview.lawyers, { status: 'ok', value: 3 });
  assert.equal(queries.some((q) => q.table === 'consultation_requests'), false);
  assert.equal(queries.some((q) => q.table === 'activity_logs'), false);

  // Reviewer blog_posts, practice_areas, and lawyers queries must restrict statuses to in_review & published
  for (const tableName of ['blog_posts', 'practice_areas', 'lawyers']) {
    const scopedQuery = queries.find(
      (q) =>
        q.table === tableName &&
        q.filters.some((f) => f.method === 'in' && f.args[0] === 'status'),
    );
    assert.ok(scopedQuery, `Expected status filter on ${tableName} for reviewer`);
  }

  // Unauthorized section throws BEFORE issuing any DB query
  const queriesBefore = queries.length;
  await assert.rejects(
    () => fetchSectionPreview(client, 'consultations', reviewerProfile),
    /FORBIDDEN_SECTION_ACCESS/,
  );
  assert.equal(queries.length, queriesBefore);
});

// ---------------------------------------------------------------------------
// 5. Phase 5.1 — Metric Accuracy (Errors / Denials / Null Count Never Become 0)
// ---------------------------------------------------------------------------

test('resolveCountMetric & combineCountMetrics never turn errors, denials, or null counts into 0', () => {
  assert.deepEqual(resolveCountMetric({ count: 0, error: null }), {
    status: 'ok',
    value: 0,
  });
  assert.equal(resolveCountMetric({ count: null, error: null }).status, 'unknown');
  assert.equal(
    resolveCountMetric({
      count: null,
      error: { code: '42501', message: 'permission denied for table' },
    }).status,
    'restricted',
  );
  assert.equal(
    resolveCountMetric({
      count: null,
      error: { message: 'Failed to fetch' },
    }).status,
    'error',
  );
  assert.throws(
    () =>
      resolveCountMetric({
        count: null,
        error: { status: 401, message: 'JWT expired' },
      }),
    AdminSessionExpiredError,
  );

  // Combining metrics preserves errors/unknown instead of dropping them into a partial sum
  assert.equal(
    combineCountMetrics([
      { status: 'ok', value: 4 },
      { status: 'error', message: 'خطای شبکه' },
    ]).status,
    'error',
  );
  assert.equal(
    combineCountMetrics([
      { status: 'ok', value: 4 },
      { status: 'unknown', reason: 'نامشخص' },
    ]).status,
    'unknown',
  );
  assert.deepEqual(
    combineCountMetrics([
      { status: 'ok', value: 2 },
      { status: 'ok', value: 3 },
    ]),
    { status: 'ok', value: 5 },
  );
});

test('fetchDashboardOverview surfaces query errors on affected metrics and activitiesError instead of showing 0', async () => {
  const adminProfile: AdminUserProfile = {
    id: 'prof-admin-1',
    fullName: 'مدیر موسسه',
    email: 'admin@mizanlaw.ir',
    role: 'admin',
    isActive: true,
    avatarUrl: null,
    lawyerId: null,
  };

  const { client } = createFakeSupabaseClient((q) => {
    if (q.table === 'blog_posts') {
      return { count: null, error: { message: 'Failed to fetch' } };
    }
    if (q.table === 'educational_videos') {
      return { count: null, error: null };
    }
    if (q.table === 'activity_logs') {
      return { data: null, error: { code: '42501', message: 'permission denied' } };
    }
    return { count: 0, data: [] };
  });

  const overview = await fetchDashboardOverview(client, adminProfile);

  // Genuine empty query -> ok: 0
  assert.deepEqual(overview.publishedArticles, { status: 'ok', value: 0 });
  // Network error -> status: 'error' (NOT 0!)
  assert.equal(overview.blogPosts.status, 'error');
  // Missing count header -> status: 'unknown' (NOT 0!)
  assert.equal(overview.publishedVideos.status, 'unknown');
  // Failed pendingReviews sub-query (blog_posts) -> status: 'error' (NOT 0!)
  assert.equal(overview.pendingReviews.status, 'error');
  // Activity query failure surfaced explicitly
  assert.ok(overview.activitiesError);
  assert.equal(overview.hasPartialErrors, true);
});

test('fetchDashboardOverview sets hasPartialErrors=true when ONLY newConsultationRequests query fails while all other queries succeed', async () => {
  const adminProfile: AdminUserProfile = {
    id: 'prof-admin-1',
    fullName: 'مدیر موسسه',
    email: 'admin@mizanlaw.ir',
    role: 'admin',
    isActive: true,
    avatarUrl: null,
    lawyerId: null,
  };

  const { client } = createFakeSupabaseClient((q) => {
    const isNewConsultationsQuery =
      q.table === 'consultation_requests' &&
      q.filters.some((f) => f.method === 'eq' && f.args[0] === 'status' && f.args[1] === 'new');

    if (isNewConsultationsQuery) {
      return { count: null, error: { message: 'Failed to fetch' } };
    }
    if (q.table === 'consultation_requests') {
      return { count: 5, data: [] };
    }
    if (q.table === 'activity_logs') {
      return { data: [], error: null };
    }
    return { count: 2, data: [] };
  });

  const overview = await fetchDashboardOverview(client, adminProfile);

  assert.deepEqual(overview.publishedArticles, { status: 'ok', value: 2 });
  assert.deepEqual(overview.practiceAreas, { status: 'ok', value: 2 });
  assert.deepEqual(overview.lawyers, { status: 'ok', value: 2 });
  assert.deepEqual(overview.categories, { status: 'ok', value: 2 });
  assert.deepEqual(overview.tags, { status: 'ok', value: 2 });
  assert.deepEqual(overview.consultationRequests, { status: 'ok', value: 5 });
  assert.equal(overview.newConsultationRequests.status, 'error');
  assert.equal(overview.activitiesError, null);
  assert.equal(overview.hasPartialErrors, true);
});

// ---------------------------------------------------------------------------
// 6. Static Security Boundary Checks
// ---------------------------------------------------------------------------

test('enforces static security boundary: no server client or secret key in /admin bundle and strict noIndex', () => {
  const adminDir = path.resolve(process.cwd(), 'src/admin');
  const adminPagePath = path.resolve(process.cwd(), 'src/pages/admin/index.astro');

  function collectFiles(dir: string): string[] {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    const files: string[] = [];
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        files.push(...collectFiles(fullPath));
      } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.test.ts')) {
        files.push(fullPath);
      }
    }
    return files;
  }

  const adminSourceFiles = collectFiles(adminDir);
  assert.ok(adminSourceFiles.length >= 9, 'Expected modular admin source files');

  for (const filePath of adminSourceFiles) {
    const content = fs.readFileSync(filePath, 'utf8');
    assert.doesNotMatch(
      content,
      /supabase\/server|SUPABASE_SECRET_KEY|service_role|signUp\(/,
      `Forbidden secret/server/public-signup reference in ${filePath}`,
    );
  }

  const astroEntry = fs.readFileSync(adminPagePath, 'utf8');
  assert.match(astroEntry, /noIndex=\{true\}/);
  assert.match(astroEntry, /client:only="react"/);
});
