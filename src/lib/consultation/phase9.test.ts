import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import {
  normalizePersianPhone,
  normalizePreferredContactMethod,
  validateCommentPayload,
  validateConsultationPayload,
} from './consultationValidation';
import {
  extractClientIp,
  hashClientIp,
  InMemoryRateLimiter,
  verifyTurnstileToken,
} from './turnstile';
import {
  handleSubmitConsultation,
  type ConsultationInsertInput,
} from './submitConsultationHandler';
import { handleSubmitComment } from './submitCommentHandler';
import { readRequestBodyWithLimit } from '../http/readRequestBody';
import {
  resolveConsultationEndpoints,
  submitConsultationRequest,
} from './consultationClient';

const BASE_ENV = {
  PUBLIC_SITE_URL: 'https://mizan-law.ir',
  TURNSTILE_SECRET_KEY: '0x4AAA_turnstile_secret_test_key',
  REQUIRE_TURNSTILE: 'true',
  CONSULTATION_RATE_LIMIT_SALT: 'super-secret-rate-limit-salt-999',
  TRUSTED_PROXY_PLATFORM: 'vercel',
  CONSULTATION_RATE_LIMIT_MAX: '3',
  CONSULTATION_RATE_LIMIT_WINDOW_MINUTES: '15',
};

const VALID_CONSULTATION_BODY = {
  fullName: 'علیرضا محمدی',
  phone: '۰۹۱۲ ۳۴۵ ۶۷۸۹',
  email: 'Alireza@Company.IR',
  practiceArea: 'commercial-contracts',
  contactMethod: 'online-meeting',
  summary: 'نیاز به بررسی بندهای فسخ و شرط داوری یک قرارداد پیمانکاری تجاری داریم.',
  confidentialityAccepted: true,
  turnstileToken: 'valid-turnstile-token',
};

function collectFilesRecursively(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      out.push(...collectFilesRecursively(full));
    } else if (/\.(ts|tsx|astro|js|mjs)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

test('readRequestBodyWithLimit stops reading immediately after the byte cap is exceeded', async () => {
  const encoder = new TextEncoder();
  let pullCount = 0;
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      pullCount += 1;
      controller.enqueue(encoder.encode(pullCount === 1 ? '12345678' : 'abcdefgh'));
    },
    cancel() {
      cancelled = true;
    },
  });
  const request = new Request('https://mizan-law.ir/api/test', {
    method: 'POST',
    body: stream,
    duplex: 'half',
  } as RequestInit);

  const result = await readRequestBodyWithLimit(request, 10);
  assert.deepEqual(result, { ok: false, reason: 'too_large' });
  assert.equal(cancelled, true);
  assert.ok(pullCount <= 2, 'The body reader must stop after detecting the first over-limit chunk.');
});

/* =========================== 1. PHONE & PAYLOAD VALIDATION =========================== */

test('normalizePersianPhone converts Persian, Arabic-Indic, Iranian landline, and international phones', () => {
  assert.deepEqual(normalizePersianPhone('۰۹۱۲ ۳۴۵ ۶۷۸۹').normalized, '+989123456789');
  assert.deepEqual(normalizePersianPhone('٠٩١٢٣٤٥٦٧٨٩').normalized, '+989123456789');
  assert.deepEqual(normalizePersianPhone('0098-912-345-6789').normalized, '+989123456789');
  assert.deepEqual(normalizePersianPhone('+98 0912 345 6789').normalized, '+989123456789');
  assert.deepEqual(normalizePersianPhone('021-88776655').normalized, '+982188776655');
  assert.deepEqual(normalizePersianPhone('+44 20 7946 0958').normalized, '+442079460958');

  assert.equal(normalizePersianPhone('12345').valid, false);
  assert.equal(normalizePersianPhone('not-a-phone').valid, false);
  assert.equal(normalizePersianPhone('').valid, false);
});

test('normalizePreferredContactMethod maps both legacy and canonical values safely', () => {
  assert.equal(normalizePreferredContactMethod('phone'), 'phone');
  assert.equal(normalizePreferredContactMethod('email'), 'email');
  assert.equal(normalizePreferredContactMethod('in-person'), 'in_person');
  assert.equal(normalizePreferredContactMethod('in_person'), 'in_person');
  assert.equal(normalizePreferredContactMethod('online-meeting'), 'video');
  assert.equal(normalizePreferredContactMethod('video'), 'video');
  assert.equal(normalizePreferredContactMethod('fax'), null);
});

