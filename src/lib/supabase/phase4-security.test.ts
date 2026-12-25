import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  inspectPublicSupabaseEnv,
  isLegacyJwtKey,
  isValidPublishableKey,
  isValidSecretKey,
  isValidSupabaseUrl,
  validatePublicSupabaseEnv,
  validateServerSupabaseEnv,
} from './env';
import { createPublicSupabaseClient } from './client';
import { createServerSupabaseClient } from './server';
import { syncPublicEnvFile } from '../../../scripts/sync-public-env.mjs';

const ROOT_DIR = process.cwd();
const MIGRATIONS_DIR = path.join(ROOT_DIR, 'supabase', 'migrations');
const HARDENING_MIGRATION_FILE = '20261203000005_phase4_security_hardening.sql';
const STORAGE_OWNER_FIX_MIGRATION_FILE = '20261203000006_phase4_storage_owner_id_fix.sql';
const RATE_LIMIT_MIGRATION_FILE = '20261212000007_public_rate_limit_windows.sql';
const MUX_DIGEST_MIGRATION_FILE = '20261212000008_mux_webhook_digest_idempotency.sql';
const PROFILE_GUARD_INVOKER_MIGRATION_FILE = '20261212000009_profiles_privilege_guard_invoker.sql';
const VIDEO_DIGEST_PRIVILEGE_MIGRATION_FILE = '20261213000010_educational_videos_digest_column_privileges.sql';
const PERSIAN_SLUG_MIGRATION_FILE = '20261225022023_allow_persian_cms_slugs.sql';
const SUPABASE_AUDIT_MIGRATION_FILE = '20261225030000_supabase_audit_hardening.sql';

function stripSqlComments(sql: string): string {
  return sql.replace(/--[^\n]*/g, '');
}

function readMigration(fileName: string): string {
  return fs.readFileSync(path.join(MIGRATIONS_DIR, fileName), 'utf8');
}

