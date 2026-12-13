import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { evaluateReleaseReadiness } from './envAudit';
import { shouldAllowDemoFallback, shouldFallbackOnMissingSchema } from '../repositories/publicContentUtils';

const ROOT = process.cwd();

const VALID_BASE_ENV = {
  PUBLIC_SUPABASE_URL: 'https://demo-project.supabase.co',
  PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_valid_test_key_1234567890',
  SUPABASE_SECRET_KEY: 'sb_secret_valid_server_key_1234567890',
  DEPLOY_BUILD_HOOK_URL: 'https://api.vercel.com/v1/integrations/deploy/prj_test/hook123',
  PUBLIC_TURNSTILE_SITE_KEY: '0x4AAAAAA_site_key',
  TURNSTILE_SECRET_KEY: '0x4AAAAAA_secret_key',
  REQUIRE_TURNSTILE: 'true',
  CONSULTATION_RATE_LIMIT_SALT: 'a-very-strong-random-32-char-salt-value',
  TRUSTED_PROXY_PLATFORM: 'vercel',
  STRICT_SUPABASE_BUILD: 'true',
  MUX_TOKEN_ID: 'mux-token-id',
  MUX_TOKEN_SECRET: 'mux-token-secret',
  MUX_WEBHOOK_SECRET: 'whsec_test_mux',
};

test('evaluateReleaseReadiness passes clean production configuration without warnings', () => {
  const report = evaluateReleaseReadiness(
    {
      ...VALID_BASE_ENV,
      PUBLIC_SITE_URL: 'https://mizan-law.ir',
      PUBLIC_PRELAUNCH_MODE: 'false',
    },
    'production',
  );

  assert.equal(report.ready, true);
  assert.equal(report.errors.length, 0);
  assert.equal(report.warnings.length, 0);
  assert.equal(report.summary.canonicalBase, 'https://mizan-law.ir');
  assert.equal(report.summary.prelaunchMode, false);
  assert.equal(report.summary.deployHookProvider, 'vercel');
  assert.equal(report.summary.turnstileRequired, true);
  assert.equal(report.summary.muxConfigured, true);
});

test('evaluateReleaseReadiness permits Production with built-in anti-abuse controls and no third-party CAPTCHA', () => {
  const report = evaluateReleaseReadiness(
    {
      ...VALID_BASE_ENV,
      PUBLIC_SITE_URL: 'https://mizan-law.ir',
      PUBLIC_PRELAUNCH_MODE: 'false',
      PUBLIC_TURNSTILE_SITE_KEY: undefined,
      TURNSTILE_SECRET_KEY: undefined,
      REQUIRE_TURNSTILE: 'false',
    },
    'production',
  );

  assert.equal(report.ready, true);
  assert.equal(report.errors.length, 0);
  assert.equal(report.summary.turnstileRequired, false);
});

test('evaluateReleaseReadiness blocks unsafe production setups (placeholder domain, disabled strict build, weak salt, explicitly enabled Turnstile without credentials)', () => {
  const report = evaluateReleaseReadiness(
    {
      ...VALID_BASE_ENV,
      PUBLIC_SITE_URL: 'https://example-lawfirm.ir',
      STRICT_SUPABASE_BUILD: 'false',
      REQUIRE_TURNSTILE: 'true',
      PUBLIC_TURNSTILE_SITE_KEY: undefined,
      TURNSTILE_SECRET_KEY: undefined,
      CONSULTATION_RATE_LIMIT_SALT: 'short',
      PUBLIC_PRELAUNCH_MODE: 'true',
    },
    'production',
  );

  assert.equal(report.ready, false);
  const errorCodes = report.errors.map((e) => e.code);
  assert.ok(errorCodes.includes('PROD_PLACEHOLDER_DOMAIN'));
  assert.ok(errorCodes.includes('PROD_STRICT_BUILD_DISABLED'));
  assert.ok(errorCodes.includes('TURNSTILE_MISSING'));
  assert.ok(errorCodes.includes('RATE_LIMIT_SALT_WEAK'));
  assert.ok(report.warnings.some((w) => w.code === 'PROD_PRELAUNCH_STILL_ON'));
});

