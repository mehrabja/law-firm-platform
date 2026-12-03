import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractArticleToc,
  filterContentItems,
  getPublishedItems,
  paginateItems,
  validateConsultationForm,
} from './contentUtils.ts';
import { buildCanonicalUrl, PRELAUNCH_MODE, shouldNoIndex } from './config.ts';

test('PRELAUNCH_MODE enforces noindex centrally by default', () => {
  assert.equal(PRELAUNCH_MODE, true);
  assert.equal(shouldNoIndex(false), true);
  assert.equal(shouldNoIndex(true), true);
  assert.equal(buildCanonicalUrl('/articles/'), 'https://example-lawfirm.ir/articles');
  assert.equal(buildCanonicalUrl('/'), 'https://example-lawfirm.ir/');
});

test('getPublishedItems filters out draft, in_review, and archived entities', () => {
  const sample = [
    {
      id: '1',
      slug: 'a',
      status: 'published' as const,
      publishedAt: '۱۴۰۵/۰۱/۰۱',
      publishedIso: '2026-03-21',
      seoTitle: 'A',
      seoDescription: 'A',
      isDemo: true,
    },
    {
      id: '2',
      slug: 'b',
      status: 'draft' as const,
      publishedAt: '۱۴۰۵/۰۱/۰۱',
      publishedIso: '2026-03-21',
      seoTitle: 'B',
      seoDescription: 'B',
      isDemo: true,
    },
    {
      id: '3',
      slug: 'c',
      status: 'archived' as const,
      publishedAt: '۱۴۰۵/۰۱/۰۱',
      publishedIso: '2026-03-21',
      seoTitle: 'C',
      seoDescription: 'C',
      isDemo: true,
    },
  ];
  const result = getPublishedItems(sample);
  assert.equal(result.length, 1);
  assert.equal(result[0]?.id, '1');
});

test('extractArticleToc returns only heading blocks with levels and ids', () => {
  const toc = extractArticleToc([
    { type: 'heading', level: 2, id: 'sec-1', text: 'بخش نخست' },
    { type: 'paragraph', text: 'متن نمونه' },
    { type: 'heading', level: 3, id: 'sec-1-1', text: 'زیربخش نخست' },
    { type: 'quote', text: 'نقل قول نمونه' },
  ]);
  assert.deepEqual(toc, [
    { id: 'sec-1', text: 'بخش نخست', level: 2 },
    { id: 'sec-1-1', text: 'زیربخش نخست', level: 3 },
  ]);
});

test('filterContentItems supports Persian search query, category, and tag filters', () => {
  const items = [
    {
      title: 'توافق‌نامه سهامداران',
      excerpt: 'پیشگیری از اختلاف شرکا',
      categorySlug: 'corporate-law',
      tagSlugs: ['shareholders-agreement', 'corporate-governance'],
    },
    {
      title: 'اصول شرط داوری',
      excerpt: 'تنظیم شرط داوری تجاری',
      categorySlug: 'arbitration-disputes',
      tagSlugs: ['arbitration-clause'],
    },
  ];

  assert.equal(filterContentItems(items, { categorySlug: 'corporate-law' }).length, 1);
  assert.equal(filterContentItems(items, { tagSlug: 'arbitration-clause' }).length, 1);
  assert.equal(filterContentItems(items, { query: 'سهامداران' }).length, 1);
  assert.equal(filterContentItems(items, { query: 'داوری', categorySlug: 'corporate-law' }).length, 0);
});

test('paginateItems clamps page boundaries and calculates hasMore', () => {
  const list = [1, 2, 3, 4, 5, 6, 7];
  const page1 = paginateItems(list, 1, 3);
  assert.deepEqual(page1.items, [1, 2, 3]);
  assert.equal(page1.totalPages, 3);
  assert.equal(page1.hasMore, true);

  const page3 = paginateItems(list, 99, 3);
  assert.equal(page3.currentPage, 3);
  assert.deepEqual(page3.items, [7]);
  assert.equal(page3.hasMore, false);
});

test('validateConsultationForm enforces required fields and confidentiality acknowledgement', () => {
  const invalid = validateConsultationForm({
    fullName: 'ع',
    phone: '123',
    email: 'invalid-email',
    practiceArea: '',
    contactMethod: '',
    summary: 'کوتاه',
    confidentialityAccepted: false,
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.fullName);
  assert.ok(invalid.errors.phone);
  assert.ok(invalid.errors.email);
  assert.ok(invalid.errors.practiceArea);
  assert.ok(invalid.errors.contactMethod);
  assert.ok(invalid.errors.summary);
  assert.ok(invalid.errors.confidentialityAccepted);

  const valid = validateConsultationForm({
    fullName: 'علیرضا محمدی',
    phone: '+989120000000',
    email: 'client@example.ir',
    practiceArea: 'corporate-law',
    contactMethod: 'phone',
    summary: 'نیاز به مشاوره اولیه درباره تنظیم توافق‌نامه سهامداران و اصلاح اساسنامه شرکت داریم.',
    confidentialityAccepted: true,
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, {});
});