test('validateConsultationPayload enforces required fields, consent, and honeypot', () => {
  const valid = validateConsultationPayload(VALID_CONSULTATION_BODY);
  assert.equal(valid.valid, true);
  assert.equal(valid.data?.normalizedPhone, '+989123456789');
  assert.equal(valid.data?.email, 'alireza@company.ir');
  assert.equal(valid.data?.preferredContactMethod, 'video');

  const bot = validateConsultationPayload({
    ...VALID_CONSULTATION_BODY,
    website: 'https://spam-bot.example',
  });
  assert.equal(bot.valid, false);
  assert.equal(bot.honeypotTriggered, true);

  const invalid = validateConsultationPayload({
    fullName: 'ع',
    phone: '123',
    email: 'bad-email',
    practiceArea: '',
    contactMethod: 'unknown',
    summary: 'کوتاه',
    confidentialityAccepted: false,
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.fieldErrors.fullName);
  assert.ok(invalid.fieldErrors.phone);
  assert.ok(invalid.fieldErrors.email);
  assert.ok(invalid.fieldErrors.practiceArea);
  assert.ok(invalid.fieldErrors.contactMethod);
  assert.ok(invalid.fieldErrors.summary);
  assert.ok(invalid.fieldErrors.confidentialityAccepted);
});

/* =========================== 2. TURNSTILE & RATE LIMITING =========================== */

test('verifyTurnstileToken validates against Cloudflare API and respects fail-closed REQUIRE_TURNSTILE', async () => {
  const okRes = await verifyTurnstileToken(
    'good-token',
    BASE_ENV,
    '203.0.113.10',
    (async () =>
      new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch,
  );
  assert.equal(okRes.ok, true);
  assert.equal(okRes.configured, true);

  const missingToken = await verifyTurnstileToken('', BASE_ENV, '203.0.113.10');
  assert.equal(missingToken.ok, false);
  assert.equal(missingToken.reason, 'missing_token');

  const failedRes = await verifyTurnstileToken(
    'bad-token',
    BASE_ENV,
    '203.0.113.10',
    (async () =>
      new Response(JSON.stringify({ success: false, 'error-codes': ['invalid-input-response'] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch,
  );
  assert.equal(failedRes.ok, false);
  assert.equal(failedRes.reason, 'verification_failed');

  const failClosed = await verifyTurnstileToken('any', { REQUIRE_TURNSTILE: 'true' }, '203.0.113.10');
  assert.equal(failClosed.ok, false);
  assert.equal(failClosed.reason, 'missing_secret_required');

  const devBypass = await verifyTurnstileToken(null, {}, '203.0.113.10');
  assert.equal(devBypass.ok, true);
  assert.equal(devBypass.configured, false);

  let disabledProviderCalls = 0;
  const productionWithoutTurnstile = await verifyTurnstileToken(
    null,
    { NODE_ENV: 'production' },
    '203.0.113.10',
    (async () => {
      disabledProviderCalls += 1;
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    }) as typeof fetch,
  );
  assert.equal(productionWithoutTurnstile.ok, true);
  assert.equal(productionWithoutTurnstile.configured, false);
  assert.equal(productionWithoutTurnstile.required, false);
  assert.equal(disabledProviderCalls, 0, 'The disabled CAPTCHA provider must not receive network requests.');

  const productionSecretWithoutOptIn = await verifyTurnstileToken(
    'token',
    { NODE_ENV: 'production', TURNSTILE_SECRET_KEY: 'configured-secret' },
    '203.0.113.10',
    (async () => {
      disabledProviderCalls += 1;
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    }) as typeof fetch,
  );
  assert.equal(productionSecretWithoutOptIn.ok, true);
  assert.equal(productionSecretWithoutOptIn.required, false);
  assert.equal(disabledProviderCalls, 0, 'Credentials alone must not enable an external CAPTCHA provider.');

  const productionOptInWithoutSecret = await verifyTurnstileToken(
    'token',
    { NODE_ENV: 'production', REQUIRE_TURNSTILE: 'true' },
    '203.0.113.10',
  );
  assert.equal(productionOptInWithoutSecret.ok, false);
  assert.equal(productionOptInWithoutSecret.reason, 'missing_secret_required');

  const productionOptInWithoutToken = await verifyTurnstileToken(
    null,
    { NODE_ENV: 'production', REQUIRE_TURNSTILE: 'true', TURNSTILE_SECRET_KEY: 'configured-secret' },
    '203.0.113.10',
  );
  assert.equal(productionOptInWithoutToken.ok, false);
  assert.equal(productionOptInWithoutToken.reason, 'missing_token');

  const previewBuild = await verifyTurnstileToken(
    null,
    { NODE_ENV: 'production', VERCEL_ENV: 'preview' },
    '203.0.113.10',
  );
  assert.equal(previewBuild.ok, true);
  assert.equal(previewBuild.configured, false);

  const netlifyPreviewBuild = await verifyTurnstileToken(
    null,
    { NODE_ENV: 'production', CONTEXT: 'deploy-preview' },
    '203.0.113.10',
  );
  assert.equal(netlifyPreviewBuild.ok, true);

  const netlifyProductionMissingSecret = await verifyTurnstileToken(
    null,
    { NODE_ENV: 'production', CONTEXT: 'production' },
    '203.0.113.10',
  );
  assert.equal(netlifyProductionMissingSecret.ok, true);
  assert.equal(netlifyProductionMissingSecret.required, false);

  const netlifyFunctionRuntimeWithoutMarker = await verifyTurnstileToken(
    null,
    { SITE_ID: 'netlify-site-id', SITE_NAME: 'mizan-law' },
    '203.0.113.10',
  );
  assert.equal(netlifyFunctionRuntimeWithoutMarker.ok, true);
  assert.equal(netlifyFunctionRuntimeWithoutMarker.required, false);

  const netlifyPreviewFunctionRuntime = await verifyTurnstileToken(
    null,
    { SITE_ID: 'netlify-site-id', APP_DEPLOY_ENV: 'preview' },
    '203.0.113.10',
  );
  assert.equal(netlifyPreviewFunctionRuntime.ok, true);
  assert.equal(netlifyPreviewFunctionRuntime.configured, false);

  const netlifyProductionFunctionRuntime = await verifyTurnstileToken(
    null,
    { SITE_ID: 'netlify-site-id', APP_DEPLOY_ENV: 'production' },
    '203.0.113.10',
  );
  assert.equal(netlifyProductionFunctionRuntime.ok, true);
  assert.equal(netlifyProductionFunctionRuntime.required, false);

  const unknownVercelContext = await verifyTurnstileToken(
    null,
    { NODE_ENV: 'development', VERCEL_ENV: 'unexpected' },
    '203.0.113.10',
  );
  assert.equal(unknownVercelContext.ok, true);
  assert.equal(unknownVercelContext.required, false);
});

test('extractClientIp, hashClientIp, and InMemoryRateLimiter protect raw IPs and enforce limits', () => {
  const req = new Request('https://mizan-law.ir/api/submit-consultation', {
    headers: { 'x-forwarded-for': '198.51.100.42, 10.0.0.1' },
  });
  const ip = extractClientIp(req, BASE_ENV);
  assert.equal(ip, '198.51.100.42');
  assert.equal(
    extractClientIp(req, { TRUSTED_PROXY_PLATFORM: 'netlify' }),
    'unknown',
    'Only the configured proxy header is trusted',
  );
  assert.equal(
    extractClientIp(req, { NODE_ENV: 'production' }),
    'unknown',
    'Production without a configured proxy must not trust arbitrary forwarding headers',
  );

  const hashed = hashClientIp(ip, BASE_ENV);
  assert.equal(hashed.length, 32);
  assert.equal(hashed.includes('198.51.100.42'), false);
  assert.throws(
    () => hashClientIp('198.51.100.42', { NODE_ENV: 'production' }),
    /salt/i,
  );
  assert.throws(
    () =>
      hashClientIp('unknown', {
        NODE_ENV: 'production',
        CONSULTATION_RATE_LIMIT_SALT: 'a-valid-production-salt-value',
      }),
    /trusted client IP/i,
  );

  const limiter = new InMemoryRateLimiter();
  const baseNow = 1_750_000_000_000;
  assert.equal(limiter.checkAndRecord(hashed, 2, 60_000, baseNow).allowed, true);
  assert.equal(limiter.checkAndRecord(hashed, 2, 60_000, baseNow + 1000).allowed, true);
  const blocked = limiter.checkAndRecord(hashed, 2, 60_000, baseNow + 2000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds > 0);
  // After window expires, allowed again
  assert.equal(limiter.checkAndRecord(hashed, 2, 60_000, baseNow + 61_000).allowed, true);
});

/* =========================== 3. CONSULTATION HANDLER =========================== */

test('handleSubmitConsultation enforces validation, honeypot, Turnstile, rate limits, and generic non-PII response', async () => {
  let inserted: ConsultationInsertInput | null = null;
  let auditedCount = 0;
  const limiter = new InMemoryRateLimiter();

  const mockTurnstileOk = (async () =>
    new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })) as typeof fetch;

  // A) GET rejected with 405
  const getRes = await handleSubmitConsultation(
    new Request('https://mizan-law.ir/api/submit-consultation', { method: 'GET' }),
    { env: BASE_ENV, rateLimiter: limiter },
  );
  assert.equal(getRes.status, 405);

  // B) Honeypot returns generic 200 without touching DB
  const botRes = await handleSubmitConsultation(
    new Request('https://mizan-law.ir/api/submit-consultation', {
      method: 'POST',
      body: JSON.stringify({ ...VALID_CONSULTATION_BODY, website: 'http://evil.bot' }),
    }),
    {
      env: BASE_ENV,
      rateLimiter: limiter,
      consumeRateLimit: async () => ({ allowed: true, retryAfterSeconds: 0, requestCount: 1 }),
      insertConsultation: async (row) => {
        inserted = row;
      },
      recordAuditLog: async () => {
        auditedCount += 1;
      },
    },
  );
  assert.equal(botRes.status, 200);
  assert.equal(inserted, null);

  // C) Valid submission persists normalized phone & salted ip_hash, echoes ZERO PII
  const okRes = await handleSubmitConsultation(
    new Request('https://mizan-law.ir/api/submit-consultation', {
      method: 'POST',
      headers: {
        Origin: 'https://mizan-law.ir',
        'x-forwarded-for': '203.0.113.77',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(VALID_CONSULTATION_BODY),
    }),
    {
      env: BASE_ENV,
      rateLimiter: limiter,
      fetchImpl: mockTurnstileOk,
      consumeRateLimit: async () => ({ allowed: true, retryAfterSeconds: 0, requestCount: 1 }),
      insertConsultation: async (row) => {
        inserted = row;
      },
      recordAuditLog: async () => {
        auditedCount += 1;
      },
    },
  );

  assert.equal(okRes.status, 200);
  assert.equal(okRes.headers.get('Access-Control-Allow-Origin'), 'https://mizan-law.ir');
  assert.notEqual(okRes.headers.get('Access-Control-Allow-Origin'), '*');

  const rawText = await okRes.text();
  assert.equal(rawText.includes('علیرضا'), false);
  assert.equal(rawText.includes('9123456789'), false);
  assert.equal(rawText.includes('alireza@company.ir'), false);
  assert.equal(rawText.includes('203.0.113.77'), false);
  assert.equal(JSON.parse(rawText).ok, true);

  assert.ok(inserted);
  const savedRow = inserted as ConsultationInsertInput;
  assert.equal(savedRow.normalized_phone, '+989123456789');
  assert.equal(savedRow.status, 'new');
  assert.equal(savedRow.preferred_contact_method, 'video');
  assert.equal(savedRow.ip_hash.includes('203.0.113.77'), false);
  assert.equal(auditedCount, 1);

  // D) Persistent DB rate limit triggers 429 with Retry-After
  const rateLimitedRes = await handleSubmitConsultation(
    new Request('https://mizan-law.ir/api/submit-consultation', {
      method: 'POST',
      headers: { 'x-forwarded-for': '203.0.113.88' },
      body: JSON.stringify(VALID_CONSULTATION_BODY),
    }),
    {
      env: BASE_ENV,
      rateLimiter: new InMemoryRateLimiter(),
      fetchImpl: mockTurnstileOk,
      consumeRateLimit: async () => ({ allowed: false, retryAfterSeconds: 300, requestCount: 3 }),
      insertConsultation: async () => {
        throw new Error('Should not insert when rate limited');
      },
      recordAuditLog: async () => {},
    },
  );
  assert.equal(rateLimitedRes.status, 429);
  assert.ok(rateLimitedRes.headers.get('Retry-After'));

  let insertedAfterCounterFailure = false;
  const counterFailureRes = await handleSubmitConsultation(
    new Request('https://mizan-law.ir/api/submit-consultation', {
      method: 'POST',
      headers: { 'x-forwarded-for': '203.0.113.89' },
      body: JSON.stringify(VALID_CONSULTATION_BODY),
    }),
    {
      env: BASE_ENV,
      rateLimiter: new InMemoryRateLimiter(),
      fetchImpl: mockTurnstileOk,
      consumeRateLimit: async () => {
        throw new Error('database unavailable');
      },
      insertConsultation: async () => {
        insertedAfterCounterFailure = true;
      },
      recordAuditLog: async () => {},
    },
  );
  assert.equal(counterFailureRes.status, 503);
  assert.equal(JSON.parse(await counterFailureRes.text()).code, 'RATE_LIMIT_UNAVAILABLE');
  assert.equal(insertedAfterCounterFailure, false);
});



test('handleSubmitConsultation returns success when the critical row persisted but audit logging failed', async () => {
  let persisted = false;
  const response = await handleSubmitConsultation(
    new Request('https://mizan-law.ir/api/submit-consultation', {
      method: 'POST',
      headers: {
        Origin: 'https://mizan-law.ir',
        'x-forwarded-for': '203.0.113.91',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(VALID_CONSULTATION_BODY),
    }),
    {
      env: BASE_ENV,
      rateLimiter: new InMemoryRateLimiter(),
      fetchImpl: (async () => new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch,
      consumeRateLimit: async () => ({ allowed: true, retryAfterSeconds: 0, requestCount: 1 }),
      insertConsultation: async () => {
        persisted = true;
      },
      recordAuditLog: async () => {
        throw new Error('audit sink unavailable');
      },
    },
  );

  assert.equal(persisted, true);
  assert.equal(response.status, 200);
  assert.equal(JSON.parse(await response.text()).ok, true);
});

test('consultation and comment body limits count UTF-8 bytes rather than UTF-16 code units', async () => {
  const oversizedConsultationBody = JSON.stringify({ summary: 'آ'.repeat(9_000) });
  assert.ok(oversizedConsultationBody.length < 16_384);
  assert.ok(new TextEncoder().encode(oversizedConsultationBody).byteLength > 16_384);

  const consultationRes = await handleSubmitConsultation(
    new Request('https://mizan-law.ir/api/submit-consultation', {
      method: 'POST',
      body: oversizedConsultationBody,
    }),
    { env: BASE_ENV },
  );
  assert.equal(consultationRes.status, 413);

  const oversizedCommentBody = JSON.stringify({ body: 'آ'.repeat(4_200) });
  assert.ok(oversizedCommentBody.length < 8_192);
  assert.ok(new TextEncoder().encode(oversizedCommentBody).byteLength > 8_192);

  const commentRes = await handleSubmitComment(
    new Request('https://mizan-law.ir/api/submit-comment', {
      method: 'POST',
      body: oversizedCommentBody,
    }),
    {
      env: BASE_ENV,
      areCommentsEnabled: async () => true,
      consumeRateLimit: async () => ({ allowed: true, retryAfterSeconds: 0, requestCount: 1 }),
      verifyPublishedTarget: async () => true,
      insertPendingComment: async () => {},
    },
  );
  assert.equal(commentRes.status, 413);
});

/* =========================== 4. OPTIONAL COMMENTS HANDLER =========================== */

test('handleSubmitComment stays disabled by default and saves pending comments when enabled', async () => {
  const validComment = {
    targetType: 'article',
    targetId: '11111111-2222-4333-8444-555555555555',
    authorName: 'مریم رضایی',
    authorEmail: 'maryam@example.ir',
    body: 'مقاله بسیار دقیق و کاربردی بود، سپاس از تیم تحریریه.',
    turnstileToken: 'ok-token',
  };
  assert.equal(validateCommentPayload(validComment).valid, true);

  const disabledRes = await handleSubmitComment(
    new Request('https://mizan-law.ir/api/submit-comment', {
      method: 'POST',
      body: JSON.stringify(validComment),
    }),
    {
      env: BASE_ENV,
      areCommentsEnabled: async () => false,
      consumeRateLimit: async () => ({ allowed: true, retryAfterSeconds: 0, requestCount: 1 }),
      verifyPublishedTarget: async () => true,
      insertPendingComment: async () => {
        throw new Error('Should not insert when disabled');
      },
    },
  );
  assert.equal(disabledRes.status, 403);

  let savedStatus = '';
  const enabledRes = await handleSubmitComment(
    new Request('https://mizan-law.ir/.netlify/functions/submit-comment', {
      method: 'POST',
      body: JSON.stringify(validComment),
    }),
    {
      env: BASE_ENV,
      rateLimiter: new InMemoryRateLimiter(),
      areCommentsEnabled: async () => true,
      consumeRateLimit: async () => ({ allowed: true, retryAfterSeconds: 0, requestCount: 1 }),
      verifyPublishedTarget: async () => true,
      fetchImpl: (async () =>
        new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })) as typeof fetch,
      insertPendingComment: async (row) => {
        savedStatus = row.status;
      },
    },
  );
  assert.equal(enabledRes.status, 200);
  assert.equal(savedStatus, 'pending');

  let insertedInvalidTarget = false;
  const invalidTargetRes = await handleSubmitComment(
    new Request('https://mizan-law.ir/api/submit-comment', {
      method: 'POST',
      body: JSON.stringify(validComment),
    }),
    {
      env: BASE_ENV,
      rateLimiter: new InMemoryRateLimiter(),
      areCommentsEnabled: async () => true,
      consumeRateLimit: async () => ({ allowed: true, retryAfterSeconds: 0, requestCount: 1 }),
      verifyPublishedTarget: async () => false,
      fetchImpl: (async () =>
        new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })) as typeof fetch,
      insertPendingComment: async () => {
        insertedInvalidTarget = true;
      },
    },
  );
  assert.equal(invalidTargetRes.status, 400);
  assert.equal(JSON.parse(await invalidTargetRes.text()).code, 'INVALID_COMMENT_TARGET');
  assert.equal(insertedInvalidTarget, false);
});

/* =========================== 5. CLIENT FALLBACK & SECRET BOUNDARIES =========================== */

test('submitConsultationRequest auto-falls back from Vercel to Netlify endpoint', async () => {
  assert.deepEqual(resolveConsultationEndpoints(), [
    '/api/submit-consultation',
    '/.netlify/functions/submit-consultation',
  ]);

  const visited: string[] = [];
  const res = await submitConsultationRequest(VALID_CONSULTATION_BODY, {
    fetchImpl: (async (url: string | URL | Request) => {
      const target = String(url);
      visited.push(target);
      if (target === '/api/submit-consultation') {
        return new Response('Not Found', { status: 404 });
      }
      return new Response(
        JSON.stringify({
          ok: true,
          message: 'ثبت شد',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch,
  });

  assert.deepEqual(visited, [
    '/api/submit-consultation',
    '/.netlify/functions/submit-consultation',
  ]);
  assert.equal(res.ok, true);
});

test('Turnstile & rate-limit server secrets never appear in browser/public source files', () => {
  const forbidden = ['TURNSTILE_SECRET_KEY', 'CONSULTATION_RATE_LIMIT_SALT', 'SUPABASE_SECRET_KEY'];
  const clientDirs = [
    join(process.cwd(), 'src/admin'),
    join(process.cwd(), 'src/pages'),
    join(process.cwd(), 'src/components'),
    join(process.cwd(), 'src/lib/repositories'),
  ];

  const violations: string[] = [];
  for (const dir of clientDirs) {
    for (const file of collectFilesRecursively(dir)) {
      if (file.endsWith('.test.ts')) continue;
      const text = readFileSync(file, 'utf8');
      for (const token of forbidden) {
        if (text.includes(token)) {
          violations.push(`${file} contains ${token}`);
        }
      }
    }
  }

  assert.deepEqual(violations, []);
});