test('evaluateReleaseReadiness requires an explicit trusted proxy platform in production', () => {
  const missingPlatform = evaluateReleaseReadiness(
    {
      ...VALID_BASE_ENV,
      TRUSTED_PROXY_PLATFORM: undefined,
      PUBLIC_SITE_URL: 'https://mizan-law.ir',
      PUBLIC_PRELAUNCH_MODE: 'false',
    },
    'production',
  );
  assert.ok(
    missingPlatform.errors.some((item) => item.code === 'TRUSTED_PROXY_PLATFORM_INVALID'),
  );

  const invalidPlatform = evaluateReleaseReadiness(
    {
      ...VALID_BASE_ENV,
      TRUSTED_PROXY_PLATFORM: 'untrusted-proxy',
      PUBLIC_SITE_URL: 'https://mizan-law.ir',
      PUBLIC_PRELAUNCH_MODE: 'false',
    },
    'production',
  );
  assert.ok(
    invalidPlatform.errors.some((item) => item.code === 'TRUSTED_PROXY_PLATFORM_INVALID'),
  );
});

test('evaluateReleaseReadiness requires a runtime deployment marker for Netlify Production', () => {
  const netlifyWithoutMarker = evaluateReleaseReadiness(
    {
      ...VALID_BASE_ENV,
      TRUSTED_PROXY_PLATFORM: 'netlify',
      APP_DEPLOY_ENV: undefined,
      PUBLIC_SITE_URL: 'https://mizan-law.ir',
      PUBLIC_PRELAUNCH_MODE: 'false',
    },
    'production',
  );
  assert.ok(
    netlifyWithoutMarker.errors.some((item) => item.code === 'NETLIFY_APP_DEPLOY_ENV_MISSING'),
  );

  const netlifyWithMarker = evaluateReleaseReadiness(
    {
      ...VALID_BASE_ENV,
      TRUSTED_PROXY_PLATFORM: 'netlify',
      APP_DEPLOY_ENV: 'production',
      PUBLIC_SITE_URL: 'https://mizan-law.ir',
      PUBLIC_PRELAUNCH_MODE: 'false',
    },
    'production',
  );
  assert.ok(
    !netlifyWithMarker.errors.some((item) => item.code === 'NETLIFY_APP_DEPLOY_ENV_MISSING'),
  );
});

test('evaluateReleaseReadiness enforces prelaunch protection on staging and blocks secret leaks in PUBLIC_* vars', () => {
  const stagingOk = evaluateReleaseReadiness(
    {
      ...VALID_BASE_ENV,
      PUBLIC_SITE_URL: 'https://staging.mizan-law.ir',
      PUBLIC_PRELAUNCH_MODE: 'true',
    },
    'staging',
  );
  assert.equal(stagingOk.ready, true);

  const stagingIndexed = evaluateReleaseReadiness(
    {
      ...VALID_BASE_ENV,
      PUBLIC_PRELAUNCH_MODE: 'false',
    },
    'staging',
  );
  assert.equal(stagingIndexed.ready, false);
  assert.ok(stagingIndexed.errors.some((e) => e.code === 'STAGING_INDEXING_EXPOSED'));

  const leakedSecret = evaluateReleaseReadiness(
    {
      ...VALID_BASE_ENV,
      PUBLIC_SITE_URL: 'https://mizan-law.ir',
      PUBLIC_PRELAUNCH_MODE: 'false',
      PUBLIC_ACCIDENTAL_KEY: 'sb_secret_should_never_be_public',
    },
    'production',
  );
  assert.equal(leakedSecret.ready, false);
  assert.ok(leakedSecret.errors.some((e) => e.code === 'PUBLIC_SECRET_LEAK'));
});

test('Vercel (/api) and Netlify (/netlify/functions) have exact 1-to-1 parity across all 5 serverless endpoints', () => {
  const expectedFunctions = [
    'mux-create-upload.ts',
    'mux-webhook.ts',
    'publish-content.ts',
    'submit-comment.ts',
    'submit-consultation.ts',
  ].sort();

  const vercelFiles = fs
    .readdirSync(path.join(ROOT, 'api'))
    .filter((f) => f.endsWith('.ts'))
    .sort();
  const netlifyFiles = fs
    .readdirSync(path.join(ROOT, 'netlify/functions'))
    .filter((f) => f.endsWith('.ts'))
    .sort();

  assert.deepEqual(vercelFiles, expectedFunctions);
  assert.deepEqual(netlifyFiles, expectedFunctions);
});

