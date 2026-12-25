import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  evaluateCooldown,
  parseCooldownSeconds,
  resolveDeployHookConfig,
} from './deployHook';
import { handlePublishRequest, type PublishHandlerDeps } from './publishHandler';
import {
  buildPublicMediaUrl,
  filterPublicProductionRows,
  isMissingSupabaseSchemaError,
  shouldAllowDemoFallback,
  shouldFallbackOnMissingSchema,
} from '../repositories/publicContentUtils';
import { extractArticleToc, extractTiptapToc } from '../contentUtils';
import type { TiptapDoc } from '../richText';
import { resolvePublishEndpoints, triggerSiteRebuild } from '../../admin/publishClient';

const SAMPLE_UUID = '11111111-2222-4333-8444-555555555555';
const VERCEL_HOOK = 'https://api.vercel.com/v1/integrations/deploy/prj_test123/secretToken';
const NETLIFY_HOOK = 'https://api.netlify.com/build_hooks/65a1b2c3d4e5f60708090a0b';

/* ==================== 1. Public Content Repository ==================== */

test('shouldAllowDemoFallback enforces fail-closed production & explicit ALLOW_DEMO_FALLBACK opt-in', () => {
  assert.equal(shouldAllowDemoFallback({}), false);
  assert.equal(shouldAllowDemoFallback({ ALLOW_DEMO_FALLBACK: 'true' }), true);
  assert.equal(
    shouldAllowDemoFallback({ NODE_ENV: 'production', ALLOW_DEMO_FALLBACK: 'true' }),
    false,
  );
  assert.equal(
    shouldAllowDemoFallback({ PROD: 'true', ALLOW_DEMO_FALLBACK: 'true' }),
    false,
  );
  assert.equal(
    shouldAllowDemoFallback({ STRICT_SUPABASE_BUILD: 'true', ALLOW_DEMO_FALLBACK: 'true' }),
    false,
  );
  assert.equal(
    shouldAllowDemoFallback({
      PUBLIC_SUPABASE_URL: 'https://demo.supabase.co',
      PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_valid_key_123456',
      ALLOW_DEMO_FALLBACK: 'true',
    }),
    false,
  );
});

test('shouldAllowDemoFallback returns false for production and strict builds without creds', () => {
  assert.equal(shouldAllowDemoFallback({ NODE_ENV: 'production' }), false);
  assert.equal(shouldAllowDemoFallback({ PROD: 'true' }), false);
  assert.equal(shouldAllowDemoFallback({ STRICT_SUPABASE_BUILD: 'true' }), false);
  assert.equal(shouldAllowDemoFallback({ STRICT_SUPABASE_BUILD: 'TRUE' }), false);
});

test('isMissingSupabaseSchemaError detects uninitialized schema (PGRST205/42P01) while ignoring auth/network errors', () => {
  assert.equal(
    isMissingSupabaseSchemaError({
      code: 'PGRST205',
      message: "Could not find the table 'public.public_practice_areas' in the schema cache",
    }),
    true,
  );
  assert.equal(
    isMissingSupabaseSchemaError(
      new Error(
        "Failed to fetch published public content from Supabase: Could not find the table 'public.public_practice_areas' in the schema cache",
      ),
    ),
    true,
  );
  assert.equal(isMissingSupabaseSchemaError(new Error('Invalid API key')), false);
  assert.equal(isMissingSupabaseSchemaError(new Error('Failed to fetch')), false);

  assert.equal(shouldFallbackOnMissingSchema({}), false);
  assert.equal(shouldFallbackOnMissingSchema({ ALLOW_DEMO_FALLBACK: 'true' }), true);
  assert.equal(
    shouldFallbackOnMissingSchema({ NODE_ENV: 'production', ALLOW_DEMO_FALLBACK: 'true' }),
    false,
  );
  assert.equal(
    shouldFallbackOnMissingSchema({ PROD: 'true', ALLOW_DEMO_FALLBACK: 'true' }),
    false,
  );
  assert.equal(
    shouldFallbackOnMissingSchema({ STRICT_SUPABASE_BUILD: 'true', ALLOW_DEMO_FALLBACK: 'true' }),
    false,
  );
});

