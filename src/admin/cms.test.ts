import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  EMPTY_TIPTAP_DOC,
  estimateReadingMinutesFromTiptap,
  extractPlainTextFromTiptap,
  isSafeHref,
  isSafeImageSrc,
  normalizeTiptapDoc,
  tiptapDocHasContent,
} from '../lib/richText.ts';
import {
  buildStorageObjectPath,
  canProfileCreateEntity,
  canProfileDeleteEntity,
  canProfileEditEntity,
  canProfilePublishOrArchive,
  formatFileSizeFa,
  getAllowedTargetStatuses,
  isValidCmsSlug,
  PRIVATE_DOCUMENT_MAX_BYTES,
  PUBLIC_MEDIA_MAX_BYTES,
  slugifyText,
  validateMediaUploadFile,
} from './cmsUtils.ts';
import type { AdminUserProfile } from './types.ts';

function makeProfile(
  role: AdminUserProfile['role'],
  id = 'user-1',
  lawyerId: string | null = null,
): AdminUserProfile {
  return {
    id,
    fullName: 'کاربر آزمایشی',
    email: `${role}@mizanlaw.ir`,
    role,
    isActive: true,
    avatarUrl: null,
    lawyerId,
  };
}

function collectFilesRecursive(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursive(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

/* =========================== 1. RICH TEXT SANITIZATION =========================== */

test('richText: safely normalizes valid Persian Tiptap documents and preserves allowed marks', () => {
  const input = {
    type: 'doc',
    content: [
      {
        type: 'heading',
        attrs: { level: 2, textAlign: 'right' },
        content: [{ type: 'text', text: 'مسئولیت قراردادی در حقوق ایران' }],
      },
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'مطالعه بیشتر',
            marks: [
              { type: 'bold' },
              { type: 'link', attrs: { href: 'https://mizanlaw.ir/articles/contracts' } },
            ],
          },
        ],
      },
      {
        type: 'image',
        attrs: {
          src: 'https://cdn.example.com/media/office.webp',
          alt: 'دفتر موسسه',
        },
      },
    ],
  };

  const normalized = normalizeTiptapDoc(input);
  assert.equal(normalized.type, 'doc');
  assert.equal(normalized.content.length, 3);
  assert.equal(tiptapDocHasContent(normalized), true);
  assert.match(extractPlainTextFromTiptap(normalized), /مسئولیت قراردادی/);
  assert.ok(estimateReadingMinutesFromTiptap(normalized) >= 1);
});

test('richText: strips unsafe URLs, unknown nodes, and XSS payloads from stored JSON', () => {
  assert.equal(isSafeHref('javascript:alert(1)'), false);
  assert.equal(isSafeHref('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeHref('vbscript:msgbox(1)'), false);
  assert.equal(isSafeHref('https://mizanlaw.ir/contact'), true);
  assert.equal(isSafeHref('/practice-areas/corporate'), true);
  assert.equal(isSafeHref('mailto:info@mizanlaw.ir'), true);

  assert.equal(isSafeImageSrc('javascript:alert(1)'), false);
  assert.equal(isSafeImageSrc('data:image/svg+xml,<svg onload=alert(1)>'), false);
  assert.equal(isSafeImageSrc('https://cdn.example.com/img.png'), true);
  assert.equal(isSafeImageSrc('/images/office.webp'), true);

  const malicious = {
    type: 'doc',
    content: [
      { type: 'script', content: [{ type: 'text', text: 'alert(1)' }] },
      { type: 'rawHtml', attrs: { html: '<img src=x onerror=alert(1)>' } },
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'کلیک خطرناک',
            marks: [
              { type: 'link', attrs: { href: 'javascript:alert(document.cookie)' } },
              { type: 'unknownMark' },
            ],
          },
        ],
      },
      {
        type: 'image',
        attrs: { src: 'javascript:alert(1)', alt: 'bad' },
      },
    ],
  };

  const sanitized = normalizeTiptapDoc(malicious);
  assert.equal(sanitized.content.length, 1);
  assert.equal(sanitized.content[0]?.type, 'paragraph');
  const firstText = sanitized.content[0]?.content?.[0];
  assert.equal(firstText?.text, 'کلیک خطرناک');
  assert.equal(firstText?.marks, undefined);
});

