import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildAbsoluteAssetUrl,
  buildCanonicalUrl,
  buildRobotsTxt,
  DEFAULT_SITE_CANONICAL_BASE,
  resolveCanonicalBase,
  resolvePrelaunchMode,
  shouldNoIndex,
} from '../config';
import {
  buildArticleSchema,
  buildAttorneySchema,
  buildBreadcrumbListSchema,
  buildFaqPageSchema,
  buildLegalServiceSchema,
  buildPracticeAreaSchema,
  buildVideoObjectSchema,
  buildWebSiteSchema,
  formatDurationIso8601,
  serializeJsonLd,
} from './structuredData';
import type { SiteConfig } from '../../types/content';
import { shouldApplyScrollReveal } from '../motion/editorialMotion';

const TEST_SITE_CONFIG: SiteConfig = {
  isConfigured: true,
  missingFields: [],
  brandName: 'دفتر حقوقی آزمایشی',
  brandEnglish: 'Sample Law Chambers',
  tagline: 'مشاوره حقوقی تخصصی و داوری تجاری',
  demoNotice: '',
  prelaunchMode: true,
  commentsEnabled: false,
  consultationCta: { label: 'درخواست مشاوره', href: '/consultation' },
  contact: {
    phoneDisplay: '+982100000000',
    phoneHref: 'tel:+982100000000',
    email: 'info@example-lawfirm.ir',
    address: 'تهران، خیابان نمونه',
    hours: 'شنبه تا چهارشنبه ۹ تا ۱۷',
  },
  headerLinks: [],
  footerSummary: '',
  footerSecondaryLinks: [],
  legalLinks: [],
  socialLinks: [],
  disclaimer: 'اطلاعیه حقوقی آزمایشی',
  copyright: '© دفتر حقوقی آزمایشی',
};

test('resolvePrelaunchMode defaults safely to true and only disables on explicit false', () => {
  assert.equal(resolvePrelaunchMode({}), true);
  assert.equal(resolvePrelaunchMode({ PUBLIC_PRELAUNCH_MODE: 'true' }), true);
  assert.equal(resolvePrelaunchMode({ PUBLIC_PRELAUNCH_MODE: 'invalid' }), true);
  assert.equal(resolvePrelaunchMode({ PUBLIC_PRELAUNCH_MODE: 'false' }), false);
  assert.equal(resolvePrelaunchMode({ PUBLIC_PRELAUNCH_MODE: '0' }), false);
});

test('resolveCanonicalBase validates URLs and falls back safely', () => {
  assert.equal(resolveCanonicalBase({}), DEFAULT_SITE_CANONICAL_BASE);
  assert.equal(
    resolveCanonicalBase({ PUBLIC_SITE_URL: 'https://mizan-law.ir/some/path/' }),
    'https://mizan-law.ir',
  );
  assert.equal(
    resolveCanonicalBase({ PUBLIC_SITE_URL: 'javascript:alert(1)' }),
    DEFAULT_SITE_CANONICAL_BASE,
  );
  assert.equal(
    buildCanonicalUrl('/articles/test/', 'https://mizan-law.ir/'),
    'https://mizan-law.ir/articles/test',
  );
  assert.equal(
    buildAbsoluteAssetUrl('/og-default.svg', 'https://mizan-law.ir'),
    'https://mizan-law.ir/og-default.svg',
  );
  assert.equal(
    buildAbsoluteAssetUrl('https://cdn.example.com/a.webp', 'https://mizan-law.ir'),
    'https://cdn.example.com/a.webp',
  );
});