test('filterPublicProductionRows removes demo rows in production and default builds', () => {
  const rows = [
    { id: '1', is_demo: false },
    { id: '2', is_demo: true },
  ];
  assert.deepEqual(
    filterPublicProductionRows(rows, { NODE_ENV: 'production' }).map((r) => r.id),
    ['1'],
  );
  assert.deepEqual(
    filterPublicProductionRows(rows, {
      NODE_ENV: 'production',
      ALLOW_DEMO_IN_STAGING: 'true',
    }).map((r) => r.id),
    ['1'],
  );
  assert.deepEqual(
    filterPublicProductionRows(rows, {
      NODE_ENV: 'development',
      ALLOW_DEMO_IN_STAGING: 'true',
    }).map((r) => r.id),
    ['1', '2'],
  );
});

test('buildPublicMediaUrl constructs canonical public-media storage URLs', () => {
  assert.equal(
    buildPublicMediaUrl('https://proj.supabase.co/', '/covers/article-1.webp'),
    'https://proj.supabase.co/storage/v1/object/public/public-media/covers/article-1.webp',
  );
});

test('extractTiptapToc & extractArticleToc extract H2/H3 anchors matching TiptapJsonRenderer', () => {
  const doc: TiptapDoc = {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'مبانی قانونی قرارداد' }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'متن توضیحی' }] },
      { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 'شرط داوری' }] },
    ],
  };
  const toc = extractTiptapToc(doc);
  assert.equal(toc.length, 2);
  assert.equal(toc[0]?.id, 'sec-مبانی-قانونی-قرارداد');
  assert.equal(toc[0]?.level, 2);
  assert.equal(toc[1]?.id, 'sec-شرط-داوری');
  assert.equal(toc[1]?.level, 3);

  const viaArticleToc = extractArticleToc([], doc);
  assert.deepEqual(viaArticleToc, toc);
});

/* ==================== 2. Provider-Agnostic Deploy Hook Resolver ==================== */

test('resolveDeployHookConfig supports DEPLOY_BUILD_HOOK_URL > VERCEL_DEPLOY_HOOK_URL > NETLIFY_BUILD_HOOK', () => {
  const genericWins = resolveDeployHookConfig({
    DEPLOY_BUILD_HOOK_URL: VERCEL_HOOK,
    NETLIFY_BUILD_HOOK: NETLIFY_HOOK,
  });
  assert.equal(genericWins.configured, true);
  assert.equal(genericWins.valid, true);
  assert.equal(genericWins.provider, 'vercel');
  assert.equal(genericWins.envVarUsed, 'DEPLOY_BUILD_HOOK_URL');

  const vercelFallback = resolveDeployHookConfig({
    VERCEL_DEPLOY_HOOK_URL: VERCEL_HOOK,
  });
  assert.equal(vercelFallback.valid, true);
  assert.equal(vercelFallback.provider, 'vercel');
  assert.equal(vercelFallback.envVarUsed, 'VERCEL_DEPLOY_HOOK_URL');

  const netlifyFallback = resolveDeployHookConfig({
    NETLIFY_BUILD_HOOK: NETLIFY_HOOK,
  });
  assert.equal(netlifyFallback.valid, true);
  assert.equal(netlifyFallback.provider, 'netlify');
  assert.equal(netlifyFallback.envVarUsed, 'NETLIFY_BUILD_HOOK');
});

test('resolveDeployHookConfig blocks HTTP, private/metadata IPs, localhost, credentials, and unknown hosts', () => {
  const unsafeUrls = [
    'http://api.vercel.com/v1/integrations/deploy/abc/def',
    'https://localhost/hook',
    'https://127.0.0.1/hook',
    'https://169.254.169.254/latest/meta-data/',
    'https://10.0.0.5/hook',
    'https://192.168.1.10/hook',
    'https://[::1]/hook',
    'https://user:pass@api.vercel.com/hook',
    'https://evil.example.com/exfiltrate',
  ];

  for (const url of unsafeUrls) {
    const res = resolveDeployHookConfig({ DEPLOY_BUILD_HOOK_URL: url });
    assert.equal(res.valid, false, `Expected URL to be rejected: ${url}`);
    assert.equal(res.url, null);
  }

  const customAllowed = resolveDeployHookConfig({
    DEPLOY_BUILD_HOOK_URL: 'https://hooks.ci.example.ir/rebuild/123',
    DEPLOY_HOOK_ALLOWED_HOSTS: 'hooks.ci.example.ir',
  });
  assert.equal(customAllowed.valid, true);
  assert.equal(customAllowed.provider, 'custom');
});