function readAllMigrations(): string {
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  assert.ok(files.length >= 5, 'Expected migrations 001..005 including Phase 4.1 hardening');
  return files.map((f) => readMigration(f)).join('\n\n');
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

const PUBLICATION_CONTROLLED_TABLES = [
  'pages',
  'practice_areas',
  'lawyers',
  'legal_articles',
  'blog_posts',
  'educational_videos',
  'faqs',
  'testimonials',
  'case_studies',
  'offices',
] as const;

test('Phase 4.1 and 4.1.1 forward-only migrations exist alongside preserved migrations 001..005', () => {
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  assert.deepEqual(files, [
    '20260401000001_extensions_enums_and_core_rbac.sql',
    '20260401000002_cms_content_and_relations.sql',
    '20260401000003_rls_policies_and_public_views.sql',
    '20260401000004_storage_buckets_and_policies.sql',
    HARDENING_MIGRATION_FILE,
    STORAGE_OWNER_FIX_MIGRATION_FILE,
    RATE_LIMIT_MIGRATION_FILE,
    MUX_DIGEST_MIGRATION_FILE,
    PROFILE_GUARD_INVOKER_MIGRATION_FILE,
    VIDEO_DIGEST_PRIVILEGE_MIGRATION_FILE,
    PERSIAN_SLUG_MIGRATION_FILE,
    SUPABASE_AUDIT_MIGRATION_FILE,
  ]);
});



test('Supabase audit migration indexes every outstanding foreign key', () => {
  const sql = stripSqlComments(readMigration(SUPABASE_AUDIT_MIGRATION_FILE));
  const expected = [
    ['blog_posts', 'cover_media_id'], ['blog_posts', 'reviewed_by'],
    ['case_studies', 'created_by'], ['case_studies', 'practice_area_id'],
    ['case_studies', 'reviewed_by'], ['comments', 'moderated_by'],
    ['educational_videos', 'cover_media_id'], ['educational_videos', 'created_by'],
    ['educational_videos', 'primary_category_id'], ['educational_videos', 'reviewed_by'],
    ['faqs', 'created_by'], ['lawyers', 'created_by'],
    ['lawyers', 'portrait_media_id'], ['lawyers', 'reviewed_by'],
    ['legal_articles', 'cover_media_id'], ['legal_articles', 'reviewed_by'],
    ['offices', 'cover_media_id'], ['pages', 'author_profile_id'],
    ['pages', 'reviewed_by'], ['practice_areas', 'cover_media_id'],
    ['practice_areas', 'created_by'], ['practice_areas', 'reviewed_by'],
    ['site_settings', 'updated_by'], ['testimonials', 'approved_by'],
    ['testimonials', 'created_by'], ['testimonials', 'practice_area_id'],
  ] as const;

  assert.equal(expected.length, 26);
  for (const [table, column] of expected) {
    assert.ok(
      sql.includes(`CREATE INDEX IF NOT EXISTS idx_${table}_${column} ON public.${table} (${column});`),
      `Missing supporting index for ${table}.${column}`,
    );
  }
});

test('Supabase audit migration splits each join-table write policy without recreating FOR ALL', () => {
  const sql = stripSqlComments(readMigration(SUPABASE_AUDIT_MIGRATION_FILE));
  for (const table of [
    'article_categories',
    'article_practice_areas',
    'blog_categories',
    'lawyer_practice_areas',
    'video_practice_areas',
    'video_related_articles',
  ]) {
    assert.ok(sql.includes(`DROP POLICY IF EXISTS "${table}_manage_staff" ON public.${table};`));
    assert.ok(sql.includes(`CREATE POLICY "${table}_insert_staff"`));
    assert.ok(sql.includes(`CREATE POLICY "${table}_update_staff"`));
    assert.ok(sql.includes(`CREATE POLICY "${table}_delete_staff"`));
    assert.ok(sql.includes(`ON public.${table} FOR INSERT TO authenticated`));
    assert.ok(sql.includes(`ON public.${table} FOR UPDATE TO authenticated`));
    assert.ok(sql.includes(`ON public.${table} FOR DELETE TO authenticated`));
  }
  for (const table of [
    'article_categories', 'article_practice_areas', 'blog_categories',
    'lawyer_practice_areas', 'video_practice_areas', 'video_related_articles',
  ]) {
    assert.ok(!sql.includes(`CREATE POLICY "${table}_manage_staff"`));
  }
});

test('Publish rebuild cooldown is stored atomically outside the optional site_settings row', () => {
  const sql = stripSqlComments(readMigration(SUPABASE_AUDIT_MIGRATION_FILE));
  assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS private.publish_rebuild_state'));
  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.claim_publish_rebuild'));
  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.complete_publish_rebuild'));
  assert.ok(sql.includes('GRANT EXECUTE ON FUNCTION public.claim_publish_rebuild(uuid, integer, integer) TO service_role;'));
  assert.ok(sql.includes('GRANT EXECUTE ON FUNCTION public.complete_publish_rebuild(uuid, boolean) TO service_role;'));
  assert.ok(sql.includes('REVOKE ALL ON TABLE private.publish_rebuild_state FROM PUBLIC, anon, authenticated, service_role;'));
  assert.ok(sql.includes('FOR UPDATE'));
});

test('Migration 009 executes the profile privilege guard as SECURITY INVOKER', () => {
  const profileGuardSql = stripSqlComments(readMigration(PROFILE_GUARD_INVOKER_MIGRATION_FILE));

  assert.match(
    profileGuardSql,
    /ALTER FUNCTION private\.prevent_profile_privilege_escalation\(\)\s+SECURITY INVOKER;/i,
  );
});

test('SQL migrations create all 20 required tables plus 6 join tables and enable RLS on all 26', () => {
  const sql = stripSqlComments(readAllMigrations());

  for (const table of [...REQUIRED_20_TABLES, ...JOIN_TABLES]) {
    assert.match(
      sql,
      new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${table}\\b`, 'i'),
      `Missing CREATE TABLE for public.${table}`
    );
    assert.match(
      sql,
      new RegExp(`ALTER TABLE public\\.${table}\\s+ENABLE ROW LEVEL SECURITY;`, 'i'),
      `Missing ENABLE ROW LEVEL SECURITY on public.${table}`
    );
  }
});

test('RBAC uses non-recursive private schema helpers and NEVER trusts user_metadata for authorization', () => {
  const executableSql = stripSqlComments(readAllMigrations());

  assert.match(executableSql, /CREATE SCHEMA IF NOT EXISTS private;/i);
  assert.match(executableSql, /REVOKE ALL ON SCHEMA private FROM PUBLIC;/i);
  assert.match(executableSql, /FUNCTION private\.current_user_role\(\)/i);
  assert.match(executableSql, /FUNCTION private\.has_any_role\(/i);
  assert.match(executableSql, /FUNCTION private\.current_lawyer_id\(\)/i);
  assert.match(executableSql, /FUNCTION private\.prevent_profile_privilege_escalation\(\)/i);

  const definerBlocks = executableSql.split(/SECURITY DEFINER/i).slice(1);
  assert.equal(definerBlocks.length, 10, 'Expected all 10 SECURITY DEFINER functions after the publish cooldown RPCs were added');

  assert.match(executableSql, /CREATE OR REPLACE FUNCTION public\\.claim_publish_rebuild\\([\\s\\S]*?SECURITY DEFINER[\\s\\S]*?SET search_path = ''/i);
  assert.match(executableSql, /CREATE OR REPLACE FUNCTION public\\.complete_publish_rebuild\\([\\s\\S]*?SECURITY DEFINER[\\s\\S]*?SET search_path = ''/i);
  assert.match(executableSql, /REVOKE ALL ON FUNCTION public\\.claim_publish_rebuild\\(uuid, integer, integer\\) FROM PUBLIC, anon, authenticated;/i);
  assert.match(executableSql, /REVOKE ALL ON FUNCTION public\\.complete_publish_rebuild\\(uuid, boolean\\) FROM PUBLIC, anon, authenticated;/i);
  assert.match(executableSql, /GRANT EXECUTE ON FUNCTION public\\.claim_publish_rebuild\\(uuid, integer, integer\\) TO service_role;/i);
  assert.match(executableSql, /GRANT EXECUTE ON FUNCTION public\\.complete_publish_rebuild\\(uuid, boolean\\) TO service_role;/i);
  for (const block of definerBlocks) {
    assert.match(
      block.slice(0, 120),
      /SET search_path = ''/i,
      'Every SECURITY DEFINER function must set an empty search_path'
    );
  }

  assert.doesNotMatch(executableSql, /auth\.jwt\(\).*user_metadata/i);
  assert.doesNotMatch(executableSql, /app_metadata.*role/i);
});

test('Phase 4.1 migration prevents editors from publishing/archiving and removes unrestricted reviewer updates', () => {
  const hardeningSql = stripSqlComments(readMigration(HARDENING_MIGRATION_FILE));

  for (const table of PUBLICATION_CONTROLLED_TABLES) {
    // Extract INSERT and UPDATE policy definitions for this table in Migration 005
    const insertMatch = hardeningSql.match(
      new RegExp(`CREATE POLICY "[^"]+"\\s+ON public\\.${table}\\s+FOR INSERT[\\s\\S]*?;`, 'i')
    );
    assert.ok(insertMatch, `Missing hardened INSERT policy on public.${table}`);
    assert.match(
      insertMatch[0],
      /ARRAY\['editor'\][\s\S]*?status IN \('draft', 'in_review'\)/i,
      `Editor INSERT on public.${table} must restrict status to draft/in_review`
    );
    assert.doesNotMatch(
      insertMatch[0],
      /ARRAY\['admin',\s*'editor'\]/i,
      `INSERT on public.${table} must not group editor with unrestricted admin check`
    );

    const updateMatch = hardeningSql.match(
      new RegExp(`CREATE POLICY "[^"]+"\\s+ON public\\.${table}\\s+FOR UPDATE[\\s\\S]*?;`, 'i')
    );
    assert.ok(updateMatch, `Missing hardened UPDATE policy on public.${table}`);

    // Split USING and WITH CHECK so BOTH are verified independently
    const [usingClause, withCheckClause] = updateMatch[0].split(/WITH CHECK/i);
    assert.ok(usingClause && withCheckClause, `UPDATE policy on public.${table} must define both USING and WITH CHECK`);

    assert.match(
      usingClause,
      /ARRAY\['editor'\][\s\S]*?status IN \('draft', 'in_review'\)/i,
      `Editor UPDATE USING on public.${table} must limit edits to draft/in_review rows`
    );
    assert.match(
      withCheckClause,
      /ARRAY\['editor'\][\s\S]*?status IN \('draft', 'in_review'\)/i,
      `Editor UPDATE WITH CHECK on public.${table} must block transitions to published/archived`
    );
    assert.doesNotMatch(
      updateMatch[0],
      /'reviewer'/i,
      `Reviewer must not have direct UPDATE policy on public.${table}`
    );
  }

  // Reviewer must also not have direct UPDATE on comments
  const commentsUpdate = hardeningSql.match(
    /CREATE POLICY "[^"]+"\s+ON public\.comments\s+FOR UPDATE[\s\S]*?;/i
  );
  assert.ok(commentsUpdate, 'Missing hardened UPDATE policy on public.comments');
  assert.doesNotMatch(commentsUpdate[0], /'reviewer'/i);
  assert.match(commentsUpdate[0], /private\.is_admin\(\)/i);
});