test('shouldNoIndex and buildRobotsTxt enforce prelaunch safety vs production crawling rules', () => {
  assert.equal(shouldNoIndex(false, true), true);
  assert.equal(shouldNoIndex(true, false), true);
  assert.equal(shouldNoIndex(false, false), false);

  const prelaunchRobots = buildRobotsTxt({
    prelaunchMode: true,
    canonicalBase: 'https://mizan-law.ir',
  });
  assert.match(prelaunchRobots, /Disallow: \/\n/);
  assert.doesNotMatch(prelaunchRobots, /Sitemap:/);

  const prodRobots = buildRobotsTxt({
    prelaunchMode: false,
    canonicalBase: 'https://mizan-law.ir',
  });
  assert.match(prodRobots, /Allow: \//);
  assert.match(prodRobots, /Disallow: \/admin\n/);
  assert.match(prodRobots, /Disallow: \/api\/\n/);
  assert.match(prodRobots, /Disallow: \/\.netlify\/\n/);
  assert.match(prodRobots, /Sitemap: https:\/\/mizan-law\.ir\/sitemap-index\.xml/);
});

test('formatDurationIso8601 handles Persian digits, mm:ss, hh:mm:ss, and numeric seconds', () => {
  assert.equal(formatDurationIso8601('14:25'), 'PT14M25S');
  assert.equal(formatDurationIso8601('۱۴:۰۵'), 'PT14M5S');
  assert.equal(formatDurationIso8601('1:05:10'), 'PT1H5M10S');
  assert.equal(formatDurationIso8601(125), 'PT2M5S');
  assert.equal(formatDurationIso8601('PT8M30S'), 'PT8M30S');
  assert.equal(formatDurationIso8601('00:00'), undefined);
  assert.equal(formatDurationIso8601('invalid'), undefined);
});

test('serializeJsonLd escapes closing script sequences and HTML characters against XSS', () => {
  const malicious = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: 'تست </script><script>alert(1)</script> & بررسی',
  };
  const serialized = serializeJsonLd(malicious);
  assert.doesNotMatch(serialized, /<\/script>/i);
  assert.match(serialized, /\\u003c\/script\\u003e/);
  assert.match(serialized, /\\u0026/);
  const parsed = JSON.parse(serialized) as Record<string, unknown>;
  assert.equal(parsed.headline, malicious.headline);
});