test('evaluateCooldown & parseCooldownSeconds prevent rapid duplicate builds', () => {
  assert.equal(parseCooldownSeconds({}), 45);
  assert.equal(parseCooldownSeconds({ PUBLISH_COOLDOWN_SECONDS: '1' }), 5);
  assert.equal(parseCooldownSeconds({ PUBLISH_COOLDOWN_SECONDS: '99999' }), 3600);

  const now = Date.parse('2026-12-05T10:00:30.000Z');
  const blocked = evaluateCooldown('2026-12-05T10:00:00.000Z', 45, now);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSeconds, 15);

  const allowed = evaluateCooldown('2026-12-05T09:59:00.000Z', 45, now);
  assert.equal(allowed.allowed, true);
  assert.equal(allowed.retryAfterSeconds, 0);
});

/* ==================== 3. Protected Publish Handler Security ==================== */

function makeRequest(
  method: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Request {
  return new Request('https://mizan-law.ir/api/publish-content', {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

function makeBaseDeps(overrides: Partial<PublishHandlerDeps> = {}): PublishHandlerDeps {
  return {
    env: {
      PUBLIC_SITE_URL: 'https://mizan-law.ir',
      DEPLOY_BUILD_HOOK_URL: VERCEL_HOOK,
      PUBLISH_COOLDOWN_SECONDS: '45',
    },
    now: () => Date.parse('2026-12-05T12:00:00.000Z'),
    verifyBearerUser: async (token) => (token === 'valid-jwt' ? { userId: 'admin-1' } : null),
    getActorProfile: async (userId) => ({ userId, role: 'admin', isActive: true }),
    updateEntityStatus: async () => {},
    claimPublishCooldown: async () => ({ allowed: true, retryAfterSeconds: 0 }),
    completePublishCooldown: async () => {},
    recordAuditLog: async () => {},
    fetchImpl: async () => new Response(JSON.stringify({ ok: true }), { status: 201 }),
    ...overrides,
  };
}

test('handlePublishRequest enforces POST, Bearer auth, active admin role, and rejects draft action', async () => {
  const getRes = await handlePublishRequest(makeRequest('GET'), makeBaseDeps());
  assert.equal(getRes.status, 405);

  const noAuthRes = await handlePublishRequest(
    makeRequest('POST', { action: 'rebuild_only' }),
    makeBaseDeps(),
  );
  assert.equal(noAuthRes.status, 401);

  const badJwtRes = await handlePublishRequest(
    makeRequest('POST', { action: 'rebuild_only' }, { Authorization: 'Bearer invalid-jwt' }),
    makeBaseDeps(),
  );
  assert.equal(badJwtRes.status, 401);

  // Non-admin roles must receive 403
  for (const role of ['editor', 'lawyer', 'reviewer'] as const) {
    const res = await handlePublishRequest(
      makeRequest('POST', { action: 'rebuild_only' }, { Authorization: 'Bearer valid-jwt' }),
      makeBaseDeps({
        getActorProfile: async (userId) => ({ userId, role, isActive: true }),
      }),
    );
    assert.equal(res.status, 403, `Role ${role} must be denied`);
  }

  // Inactive admin must receive 403
  const inactiveRes = await handlePublishRequest(
    makeRequest('POST', { action: 'rebuild_only' }, { Authorization: 'Bearer valid-jwt' }),
    makeBaseDeps({
      getActorProfile: async (userId) => ({ userId, role: 'admin', isActive: false }),
    }),
  );
  assert.equal(inactiveRes.status, 403);

  // Draft saves must NEVER trigger rebuild (400)
  const draftRes = await handlePublishRequest(
    makeRequest(
      'POST',
      { action: 'draft', entityType: 'legal_articles', entityId: SAMPLE_UUID },
      { Authorization: 'Bearer valid-jwt' },
    ),
    makeBaseDeps(),
  );
  assert.equal(draftRes.status, 400);
});

test('handlePublishRequest triggers Vercel & Netlify hooks for active admin without leaking hook URL', async () => {
  const calledUrls: string[] = [];
  const auditEvents: string[] = [];
  let cooldownCommitted = false;

  // Test Vercel trigger
  const vercelRes = await handlePublishRequest(
    makeRequest(
      'POST',
      { action: 'publish', entityType: 'legal_articles', entityId: SAMPLE_UUID },
      { Authorization: 'Bearer valid-jwt', Origin: 'https://mizan-law.ir' },
    ),
    makeBaseDeps({
      env: {
        PUBLIC_SITE_URL: 'https://mizan-law.ir',
        VERCEL_DEPLOY_HOOK_URL: VERCEL_HOOK,
      },
      fetchImpl: async (input) => {
        calledUrls.push(String(input));
        return new Response('{}', { status: 201 });
      },
      completePublishCooldown: async (_claimToken, succeeded) => {
        cooldownCommitted = succeeded;
      },
      recordAuditLog: async (entry) => {
        auditEvents.push(entry.action);
      },
    }),
  );

  assert.equal(vercelRes.status, 200);
  assert.equal(vercelRes.headers.get('Access-Control-Allow-Origin'), 'https://mizan-law.ir');
  const vercelText = await vercelRes.text();
  assert.equal(vercelText.includes('secretToken'), false, 'Response must NEVER leak hook URL/token');
  const vercelJson = JSON.parse(vercelText);
  assert.equal(vercelJson.ok, true);
  assert.equal(vercelJson.triggered, true);
  assert.equal(vercelJson.provider, 'vercel');
  assert.equal(calledUrls[0], VERCEL_HOOK);
  assert.equal(cooldownCommitted, true);
  assert.equal(auditEvents[0], 'publish_triggered_vercel');

  // Test Netlify trigger
  const netlifyRes = await handlePublishRequest(
    makeRequest('POST', { action: 'rebuild_only' }, { Authorization: 'Bearer valid-jwt' }),
    makeBaseDeps({
      env: { NETLIFY_BUILD_HOOK: NETLIFY_HOOK },
      fetchImpl: async (input) => {
        calledUrls.push(String(input));
        return new Response('{}', { status: 200 });
      },
    }),
  );
  const netlifyJson = await netlifyRes.json();
  assert.equal(netlifyRes.status, 200);
  assert.equal(netlifyJson.triggered, true);
  assert.equal(netlifyJson.provider, 'netlify');
  assert.equal(calledUrls[1], NETLIFY_HOOK);
});

test('handlePublishRequest debounces rapid duplicate builds within cooldown window', async () => {
  let fetchCalled = false;
  const res = await handlePublishRequest(
    makeRequest('POST', { action: 'rebuild_only' }, { Authorization: 'Bearer valid-jwt' }),
    makeBaseDeps({
      now: () => Date.parse('2026-12-05T12:00:20.000Z'),
      claimPublishCooldown: async () => ({ allowed: false, retryAfterSeconds: 25 }),
      fetchImpl: async () => {
        fetchCalled = true;
        return new Response('{}', { status: 200 });
      },
    }),
  );
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.triggered, false);
  assert.equal(body.debounced, true);
  assert.equal(body.retryAfterSeconds, 25);
  assert.equal(fetchCalled, false);
});



test('handlePublishRequest fails closed when the atomic rebuild cooldown is unavailable', async () => {
  let fetchCalled = false;
  const response = await handlePublishRequest(
    makeRequest('POST', { action: 'rebuild_only' }, { Authorization: 'Bearer valid-jwt' }),
    makeBaseDeps({
      claimPublishCooldown: async () => {
        throw new Error('database unavailable');
      },
      fetchImpl: async () => {
        fetchCalled = true;
        return new Response('{}', { status: 201 });
      },
    }),
  );
  const body = await response.json();
  assert.equal(response.status, 503);
  assert.equal(body.code, 'PUBLISH_COOLDOWN_UNAVAILABLE');
  assert.equal(fetchCalled, false);
});

test('handlePublishRequest releases a rebuild claim after a failed outbound hook request', async () => {
  let completedWith: boolean | null = null;
  const response = await handlePublishRequest(
    makeRequest('POST', { action: 'rebuild_only' }, { Authorization: 'Bearer valid-jwt' }),
    makeBaseDeps({
      completePublishCooldown: async (_claimToken, succeeded) => {
        completedWith = succeeded;
      },
      fetchImpl: async () => {
        throw new TypeError('fetch failed');
      },
    }),
  );
  assert.equal(response.status, 502);
  assert.equal(completedWith, false);
});

test('handlePublishRequest commits the successful cooldown after the hook accepts the request', async () => {
  let completedWith: boolean | null = null;
  const response = await handlePublishRequest(
    makeRequest('POST', { action: 'rebuild_only' }, { Authorization: 'Bearer valid-jwt' }),
    makeBaseDeps({
      completePublishCooldown: async (_claimToken, succeeded) => {
        completedWith = succeeded;
      },
      fetchImpl: async () => new Response('{}', { status: 201 }),
    }),
  );
  assert.equal(response.status, 200);
  assert.equal(completedWith, true);
});

test('handlePublishRequest never emits wildcard CORS for untrusted origins', async () => {
  const res = await handlePublishRequest(
    makeRequest('OPTIONS', undefined, { Origin: 'https://attacker.example' }),
    makeBaseDeps(),
  );
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), null);
});

/* ==================== 4. Auto-Detecting Admin Client ==================== */

test('triggerSiteRebuild auto-falls back from /api/publish-content (Vercel) to /.netlify/functions/publish-content (Netlify)', async () => {
  assert.deepEqual(resolvePublishEndpoints(), [
    '/api/publish-content',
    '/.netlify/functions/publish-content',
  ]);
  assert.deepEqual(resolvePublishEndpoints('/custom/publish'), ['/custom/publish']);

  const attempted: string[] = [];
  const fakeClient = {
    auth: {
      getSession: async () => ({
        data: { session: { access_token: 'admin-token' } },
        error: null,
      }),
    },
  } as unknown as Parameters<typeof triggerSiteRebuild>[0];

  const result = await triggerSiteRebuild(
    fakeClient,
    { action: 'rebuild_only' },
    async (input) => {
      const url = String(input);
      attempted.push(url);
      if (url === '/api/publish-content') {
        return new Response('Not Found', { status: 404 });
      }
      return new Response(
        JSON.stringify({
          ok: true,
          triggered: true,
          debounced: false,
          hookConfigured: true,
          provider: 'netlify',
          message: 'بازسازی در Netlify آغاز شد.',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    },
  );

  assert.deepEqual(attempted, ['/api/publish-content', '/.netlify/functions/publish-content']);
  assert.equal(result.ok, true);
  assert.equal(result.triggered, true);
  assert.equal(result.provider, 'netlify');
});

/* ==================== 5. Static Secret Boundary Check ==================== */

function collectFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(fullPath));
    } else if (/\.(ts|tsx|astro|js|mjs)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

test('browser & public repository files never reference server-only secret keys or deploy hook env vars', () => {
  const root = process.cwd();
  const clientDirs = [
    path.join(root, 'src/admin'),
    path.join(root, 'src/pages'),
    path.join(root, 'src/lib/repositories'),
  ];

  const forbidden = [
    'SUPABASE_SECRET_KEY',
    'DEPLOY_BUILD_HOOK_URL',
    'VERCEL_DEPLOY_HOOK_URL',
    'NETLIFY_BUILD_HOOK',
  ];

  for (const dir of clientDirs) {
    for (const file of collectFiles(dir)) {
      if (file.endsWith('.test.ts')) continue;
      const content = fs.readFileSync(file, 'utf8');
      for (const token of forbidden) {
        assert.equal(
          content.includes(token),
          false,
          `Forbidden server-only token "${token}" found in client/public file: ${path.relative(root, file)}`,
        );
      }
    }
  }
});

test('handlePublishRequest distinguishes a network exception from an actual deploy-hook timeout without leaking the hook URL', async () => {
  const response = await handlePublishRequest(
    makeRequest(
      'POST',
      { action: 'rebuild_only' },
      { Authorization: 'Bearer valid-jwt' },
    ),
    makeBaseDeps({
      fetchImpl: async () => {
        throw new TypeError('fetch failed');
      },
    }),
  );

  const responseText = await response.text();
  const payload = JSON.parse(responseText);

  assert.equal(response.status, 502);
  assert.equal(payload.ok, false);
  assert.equal(payload.code, 'DEPLOY_HOOK_NETWORK_ERROR');
  assert.equal(payload.provider, 'vercel');
  assert.match(payload.message, /ارتباط شبکه/);
  assert.equal(responseText.includes('secretToken'), false);
});