test('Phase 4.1 migration enforces non-demo public visibility on all tables, join tables, and public views', () => {
  const hardeningSql = stripSqlComments(readMigration(HARDENING_MIGRATION_FILE));

  // Public content + taxonomy + media anon SELECT policies
  for (const table of [...PUBLICATION_CONTROLLED_TABLES, 'categories', 'tags', 'media_metadata']) {
    const anonPolicy = hardeningSql.match(
      new RegExp(`CREATE POLICY "[^"]+"\\s+ON public\\.${table}\\s+FOR SELECT\\s+TO anon[\\s\\S]*?;`, 'i')
    );
    assert.ok(anonPolicy, `Missing anon SELECT policy on public.${table} in Migration 005`);
    assert.match(
      anonPolicy[0],
      /is_demo = false/i,
      `Public anon SELECT on public.${table} must require is_demo = false`
    );
  }

  // All 8 M:N join tables must validate BOTH parent records are non-demo
  for (const joinTable of ['article_tags', 'blog_tags', ...JOIN_TABLES]) {
    const joinPolicy = hardeningSql.match(
      new RegExp(`CREATE POLICY "[^"]+"\\s+ON public\\.${joinTable}\\s+FOR SELECT\\s+TO anon[\\s\\S]*?;`, 'i')
    );
    assert.ok(joinPolicy, `Missing anon SELECT policy on public.${joinTable} in Migration 005`);
    const nonDemoMatches = joinPolicy[0].match(/is_demo = false/gi) ?? [];
    assert.ok(
      nonDemoMatches.length >= 2,
      `Join table public.${joinTable} must validate is_demo = false on BOTH parent tables`
    );
  }

  // Every updated public_* view must declare security_invoker = true AND is_demo = false
  const views = hardeningSql.match(
    /CREATE OR REPLACE VIEW public\.public_[a-z_]+[\s\S]*?;/gi
  ) ?? [];
  assert.equal(views.length, 11, `Expected 11 non-demo hardened public views in Migration 005, found ${views.length}`);

  for (const viewSql of views) {
    assert.match(
      viewSql,
      /WITH\s*\(\s*security_invoker\s*=\s*true\s*\)/i,
      `Public view missing security_invoker = true: ${viewSql.slice(0, 80)}`
    );
    assert.match(
      viewSql,
      /is_demo = false/i,
      `Public view missing is_demo = false filter: ${viewSql.slice(0, 80)}`
    );
  }
});

