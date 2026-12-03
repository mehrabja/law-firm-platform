import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  isValidSupabaseUrl,
  validatePublicSupabaseEnv,
  validateServerSupabaseEnv,
} from './env';
import { createPublicSupabaseClient } from './client';
import { createServerSupabaseClient } from './server';

const ROOT_DIR = process.cwd();
const MIGRATIONS_DIR = path.join(ROOT_DIR, 'supabase', 'migrations');

function readAllMigrations(): string {
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  assert.ok(files.length >= 4, 'Expected at least 4 ordered Phase 4 SQL migrations');
  return files
    .map((f) => fs.readFileSync(path.join(MIGRATIONS_DIR, f), 'utf8'))
    .join('\n\n');
}

const REQUIRED_20_TABLES = [
  'profiles',
  'site_settings',
  'pages',
  'practice_areas',
  'lawyers',
  'legal_articles',
  'blog_posts',
  'educational_videos',
  'categories',
  'tags',
  'article_tags',
  'blog_tags',
  'faqs',
  'testimonials',
  'case_studies',
  'offices',
  'consultation_requests',
  'comments',
  'activity_logs',
  'media_metadata',
] as const;

const JOIN_TABLES = [
  'article_categories',
  'blog_categories',
  'lawyer_practice_areas',
  'article_practice_areas',
  'video_practice_areas',
  'video_related_articles',
] as const;

test('SQL migrations create all 20 required tables plus 6 relationship join tables', () => {
  const sql = readAllMigrations();

  for (const table of [...REQUIRED_20_TABLES, ...JOIN_TABLES]) {
    const createRegex = new RegExp(
      `CREATE TABLE IF NOT EXISTS public\\.${table}\\b`,
      'i'
    );
    assert.match(sql, createRegex, `Missing CREATE TABLE for public.${table}`);
  }
});

test('Row Level Security is explicitly enabled on EVERY table (all 26 tables)', () => {
  const sql = readAllMigrations();

  for (const table of [...REQUIRED_20_TABLES, ...JOIN_TABLES]) {
    const rlsRegex = new RegExp(
      `ALTER TABLE public\\.${table}\\s+ENABLE ROW LEVEL SECURITY;`,
      'i'
    );
    assert.match(sql, rlsRegex, `Missing ENABLE ROW LEVEL SECURITY on public.${table}`);
  }
});

