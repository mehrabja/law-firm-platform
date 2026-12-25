import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  buildTiptapHeadingId,
  extractArticleToc,
  filterContentItems,
  getPublishedItems,
  paginateItems,
  validateConsultationForm,
} from './contentUtils.ts';
import { buildCanonicalUrl, PRELAUNCH_MODE, shouldNoIndex } from './config.ts';
import {
  mergeSiteSettingsRow,
  parseSitePageSections,
} from './repositories/siteSettingsMapper.ts';
import { PUBLIC_CATEGORY_SELECT_COLUMNS, PUBLIC_TAG_SELECT_COLUMNS } from './repositories/publicContent.ts';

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

test('extractArticleToc extracts Tiptap JSON headings consistently with buildTiptapHeadingId', () => {
  const doc = {
    type: 'doc' as const,
    content: [
      {
        type: 'heading' as const,
        attrs: { level: 2 as const },
        content: [{ type: 'text' as const, text: 'چارچوب قرارداد سهامداران' }],
      },
      {
        type: 'paragraph' as const,
        content: [{ type: 'text' as const, text: 'توضیح تکمیلی' }],
      },
      {
        type: 'heading' as const,
        attrs: { level: 3 as const },
        content: [{ type: 'text' as const, text: 'شروط انتقال سهام' }],
      },
    ],
  };

  const toc = extractArticleToc([], doc);
  assert.equal(toc.length, 2);
  assert.equal(toc[0]?.id, buildTiptapHeadingId(doc.content[0]!, 0));
  assert.equal(toc[1]?.level, 3);
  assert.equal(toc[1]?.id, buildTiptapHeadingId(doc.content[2]!, 2));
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

test('mergeSiteSettingsRow(null) returns honest unconfigured state without fabricated business info', () => {
  const config = mergeSiteSettingsRow(null);
  assert.equal(config.isConfigured, false);
  assert.equal(config.brandName, '');
  assert.equal(config.brandEnglish, '');
  assert.equal(config.tagline, '');
  assert.equal(config.disclaimer, '');
  assert.equal(config.contact.phoneDisplay, '');
  assert.equal(config.contact.email, '');
  assert.equal(config.contact.address, '');
  assert.equal(config.socialLinks.length, 0);
  assert.ok(config.missingFields.includes('brand_name_fa'));
});

test('parseSitePageSections extracts highlights, rich bodyDoc, and drops unsafe links/images', () => {
  const parsed = parseSitePageSections([
    {
      type: 'firm_intro',
      key: 'firm_intro',
      title: 'رویکرد حقوقی',
      items: ['نکته نخست', 'نکته دوم'],
      primaryCta: { label: 'امن', href: '/about' },
      secondaryCta: { label: 'ناامن', href: 'javascript:alert(1)' },
      imageUrl: 'javascript:alert(2)',
    },
    {
      type: 'rich_text',
      body_json: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'متن صفحه' }] }],
      },
    },
  ]);

  assert.equal(parsed.sections.length, 2);
  assert.deepEqual(parsed.sections[0]?.highlights, ['نکته نخست', 'نکته دوم']);
  assert.equal(parsed.sections[0]?.primaryCta?.href, '/about');
  assert.equal(parsed.sections[0]?.secondaryCta, undefined);
  assert.equal(parsed.sections[0]?.imageUrl, undefined);
  assert.equal(parsed.bodyDoc?.type, 'doc');
});

test('Source files contain zero legacy @/data or @/lib/content static data imports', () => {
  const srcRoot = path.resolve(process.cwd(), 'src');
  assert.equal(fs.existsSync(path.join(srcRoot, 'data')), true);
  assert.deepEqual(
    fs.readdirSync(path.join(srcRoot, 'data')).filter((entry) => entry !== '.gitkeep'),
    [],
  );
  assert.equal(fs.existsSync(path.join(srcRoot, 'lib', 'content.ts')), false);

  const collectedFiles: string[] = [];
  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (/\.(astro|ts|tsx|mjs|js)$/.test(entry.name)) {
        collectedFiles.push(fullPath);
      }
    }
  }
  walk(srcRoot);

  const forbiddenImportPattern = /from\s+['"](?:@\/data\/|\.\.\/data\/|\.\.\/\.\.\/data\/|@\/lib\/content['"])/;
  for (const filePath of collectedFiles) {
    if (filePath.endsWith('content.test.ts')) continue;
    const content = fs.readFileSync(filePath, 'utf8');
    assert.equal(
      forbiddenImportPattern.test(content),
      false,
      `Legacy static data import found in ${path.relative(srcRoot, filePath)}`,
    );
  }
});


test('public category/tag snapshot reads use only anon-granted columns', () => {
  assert.equal(
    PUBLIC_CATEGORY_SELECT_COLUMNS,
    'id, slug, name, description, scope, sort_order, is_demo',
  );
  assert.equal(PUBLIC_TAG_SELECT_COLUMNS, 'id, slug, name, is_demo');

  const hardeningSql = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261203000005_phase4_security_hardening.sql'),
    'utf8',
  );
  assert.match(
    hardeningSql,
    /GRANT SELECT\s*\(\s*id, slug, name, description, scope, sort_order, is_demo\s*\) ON public\.categories TO anon;/i,
  );
  assert.match(
    hardeningSql,
    /GRANT SELECT\s*\(\s*id, slug, name, is_demo\s*\) ON public\.tags TO anon;/i,
  );
});


test('public snapshot fails closed when any Supabase read query errors', () => {
  const repositorySource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/lib/repositories/publicContent.ts'),
    'utf8',
  );
  for (const source of [
    'categories', 'tags', 'public_site_settings', 'public_pages',
    'public_practice_areas', 'public_lawyers', 'public_legal_articles',
    'public_blog_posts', 'public_educational_videos', 'public_faqs',
    'public_offices', 'public_testimonials', 'public_case_studies',
    'public_comments', 'media_metadata', 'article_tags', 'blog_tags',
    'article_practice_areas', 'lawyer_practice_areas', 'video_practice_areas',
    'video_related_articles',
  ]) {
    assert.ok(
      repositorySource.includes(`['${source}',`),
      `Missing read-error check for ${source}`,
    );
  }
  assert.ok(repositorySource.includes('const failedSources = queryErrors.filter'));
});