test('richText: falls back to EMPTY_TIPTAP_DOC for invalid input and wraps plain strings as safe text nodes', () => {
  assert.deepEqual(normalizeTiptapDoc(null), EMPTY_TIPTAP_DOC);
  assert.deepEqual(normalizeTiptapDoc({}), EMPTY_TIPTAP_DOC);
  const fromString = normalizeTiptapDoc('raw <b>html</b>');
  assert.equal(fromString.content[0]?.type, 'paragraph');
  assert.equal(fromString.content[0]?.content?.[0]?.type, 'text');
  assert.equal(fromString.content[0]?.content?.[0]?.text, 'raw <b>html</b>');
  assert.equal(tiptapDocHasContent(EMPTY_TIPTAP_DOC), false);
});

/* =========================== 2. SLUGS & MEDIA VALIDATION =========================== */

test('cmsUtils: slugifyText and isValidCmsSlug handle Persian, Persian digits, and Latin cleanly', () => {
  assert.equal(slugifyText('  مسئولیت مدیران ۱۴۰۴! '), 'مسئولیت-مدیران-1404');
  assert.equal(slugifyText('Corporate & Commercial Law'), 'corporate-commercial-law');
  assert.equal(isValidCmsSlug('corporate-law-2026'), true);
  assert.equal(isValidCmsSlug('مسئولیت-مدیران-1404'), true);
  assert.equal(isValidCmsSlug('bad slug with spaces'), false);
  assert.equal(isValidCmsSlug('a'), false);
});

test('cmsUtils: validateMediaUploadFile enforces Migration 004 bucket MIME & size limits', () => {
  assert.equal(
    validateMediaUploadFile(
      { name: 'cover.webp', type: 'image/webp', size: 1024 * 500 },
      'public-media',
    ).valid,
    true,
  );
  // Reject SVG & PDF in public-media
  assert.equal(
    validateMediaUploadFile(
      { name: 'xss.svg', type: 'image/svg+xml', size: 1024 },
      'public-media',
    ).valid,
    false,
  );
  assert.equal(
    validateMediaUploadFile(
      { name: 'doc.pdf', type: 'application/pdf', size: 1024 },
      'public-media',
    ).valid,
    false,
  );
  // Reject oversized public-media (> 5 MB)
  assert.equal(
    validateMediaUploadFile(
      { name: 'huge.png', type: 'image/png', size: PUBLIC_MEDIA_MAX_BYTES + 1 },
      'public-media',
    ).valid,
    false,
  );
  // Allow PDF up to 10 MB in private-documents
  assert.equal(
    validateMediaUploadFile(
      { name: 'contract.pdf', type: 'application/pdf', size: PRIVATE_DOCUMENT_MAX_BYTES },
      'private-documents',
    ).valid,
    true,
  );
  // Reject executable or oversized PDF in private-documents
  assert.equal(
    validateMediaUploadFile(
      { name: 'script.exe', type: 'application/x-msdownload', size: 2048 },
      'private-documents',
    ).valid,
    false,
  );
  assert.equal(
    validateMediaUploadFile(
      { name: 'big.pdf', type: 'application/pdf', size: PRIVATE_DOCUMENT_MAX_BYTES + 1 },
      'private-documents',
    ).valid,
    false,
  );

  const privatePath = buildStorageObjectPath('private-documents', 'user-abc-123', 'Brief 01.PDF');
  assert.ok(privatePath.startsWith('user-abc-123/'));
  assert.ok(privatePath.endsWith('.pdf'));

  const publicPath = buildStorageObjectPath('public-media', 'user-abc-123', 'Hero Photo.JPG');
  assert.ok(publicPath.startsWith('uploads/'));
  assert.ok(publicPath.endsWith('.jpg'));
  assert.match(formatFileSizeFa(2048), /کیلوبایت/);
});

/* =========================== 3. MIGRATION 005 RBAC PARITY =========================== */