test('Public column-level grants revoke broad anon privileges and exclude internal editorial metadata', () => {
  const hardeningSql = stripSqlComments(readMigration(HARDENING_MIGRATION_FILE));

  const internalColumnsForbiddenForAnon = [
    'created_by',
    'reviewed_by',
    'reviewed_at',
    'author_profile_id',
    'profile_id',
    'approved_by',
    'approved_at',
    'uploaded_by',
    'updated_by',
    'last_publish_triggered_at',
    'author_email',
    'moderated_by',
    'moderated_at',
    'mux_upload_id',
    'mux_asset_id',
    'last_mux_event_id',
  ];

  // Every public table must explicitly REVOKE ALL ... FROM anon before granting exact columns
  for (const table of [...REQUIRED_20_TABLES, ...JOIN_TABLES]) {
    assert.match(
      hardeningSql,
      new RegExp(`REVOKE ALL ON public\\.${table} FROM anon;`, 'i'),
      `Expected explicit REVOKE ALL ON public.${table} FROM anon`
    );
  }

  // Inspect every GRANT SELECT (...) ON public.<table> TO anon statement
  const columnGrants = hardeningSql.match(
    /GRANT SELECT\s*\(([\s\S]*?)\)\s*ON public\.[a-z_]+\s+TO anon;/gi
  ) ?? [];
  assert.ok(columnGrants.length >= 23, `Expected column-level anon grants for all 23 public/join tables, found ${columnGrants.length}`);

  for (const grantStmt of columnGrants) {
    const colListMatch = grantStmt.match(/GRANT SELECT\s*\(([\s\S]*?)\)\s*ON/i);
    assert.ok(colListMatch);
    const cols = colListMatch[1]
      .split(',')
      .map((c) => c.trim().toLowerCase())
      .filter(Boolean);

    for (const forbidden of internalColumnsForbiddenForAnon) {
      assert.equal(
        cols.includes(forbidden),
        false,
        `Security violation: Internal column "${forbidden}" was granted to anon in: ${grantStmt}`
      );
    }
  }

  // Private tables must NEVER have a GRANT SELECT ... TO anon
  for (const privateTable of ['profiles', 'consultation_requests', 'activity_logs']) {
    assert.doesNotMatch(
      hardeningSql,
      new RegExp(`GRANT[\\s\\S]{0,120}?ON public\\.${privateTable}\\s+TO anon`, 'i'),
      `Private table public.${privateTable} must never be granted to anon`
    );
  }
});