test('JSON-LD builders produce valid Schema.org graphs for all entity types', () => {
  const base = 'https://mizan-law.ir';

  const webSite = buildWebSiteSchema(TEST_SITE_CONFIG, base);
  assert.equal(webSite['@type'], 'WebSite');
  assert.equal(webSite.inLanguage, 'fa-IR');

  const legalService = buildLegalServiceSchema(TEST_SITE_CONFIG, [], base);
  assert.equal(legalService['@type'], 'LegalService');
  assert.equal(legalService.url, 'https://mizan-law.ir/');

  const breadcrumbs = buildBreadcrumbListSchema(
    [
      { label: 'صفحه اصلی', href: '/' },
      { label: 'مقالات', href: '/articles' },
      { label: 'مقاله نمونه' },
    ],
    '/articles/sample',
    base,
  );
  assert.equal(breadcrumbs['@type'], 'BreadcrumbList');
  const listItems = breadcrumbs.itemListElement as Array<Record<string, unknown>>;
  assert.equal(listItems.length, 3);
  assert.equal(listItems[2]?.item, 'https://mizan-law.ir/articles/sample');

  const practice = buildPracticeAreaSchema(
    {
      id: 'pa-1',
      slug: 'corporate-law',
      index: 1,
      title: 'حقوق شرکت‌ها',
      englishSubtitle: 'Corporate Law',
      summary: 'مشاوره حقوق شرکت‌ها',
      intro: 'مقدمه',
      scopeOfServices: [],
      keyDeliverables: [],
      mattersHandled: [],
      firmApproach: [],
      faqs: [],
      lawyerIds: [],
      relatedArticleIds: [],
      relatedVideoIds: [],
      editorialLayout: 'split',
      cover: { alt: 'تصویر', remoteSrc: 'https://cdn.example.com/pa.jpg' },
      seoTitle: 'حقوق شرکت‌ها',
      seoDescription: 'توضیح سئو حقوق شرکت‌ها',
      featured: true,
      publishedAt: '۱۴۰۴/۰۱/۰۱',
      publishedIso: '2025-03-21',
      status: 'published',
      isDemo: false,
    },
    TEST_SITE_CONFIG.brandName,
    base,
  );
  assert.equal(practice['@type'], 'Service');
  assert.equal(practice.image, 'https://cdn.example.com/pa.jpg');

  const attorney = buildAttorneySchema(
    {
      id: 'l-1',
      slug: 'sample-lawyer',
      fullName: 'وکیل نمونه',
      englishName: 'Sample Lawyer',
      role: 'وکیل پایه یک',
      seniorityLabel: 'شریک ارشد',
      shortBio: 'توضیح کوتاه',
      fullBio: [],
      practiceAreaIds: [],
      education: [],
      experience: [],
      memberships: [],
      languages: ['فارسی', 'انگلیسی'],
      portrait: { alt: 'پرتره' },
      seoTitle: 'وکیل نمونه',
      seoDescription: 'پروفایل وکیل',
      focusAreas: ['حقوق شرکت‌ها'],
      featured: true,
      publishedAt: '۱۴۰۴/۰۱/۰۱',
      publishedIso: '2025-03-21',
      status: 'published',
      isDemo: true,
    },
    TEST_SITE_CONFIG.brandName,
    ['حقوق شرکت‌ها'],
    base,
  );
  assert.equal(attorney['@type'], 'Attorney');
  assert.deepEqual(attorney.knowsAbout, ['حقوق شرکت‌ها']);

  const article = buildArticleSchema({
    schemaType: 'Article',
    article: {
      id: 'a-1',
      slug: 'shareholder-agreements',
      title: 'قرارداد سهامداران',
      subtitle: 'تحلیل جامع',
      excerpt: 'خلاصه',
      categoryId: 'cat-1',
      tagIds: [],
      practiceAreaIds: [],
      authorId: 'l-1',
      publishedAt: '۱۴۰۴/۰۱/۰۱',
      publishedIso: '2025-03-21',
      readingMinutes: 8,
      featured: true,
      cover: { alt: 'کاور' },
      keyTakeaways: [],
      body: [],
      legalDisclaimer: '',
      seoTitle: 'قرارداد سهامداران',
      seoDescription: 'توضیح مقاله',
      status: 'published',
      isDemo: false,
    },
    pathname: '/articles/shareholder-agreements',
    brandName: TEST_SITE_CONFIG.brandName,
    canonicalBase: base,
  });
  assert.equal(article['@type'], 'Article');
  assert.equal(article.datePublished, '2025-03-21');

  const video = buildVideoObjectSchema({
    video: {
      id: 'v-1',
      slug: 'commercial-arbitration',
      title: 'داوری تجاری',
      summary: 'خلاصه نشست',
      description: 'توضیح نشست',
      categoryId: 'cat-1',
      practiceAreaIds: [],
      presenterId: 'l-1',
      duration: '۱۲:۳۰',
      durationSeconds: 750,
      publishedAt: '۱۴۰۴/۰۱/۱۰',
      publishedIso: '2025-03-30',
      featured: true,
      cover: { alt: 'کاور ویدئو' },
      keyTakeaways: [],
      relatedArticleIds: [],
      mux: {
        status: 'ready',
        playbackId: 'AbCdEfGh123456',
        note: '',
      },
      seoTitle: 'داوری تجاری',
      seoDescription: 'توضیح سئو ویدئو',
      status: 'published',
      isDemo: false,
    },
    brandName: TEST_SITE_CONFIG.brandName,
    canonicalBase: base,
  });
  assert.equal(video['@type'], 'VideoObject');
  assert.equal(video.duration, 'PT12M30S');
  assert.equal(video.contentUrl, 'https://stream.mux.com/AbCdEfGh123456.m3u8');

  const faq = buildFaqPageSchema([
    { question: 'پرسش اول؟', answer: 'پاسخ اول.' },
    { question: 'پرسش دوم؟', answer: 'پاسخ دوم.' },
  ]);
  assert.equal(faq['@type'], 'FAQPage');
  assert.equal((faq.mainEntity as unknown[]).length, 2);
});

test('shouldApplyScrollReveal enforces prefers-reduced-motion and LCP above-the-fold protection', () => {
  assert.equal(
    shouldApplyScrollReveal({ prefersReducedMotion: true, isAboveFold: false }),
    false,
  );
  assert.equal(
    shouldApplyScrollReveal({ prefersReducedMotion: false, isAboveFold: true }),
    false,
  );
  assert.equal(
    shouldApplyScrollReveal({ prefersReducedMotion: false, isEagerLcpImage: true }),
    false,
  );
  assert.equal(
    shouldApplyScrollReveal({
      prefersReducedMotion: false,
      isAboveFold: false,
      isEagerLcpImage: false,
    }),
    true,
  );
});

test('Admin route stays strictly noindex and isolated from public View Transitions', () => {
  const adminPagePath = path.resolve(process.cwd(), 'src/pages/admin/index.astro');
  const adminSource = fs.readFileSync(adminPagePath, 'utf8');
  assert.match(adminSource, /noIndex=\{true\}/);
  assert.doesNotMatch(adminSource, /enableViewTransitions=\{true\}/);
  assert.doesNotMatch(adminSource, /PublicLayout/);
});