test('cmsUtils: enforces Migration 005 publish/archive/delete/ownership boundaries across all 4 roles', () => {
  const admin = makeProfile('admin', 'admin-1');
  const editor = makeProfile('editor', 'editor-1');
  const lawyer = makeProfile('lawyer', 'lawyer-user-1', 'lawyer-row-1');
  const reviewer = makeProfile('reviewer', 'reviewer-1');

  // Target statuses
  assert.deepEqual(getAllowedTargetStatuses('admin'), [
    'draft',
    'in_review',
    'published',
    'archived',
  ]);
  assert.deepEqual(getAllowedTargetStatuses('editor'), ['draft', 'in_review']);
  assert.deepEqual(getAllowedTargetStatuses('lawyer'), ['draft', 'in_review']);
  assert.deepEqual(getAllowedTargetStatuses('reviewer'), []);

  // Only admin can publish/archive or delete
  assert.equal(canProfilePublishOrArchive(admin), true);
  assert.equal(canProfilePublishOrArchive(editor), false);
  assert.equal(canProfilePublishOrArchive(lawyer), false);
  assert.equal(canProfilePublishOrArchive(reviewer), false);

  assert.equal(canProfileDeleteEntity(admin, 'article'), true);
  assert.equal(canProfileDeleteEntity(editor, 'article'), false);
  assert.equal(canProfileDeleteEntity(lawyer, 'article'), false);
  assert.equal(canProfileDeleteEntity(reviewer, 'article'), false);

  // Editor cannot edit published/archived rows, approved testimonials, private media, or settings
  assert.equal(canProfileCreateEntity(editor, 'article'), true);
  assert.equal(canProfileCreateEntity(editor, 'settings'), false);
  assert.equal(canProfileEditEntity(editor, 'article', { status: 'draft' }), true);
  assert.equal(canProfileEditEntity(editor, 'article', { status: 'in_review' }), true);
  assert.equal(canProfileEditEntity(editor, 'article', { status: 'published' }), false);
  assert.equal(canProfileEditEntity(editor, 'article', { status: 'archived' }), false);
  assert.equal(
    canProfileEditEntity(editor, 'testimonial', { status: 'in_review', isApproved: true }),
    false,
  );
  assert.equal(
    canProfileEditEntity(editor, 'media', { bucketId: 'public-media' }),
    true,
  );
  assert.equal(
    canProfileEditEntity(editor, 'media', { bucketId: 'private-documents' }),
    false,
  );

  // Lawyer can only edit own draft/in_review articles, blogs, own lawyer profile, and own uploaded media
  assert.equal(canProfileCreateEntity(lawyer, 'article'), true);
  assert.equal(canProfileCreateEntity(lawyer, 'blog'), true);
  assert.equal(canProfileCreateEntity(lawyer, 'practice_area'), false);
  assert.equal(
    canProfileEditEntity(lawyer, 'article', {
      status: 'draft',
      createdBy: 'lawyer-user-1',
    }),
    true,
  );
  assert.equal(
    canProfileEditEntity(lawyer, 'article', {
      status: 'draft',
      authorLawyerId: 'lawyer-row-1',
    }),
    true,
  );
  assert.equal(
    canProfileEditEntity(lawyer, 'article', {
      status: 'draft',
      createdBy: 'other-lawyer',
      authorLawyerId: 'lawyer-row-2',
    }),
    false,
  );
  assert.equal(
    canProfileEditEntity(lawyer, 'article', {
      status: 'published',
      createdBy: 'lawyer-user-1',
    }),
    false,
  );
  assert.equal(
    canProfileEditEntity(lawyer, 'lawyer', {
      status: 'draft',
      profileId: 'lawyer-user-1',
    }),
    true,
  );
  assert.equal(
    canProfileEditEntity(lawyer, 'lawyer', {
      status: 'draft',
      profileId: 'other-user',
    }),
    false,
  );

  // Reviewer is strictly read-only across all entities
  assert.equal(canProfileCreateEntity(reviewer, 'article'), false);
  assert.equal(canProfileEditEntity(reviewer, 'article', { status: 'in_review' }), false);
  assert.equal(canProfileEditEntity(reviewer, 'page', { status: 'draft' }), false);
});

/* =========================== 4. STATIC SECURITY GUARDRAILS =========================== */