test('.env.example uses modern Supabase key names only and contains zero real secrets', () => {
  const envExample = fs.readFileSync(path.join(ROOT_DIR, '.env.example'), 'utf8');

  assert.match(envExample, /^PUBLIC_SUPABASE_URL=$/m);
  assert.match(envExample, /^PUBLIC_SUPABASE_PUBLISHABLE_KEY=$/m);
  assert.match(envExample, /^SUPABASE_SECRET_KEY=$/m);

  assert.doesNotMatch(envExample, /SUPABASE_ANON_KEY/);
  assert.doesNotMatch(envExample, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.doesNotMatch(envExample, /sb_(publishable|secret)_[A-Za-z0-9]{12,}/);
  assert.doesNotMatch(envExample, /eyJhbGci/);
});

test('Supabase env validators enforce modern sb_publishable_ and sb_secret_ prefixes strictly', () => {
  const fakeLegacyJwt =
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiJ9.placeholderSignatureValue';

  assert.equal(isValidSupabaseUrl('https://demo-project.supabase.co'), true);
  assert.equal(isValidSupabaseUrl('http://127.0.0.1:54321'), true);
  assert.equal(isValidSupabaseUrl('http://example.com'), false);
  assert.equal(isValidSupabaseUrl('javascript:alert(1)'), false);

  assert.equal(isLegacyJwtKey(fakeLegacyJwt), true);
  assert.equal(isValidPublishableKey('sb_publishable_test_placeholder_01'), true);
  assert.equal(isValidPublishableKey('sb_secret_test_placeholder_01'), false);
  assert.equal(isValidPublishableKey('arbitrary-non-prefixed-string'), false);
  assert.equal(isValidPublishableKey(fakeLegacyJwt), false);

  assert.equal(isValidSecretKey('sb_secret_test_placeholder_01'), true);
  assert.equal(isValidSecretKey('sb_publishable_test_placeholder_01'), false);
  assert.equal(isValidSecretKey('arbitrary-secret-string'), false);
  assert.equal(isValidSecretKey(fakeLegacyJwt), false);

  // Reject sb_secret_, legacy JWT, and arbitrary strings in PUBLIC_SUPABASE_PUBLISHABLE_KEY
  for (const invalidPublicKey of ['sb_secret_not_allowed_here', fakeLegacyJwt, 'random-token-12345', 'sb_publishable_']) {
    assert.throws(() =>
      validatePublicSupabaseEnv({
        PUBLIC_SUPABASE_URL: 'https://demo-project.supabase.co',
        PUBLIC_SUPABASE_PUBLISHABLE_KEY: invalidPublicKey,
      })
    );
  }

  // Reject sb_publishable_, legacy JWT, and arbitrary strings in SUPABASE_SECRET_KEY
  for (const invalidSecretKey of ['sb_publishable_not_allowed_here', fakeLegacyJwt, 'random-secret-12345', 'sb_secret_']) {
    assert.throws(() =>
      validateServerSupabaseEnv({
        PUBLIC_SUPABASE_URL: 'https://demo-project.supabase.co',
        SUPABASE_SECRET_KEY: invalidSecretKey,
      })
    );
  }

  // Valid modern placeholders instantiate typed clients cleanly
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

test('Migration 006 uses storage.objects.owner_id (text) for private-documents SELECT & INSERT and avoids deprecated owner', () => {
  const storageFixSql = stripSqlComments(readMigration(STORAGE_OWNER_FIX_MIGRATION_FILE));

  const selectPolicy = storageFixSql.match(
    /CREATE POLICY "private_documents_select_admin_or_owner_lawyer"[\s\S]*?;/i
  );
  assert.ok(selectPolicy, 'Missing updated private-documents SELECT policy in Migration 006');
  assert.match(selectPolicy[0], /owner_id\s*=\s*\(SELECT auth\.uid\(\)::text\)/i);
  assert.doesNotMatch(selectPolicy[0], /\bowner\s*=/i);

  const insertPolicy = storageFixSql.match(
    /CREATE POLICY "private_documents_insert_admin_or_lawyer"[\s\S]*?;/i
  );
  assert.ok(insertPolicy, 'Missing updated private-documents INSERT policy in Migration 006');
  assert.match(insertPolicy[0], /owner_id\s*=\s*\(SELECT auth\.uid\(\)::text\)/i);
  assert.doesNotMatch(insertPolicy[0], /\bowner\s*=/i);

  // Must not weaken public-media or add anon access to private-documents
  assert.doesNotMatch(storageFixSql, /'public-media'/i);
  assert.doesNotMatch(storageFixSql, /TO\s+anon\b/i);
});

test('RLS SQL test suite covers all roles, cross-tenant owner_id isolation, spoofed upload block, and ends in ROLLBACK', () => {
  const rlsTestSql = fs.readFileSync(
    path.join(ROOT_DIR, 'supabase', 'tests', 'rls_security.sql'),
    'utf8'
  );
  const executableTestSql = stripSqlComments(rlsTestSql);

  assert.match(rlsTestSql, /TEST 1: ANON ROLE/i);
  assert.match(rlsTestSql, /TEST 2: INACTIVE AUTHENTICATED USER/i);
  assert.match(rlsTestSql, /TEST 3: EDITOR ROLE/i);
  assert.match(rlsTestSql, /TEST 4A: LAWYER 1 ROLE/i);
  assert.match(rlsTestSql, /TEST 4B: LAWYER 2 CROSS-TENANT/i);
  assert.match(rlsTestSql, /TEST 5: REVIEWER ROLE/i);
  assert.match(rlsTestSql, /TEST 6: ADMIN ROLE/i);
  assert.match(executableTestSql, /owner_id/i);
  assert.doesNotMatch(executableTestSql, /INSERT INTO storage\.objects\s*\([^)]*\bowner\b/i);
  assert.match(rlsTestSql, /private-documents/i);
  assert.match(rlsTestSql, /public-media/i);
  assert.match(rlsTestSql, /ROLLBACK;/i);
});

test('syncPublicEnvFile bridges ONLY PUBLIC_SUPABASE_URL and PUBLIC_SUPABASE_PUBLISHABLE_KEY into .env.local and excludes server secrets', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mizan-env-bridge-'));
  try {
    const result = syncPublicEnvFile({
      rootDir: tmpDir,
      sourceEnv: {
        PUBLIC_SUPABASE_URL: 'https://demo-project.supabase.co',
        PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_unit_test_placeholder',
        SUPABASE_SECRET_KEY: 'sb_secret_must_never_be_copied',
        TURNSTILE_SECRET_KEY: 'turnstile_secret_must_never_be_copied',
        MUX_TOKEN_SECRET: 'mux_secret_must_never_be_copied',
        GEMINI_API_KEY: 'gemini_must_never_be_copied',
        DEPLOY_BUILD_HOOK_URL: 'https://api.vercel.com/hook',
      },
    });

    assert.equal(result.written, true);
    assert.equal(result.hasUrl, true);
    assert.equal(result.hasPublishableKey, true);

    const written = fs.readFileSync(path.join(tmpDir, '.env.local'), 'utf8');
    assert.match(written, /^PUBLIC_SUPABASE_URL=https:\/\/demo-project\.supabase\.co$/m);
    assert.match(
      written,
      /^PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_unit_test_placeholder$/m,
    );
    assert.doesNotMatch(written, /SUPABASE_SECRET_KEY|sb_secret_must_never_be_copied/);
    assert.doesNotMatch(written, /TURNSTILE_SECRET_KEY|MUX_TOKEN_SECRET|GEMINI_API_KEY|DEPLOY_BUILD_HOOK_URL/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('inspectPublicSupabaseEnv accurately diagnoses missing or malformed keys without leaking values', () => {
  const invalidFormat = inspectPublicSupabaseEnv({
    PUBLIC_SUPABASE_URL: 'https://demo-project.supabase.co',
    PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'not-a-sb-publishable-value.12345',
  });
  assert.equal(invalidFormat.configured, false);
  assert.equal(invalidFormat.hasUrl, true);
  assert.equal(invalidFormat.urlValid, true);
  assert.equal(invalidFormat.hasPublishableKey, true);
  assert.equal(invalidFormat.publishableKeyValidFormat, false);
  assert.equal(invalidFormat.issue, 'invalid_key_format');

  const valid = inspectPublicSupabaseEnv({
    PUBLIC_SUPABASE_URL: 'https://demo-project.supabase.co',
    PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_valid_placeholder_key',
  });
  assert.equal(valid.configured, true);
  assert.equal(valid.issue, 'none');
});



test('Migration 007 exposes only an atomic rate-limit RPC to service_role', () => {
  const rateLimitSql = stripSqlComments(readMigration(RATE_LIMIT_MIGRATION_FILE));

  assert.match(rateLimitSql, /CREATE TABLE IF NOT EXISTS public\.public_rate_limit_windows/i);
  assert.match(rateLimitSql, /ALTER TABLE public\.public_rate_limit_windows ENABLE ROW LEVEL SECURITY/i);
  assert.match(
    rateLimitSql,
    /REVOKE ALL ON TABLE public\.public_rate_limit_windows\s+FROM PUBLIC, anon, authenticated, service_role/i,
  );
  assert.match(
    rateLimitSql,
    /FUNCTION public\.consume_public_rate_limit\([\s\S]*?SECURITY DEFINER\s+SET search_path = ''/i,
  );
  assert.match(rateLimitSql, /FOR UPDATE/i);
  assert.match(
    rateLimitSql,
    /REVOKE ALL ON FUNCTION public\.consume_public_rate_limit\(text, text, integer, integer\)\s+FROM PUBLIC, anon, authenticated/i,
  );
  assert.match(
    rateLimitSql,
    /GRANT EXECUTE ON FUNCTION public\.consume_public_rate_limit\(text, text, integer, integer\)\s+TO service_role/i,
  );
  assert.doesNotMatch(
    rateLimitSql,
    /GRANT EXECUTE ON FUNCTION public\.consume_public_rate_limit[\s\S]*?TO\s+(?:anon|authenticated)/i,
  );
});



test('Migration 010 restricts authenticated access to the internal Mux digest while preserving safe column reads', () => {
  const privilegeSql = stripSqlComments(readMigration(VIDEO_DIGEST_PRIVILEGE_MIGRATION_FILE));

  assert.match(
    privilegeSql,
    /REVOKE SELECT ON TABLE public\.educational_videos\s+FROM authenticated/i,
  );
  assert.match(
    privilegeSql,
    /REVOKE SELECT \(last_mux_event_digest\)\s+ON TABLE public\.educational_videos\s+FROM authenticated/i,
  );
  assert.match(
    privilegeSql,
    /column_name <> 'last_mux_event_digest'/i,
  );
  assert.match(
    privilegeSql,
    /GRANT SELECT \(%s\) ON TABLE public\.educational_videos TO authenticated/i,
    'Authenticated users should retain column-scoped access to non-digest columns',
  );
  assert.doesNotMatch(
    privilegeSql,
    /GRANT SELECT ON TABLE public\.educational_videos\s+TO authenticated/i,
    'Migration 010 must not restore table-wide SELECT for authenticated',
  );
});

test('Migration 008 preserves Mux event ID and ID-less digest separately without public exposure', () => {
  const muxDigestSql = stripSqlComments(readMigration(MUX_DIGEST_MIGRATION_FILE));

  assert.match(
    muxDigestSql,
    /ALTER TABLE public\.educational_videos\s+ADD COLUMN IF NOT EXISTS last_mux_event_digest text/i,
  );
  assert.match(
    muxDigestSql,
    /REVOKE SELECT \(last_mux_event_digest\)\s+ON TABLE public\.educational_videos\s+FROM PUBLIC, anon, authenticated/i,
  );

  const databaseTypes = fs.readFileSync(path.join(ROOT_DIR, 'src/types/supabase.ts'), 'utf8');
  assert.match(databaseTypes, /last_mux_event_digest: string \| null/);
  assert.match(
    databaseTypes,
    /'mux_upload_id' \| 'mux_asset_id' \| 'last_mux_event_id' \| 'last_mux_event_digest' \| 'status'/,
    'The public educational video view must omit the internal event digest column',
  );
});