test('RBAC uses non-recursive private schema helpers and NEVER trusts user_metadata for authorization', () => {
  const sql = readAllMigrations();
  const executableSql = sql.replace(/--[^\n]*/g, '');

  assert.match(executableSql, /CREATE SCHEMA IF NOT EXISTS private;/i);
  assert.match(executableSql, /REVOKE ALL ON SCHEMA private FROM PUBLIC;/i);
  assert.match(executableSql, /FUNCTION private\.current_user_role\(\)/i);
  assert.match(executableSql, /FUNCTION private\.has_any_role\(/i);
  assert.match(executableSql, /FUNCTION private\.current_lawyer_id\(\)/i);
  assert.match(executableSql, /FUNCTION private\.prevent_profile_privilege_escalation\(\)/i);

  // Every executable SECURITY DEFINER function must harden search_path = ''
  const definerBlocks = executableSql.split(/SECURITY DEFINER/i).slice(1);
  assert.equal(definerBlocks.length, 7, 'Expected all 7 SECURITY DEFINER functions');
  for (const block of definerBlocks) {
    const header = block.slice(0, 120);
    assert.match(
      header,
      /SET search_path = ''/i,
      'Every SECURITY DEFINER function must set an empty search_path'
    );
  }

  // Must NEVER use user_metadata or app_metadata inside any executable RLS policy or role check
  assert.doesNotMatch(executableSql, /auth\.jwt\(\).*user_metadata/i);
  assert.doesNotMatch(executableSql, /app_metadata.*role/i);
});

test('Sensitive tables have ZERO anon SELECT policies and comments protects author_email', () => {
  const sql = readAllMigrations();

  for (const privateTable of ['profiles', 'consultation_requests', 'activity_logs']) {
    const anonPolicyRegex = new RegExp(
      `ON public\\.${privateTable}[\\s\\S]{0,120}?TO\\s+anon\\b`,
      'i'
    );
    assert.doesNotMatch(
      sql,
      anonPolicyRegex,
      `Security violation: Found anon policy on private table public.${privateTable}`
    );
    assert.match(
      sql,
      new RegExp(`REVOKE ALL ON public\\.${privateTable} FROM anon;`, 'i'),
      `Expected explicit REVOKE ALL FROM anon on public.${privateTable}`
    );
  }

  // Verify author_email is excluded from anon column grant and public_comments view
  assert.match(sql, /REVOKE ALL ON public\.comments FROM anon;/i);
  const publicCommentsMatch = sql.match(
    /CREATE OR REPLACE VIEW public\.public_comments[\s\S]*?FROM public\.comments[\s\S]*?;/i
  );
  assert.ok(publicCommentsMatch, 'Missing public_comments view');
  assert.doesNotMatch(publicCommentsMatch[0], /author_email/i);
});

test('All public views enforce security_invoker = true (zero SECURITY DEFINER views)', () => {
  const sql = readAllMigrations();
  const views = sql.match(/CREATE OR REPLACE VIEW public\.public_[a-z_]+[\s\S]*?AS/gi) ?? [];
  assert.ok(views.length >= 10, `Expected at least 10 public views, found ${views.length}`);

  for (const viewHeader of views) {
    assert.match(
      viewHeader,
      /WITH\s*\(\s*security_invoker\s*=\s*true\s*\)/i,
      `View missing security_invoker = true: ${viewHeader}`
    );
  }
});

test('Storage migration defines public-media and private-documents with strict policies', () => {
  const sql = readAllMigrations();

  assert.match(sql, /'public-media'/);
  assert.match(sql, /'private-documents'/);
  assert.match(sql, /ON storage\.objects/i);

  // private-documents must never grant anon access
  const privateDocAnonRegex = /private_documents_[\s\S]{0,160}?TO\s+anon\b/i;
  assert.doesNotMatch(sql, privateDocAnonRegex);
});

test('.env.example uses modern Supabase key names only and contains zero real secrets', () => {
  const envExample = fs.readFileSync(path.join(ROOT_DIR, '.env.example'), 'utf8');

  assert.match(envExample, /^PUBLIC_SUPABASE_URL=$/m);
  assert.match(envExample, /^PUBLIC_SUPABASE_PUBLISHABLE_KEY=$/m);
  assert.match(envExample, /^SUPABASE_SECRET_KEY=$/m);

  // Must not introduce legacy key names or embedded tokens
  assert.doesNotMatch(envExample, /SUPABASE_ANON_KEY/);
  assert.doesNotMatch(envExample, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.doesNotMatch(envExample, /sb_(publishable|secret)_[A-Za-z0-9]{12,}/);
  assert.doesNotMatch(envExample, /eyJhbGci/);
});

test('Supabase env validators enforce URL safety and publishable vs secret key boundaries', () => {
  assert.equal(isValidSupabaseUrl('https://demo-project.supabase.co'), true);
  assert.equal(isValidSupabaseUrl('http://127.0.0.1:54321'), true);
  assert.equal(isValidSupabaseUrl('http://example.com'), false);
  assert.equal(isValidSupabaseUrl('javascript:alert(1)'), false);

  // Reject sb_secret_ key inside PUBLIC_SUPABASE_PUBLISHABLE_KEY
  assert.throws(
    () =>
      validatePublicSupabaseEnv({
        PUBLIC_SUPABASE_URL: 'https://demo-project.supabase.co',
        PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_not_allowed_in_browser',
      }),
    /Security violation/i
  );

  // Reject sb_publishable_ key inside SUPABASE_SECRET_KEY
  assert.throws(
    () =>
      validateServerSupabaseEnv({
        PUBLIC_SUPABASE_URL: 'https://demo-project.supabase.co',
        SUPABASE_SECRET_KEY: 'sb_publishable_not_allowed_as_secret',
      }),
    /must not be a publishable key/i
  );

  // Valid configurations instantiate typed clients cleanly
  const publicClient = createPublicSupabaseClient({
    env: {
      PUBLIC_SUPABASE_URL: 'https://demo-project.supabase.co',
      PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_unit_test_placeholder',
    },
  });
  assert.ok(publicClient);

  const serverClient = createServerSupabaseClient({
    PUBLIC_SUPABASE_URL: 'https://demo-project.supabase.co',
    SUPABASE_SECRET_KEY: 'sb_secret_unit_test_placeholder',
  });
  assert.ok(serverClient);
});

test('Server Supabase client refuses to run inside a browser context', () => {
  const originalWindow = (globalThis as { window?: unknown }).window;
  try {
    (globalThis as { window?: unknown }).window = {};
    assert.throws(
      () =>
        createServerSupabaseClient({
          PUBLIC_SUPABASE_URL: 'https://demo-project.supabase.co',
          SUPABASE_SECRET_KEY: 'sb_secret_unit_test_placeholder',
        }),
      /cannot be called in a browser environment/i
    );
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  }
});

test('RLS SQL test suite and dev-only seed exist and are cleanly structured', () => {
  const seedSql = fs.readFileSync(path.join(ROOT_DIR, 'supabase', 'seed.sql'), 'utf8');
  const rlsTestSql = fs.readFileSync(
    path.join(ROOT_DIR, 'supabase', 'tests', 'rls_security.sql'),
    'utf8'
  );

  assert.match(seedSql, /NEVER RUN IN PRODUCTION/i);
  assert.match(seedSql, /is_demo/i);
  assert.match(rlsTestSql, /SET LOCAL ROLE anon;/i);
  assert.match(rlsTestSql, /SET LOCAL ROLE authenticated;/i);
  assert.match(rlsTestSql, /ROLLBACK;/i);
});