test('Phase 6 static security: zero raw HTML injection, zero server secret leaks, zero browser alert/confirm in admin CMS', () => {
  const adminFiles = collectFilesRecursive(path.resolve('src/admin')).filter(
    (f) => !f.endsWith('.test.ts'),
  );
  assert.ok(adminFiles.length >= 12, 'Expected Phase 5 + Phase 6 admin files');

  const forbiddenPatterns: readonly { readonly name: string; readonly re: RegExp }[] = [
    { name: 'dangerouslySetInnerHTML', re: /dangerouslySetInnerHTML/ },
    { name: 'SUPABASE_SECRET_KEY', re: /SUPABASE_SECRET_KEY/ },
    { name: 'service_role', re: /service_role/ },
    { name: 'supabase/server import', re: /supabase\/server/ },
    { name: 'window.alert', re: /\bwindow\.alert\b/ },
    { name: 'window.confirm', re: /\bwindow\.confirm\b/ },
    { name: 'window.prompt', re: /\bwindow\.prompt\b/ },
  ];

  for (const file of adminFiles) {
    const src = fs.readFileSync(file, 'utf8');
    for (const { name, re } of forbiddenPatterns) {
      assert.equal(
        re.test(src),
        false,
        `Forbidden pattern "${name}" found in ${path.relative(process.cwd(), file)}`,
      );
    }
  }

  // Ensure Astro public JSON renderer never uses set:html
  const rendererPath = path.resolve('src/components/content/TiptapJsonRenderer.astro');
  assert.equal(fs.existsSync(rendererPath), true, 'TiptapJsonRenderer.astro must exist');
  const rendererSrc = fs.readFileSync(rendererPath, 'utf8');
  assert.equal(/set:html/.test(rendererSrc), false, 'TiptapJsonRenderer.astro must not use set:html');
});


test('CMS relation synchronizers inspect Supabase delete/insert errors and retain saved IDs for retries', () => {
  const sources = {
    articles: fs.readFileSync(path.resolve('src/admin/components/cms/ArticlesManager.tsx'), 'utf8'),
    blog: fs.readFileSync(path.resolve('src/admin/components/cms/BlogManager.tsx'), 'utf8'),
    lawyers: fs.readFileSync(path.resolve('src/admin/components/cms/LawyersManager.tsx'), 'utf8'),
    practiceAreas: fs.readFileSync(path.resolve('src/admin/components/cms/PracticeAreasManager.tsx'), 'utf8'),
    videos: fs.readFileSync(path.resolve('src/admin/components/cms/VideosManager.tsx'), 'utf8'),
  };

  assert.ok(sources.articles.includes('if (deleteTagsError) throw deleteTagsError;'));
  assert.ok(sources.articles.includes('if (deletePracticeAreasError) throw deletePracticeAreasError;'));
  assert.ok(sources.articles.includes('setForm((prev) => ({ ...prev, id: articleId, slug }));'));

  assert.ok(sources.blog.includes('if (deleteTagsError) throw deleteTagsError;'));
  assert.ok(sources.blog.includes('setForm((prev) => ({ ...prev, id: postId, slug }));'));

  assert.ok(sources.lawyers.includes('if (deletePracticeAreasError) throw deletePracticeAreasError;'));
  assert.ok(sources.lawyers.includes('setForm((prev) => ({ ...prev, id: lawyerId, slug }));'));

  assert.ok(sources.practiceAreas.includes('if (deleteLawyerRelationsError) throw deleteLawyerRelationsError;'));
  assert.ok(sources.practiceAreas.includes('if (deleteArticleRelationsError) throw deleteArticleRelationsError;'));
  assert.ok(sources.practiceAreas.includes('setForm((prev) => ({ ...prev, id: practiceAreaId, slug }));'));

  assert.ok(sources.videos.includes('if (deletePracticeResult.error) throw deletePracticeResult.error;'));
  assert.ok(sources.videos.includes('if (deleteArticleResult.error) throw deleteArticleResult.error;'));
  assert.ok(sources.videos.includes('if (insertPracticeError) throw insertPracticeError;'));
  assert.ok(sources.videos.includes('if (insertArticleError) throw insertArticleError;'));
  assert.ok(sources.videos.includes('setForm((prev) => ({ ...prev, id: savedId, slug }));'));
});