test('vercel.json and netlify.toml both enforce /admin noindex+no-store, immutable /_astro cache, and security headers', () => {
  const vercelRaw = fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8');
  const netlifyRaw = fs.readFileSync(path.join(ROOT, 'netlify.toml'), 'utf8');

  for (const [name, content] of [
    ['vercel.json', vercelRaw],
    ['netlify.toml', netlifyRaw],
  ] as const) {
    assert.match(content, /X-Robots-Tag/, `${name} missing X-Robots-Tag`);
    assert.match(content, /noindex, nofollow/, `${name} missing noindex, nofollow`);
    assert.match(content, /no-store/, `${name} missing no-store`);
    assert.match(content, /immutable/, `${name} missing immutable cache header`);
    assert.match(content, /X-Content-Type-Options/, `${name} missing X-Content-Type-Options`);
    assert.match(content, /X-Frame-Options/, `${name} missing X-Frame-Options`);
    assert.match(content, /Referrer-Policy/, `${name} missing Referrer-Policy`);
    assert.match(content, /Permissions-Policy/, `${name} missing Permissions-Policy`);
  }
});

test('Repository hygiene: .gitignore protects .env files and all handover docs + Supabase artifacts exist', () => {
  const gitignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
  assert.match(gitignore, /\.env\*/);
  assert.match(gitignore, /!\.env\.example/);

  const requiredFiles = [
    'docs/admin-guide-fa.md',
    'docs/launch-checklist.md',
    'docs/phase-11-report.md',
    'docs/deployment-publishing.md',
    'docs/mux-video-setup.md',
    'docs/consultation-turnstile-setup.md',
    'docs/supabase-setup.md',
    'docs/rls-security.md',
    'supabase/seed.sql',
    'supabase/tests/rls_security.sql',
    'scripts/verify-release.ts',
  ];

  for (const relPath of requiredFiles) {
    assert.equal(
      fs.existsSync(path.join(ROOT, relPath)),
      true,
      `Missing required handover artifact: ${relPath}`,
    );
  }
});


test('public content fallback honors explicit Preview deployment context without weakening Production', () => {
  const vercelPreview = {
    NODE_ENV: 'production',
    PROD: 'true',
    VERCEL_ENV: 'preview',
    ALLOW_DEMO_FALLBACK: 'true',
  };
  assert.equal(shouldAllowDemoFallback(vercelPreview), true);
  assert.equal(shouldFallbackOnMissingSchema(vercelPreview), true);

  const vercelProduction = {
    ...vercelPreview,
    VERCEL_ENV: 'production',
  };
  assert.equal(shouldAllowDemoFallback(vercelProduction), false);
  assert.equal(shouldFallbackOnMissingSchema(vercelProduction), false);

  const netlifyPreview = {
    NODE_ENV: 'production',
    PROD: 'true',
    CONTEXT: 'deploy-preview',
    ALLOW_DEMO_FALLBACK: 'true',
  };
  assert.equal(shouldAllowDemoFallback(netlifyPreview), true);
  assert.equal(shouldFallbackOnMissingSchema(netlifyPreview), true);

  const netlifyProduction = {
    ...netlifyPreview,
    CONTEXT: 'production',
  };
  assert.equal(shouldAllowDemoFallback(netlifyProduction), false);
  assert.equal(shouldFallbackOnMissingSchema(netlifyProduction), false);

  const netlifyFunctionRuntimeWithoutMarker = {
    NODE_ENV: 'production',
    PROD: 'true',
    SITE_ID: 'netlify-site-id',
    ALLOW_DEMO_FALLBACK: 'true',
  };
  assert.equal(shouldAllowDemoFallback(netlifyFunctionRuntimeWithoutMarker), false);
  assert.equal(shouldFallbackOnMissingSchema(netlifyFunctionRuntimeWithoutMarker), false);

  const netlifyPreviewFunctionRuntime = {
    ...netlifyFunctionRuntimeWithoutMarker,
    APP_DEPLOY_ENV: 'preview',
  };
  assert.equal(shouldAllowDemoFallback(netlifyPreviewFunctionRuntime), true);
  assert.equal(shouldFallbackOnMissingSchema(netlifyPreviewFunctionRuntime), true);

  const unknownVercelContext = {
    NODE_ENV: 'development',
    VERCEL_ENV: 'unexpected',
    ALLOW_DEMO_FALLBACK: 'true',
  };
  assert.equal(shouldAllowDemoFallback(unknownVercelContext), false);

  assert.equal(
    shouldAllowDemoFallback({
      ...vercelPreview,
      STRICT_SUPABASE_BUILD: 'true',
    }),
    false,
  );
});
