import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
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
  // Admin sees all 14 sections
  assert.equal(getVisibleSectionsForRole('admin').length, 14);
  assert.equal(canRoleAccessSection('admin', 'users'), true);
  assert.equal(canRoleAccessSection('admin', 'settings'), true);
  assert.equal(canRoleAccessSection('admin', 'consultations'), true);

  // Editor cannot access consultations, users, or settings
  assert.equal(canRoleAccessSection('editor', 'articles'), true);
  assert.equal(canRoleAccessSection('editor', 'categories'), true);
  assert.equal(canRoleAccessSection('editor', 'consultations'), false);
  assert.equal(canRoleAccessSection('editor', 'users'), false);
  assert.equal(canRoleAccessSection('editor', 'settings'), false);

  // Lawyer can access own content + assigned consultations + media, not users/settings/categories/comments
  assert.equal(canRoleAccessSection('lawyer', 'consultations'), true);
  assert.equal(canRoleAccessSection('lawyer', 'articles'), true);
  assert.equal(canRoleAccessSection('lawyer', 'media'), true);
  assert.equal(canRoleAccessSection('lawyer', 'users'), false);
  assert.equal(canRoleAccessSection('lawyer', 'settings'), false);
  assert.equal(canRoleAccessSection('lawyer', 'comments'), false);

  // Reviewer has read-only review sections, never consultations/users/settings/media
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

test('validates Persian login, forgot-password, and password-recovery inputs', () => {
  const emptyLogin = validateLoginInput('', '');
  assert.equal(emptyLogin.isValid, false);
  assert.ok(emptyLogin.emailError);
  assert.ok(emptyLogin.passwordError);

  const invalidEmail = validateEmailAddress('not-an-email');
  assert.ok(invalidEmail);
  assert.equal(validateEmailAddress('counsel@mizanlaw.ir'), null);

  const validLogin = validateLoginInput('counsel@mizanlaw.ir', 'secure123');
  assert.equal(validLogin.isValid, true);
  assert.equal(validLogin.emailError, null);
  assert.equal(validLogin.passwordError, null);

  const shortRecovery = validatePasswordUpdate('short', 'short');
  assert.equal(shortRecovery.isValid, false);
  assert.ok(shortRecovery.passwordError);

  const mismatchRecovery = validatePasswordUpdate('StrongPass1234', 'DifferentPass1234');
  assert.equal(mismatchRecovery.isValid, false);
  assert.ok(mismatchRecovery.confirmError);

  const validRecovery = validatePasswordUpdate('StrongPass1234', 'StrongPass1234');
  assert.equal(validRecovery.isValid, true);
});

test('maps Supabase Auth errors to safe Persian messages and detects expired sessions', () => {
  assert.equal(isSessionExpiredError({ status: 401, message: 'JWT expired' }), true);
  assert.equal(isSessionExpiredError({ code: 'refresh_token_not_found' }), true);
  assert.equal(isSessionExpiredError({ message: 'Invalid login credentials' }), false);

  const expiredMsg = mapAuthErrorToPersian({ status: 401, message: 'JWT expired' });
  assert.match(expiredMsg, /منقضی/);

  const invalidCredsMsg = mapAuthErrorToPersian({
    message: 'Invalid login credentials',
  });
  assert.match(invalidCredsMsg, /ایمیل یا رمز عبور نادرست/);
  assert.doesNotMatch(invalidCredsMsg, /Invalid login credentials/i);

  const rateLimitMsg = mapAuthErrorToPersian({ status: 429 });
  assert.match(rateLimitMsg, /بیش از حد مجاز/);
});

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
  assert.ok(adminSourceFiles.length >= 8, 'Expected modular admin source files');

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
