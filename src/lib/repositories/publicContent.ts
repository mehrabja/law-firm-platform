import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from '@/types/supabase';
import type {
  BlogPost,
  CaseStudy,
  Category,
  EducationalVideo,
  FaqGroup,
  Lawyer,
  LegalArticle,
  MediaAsset,
  OfficeLocation,
  PracticeArea,
  PublicComment,
  SiteConfig,
  SitePage,
  Tag,
  Testimonial,
} from '@/types/content';
import {
  extractPlainTextFromTiptap,
  isSafeImageSrc,
  normalizeTiptapDoc,
  type TiptapDoc,
} from '@/lib/richText';
import {
  isPublicSupabaseConfigured,
  validatePublicSupabaseEnv,
  type EnvRecord,
} from '@/lib/supabase/env';
import {
  buildPublicMediaUrl,
  filterPublicProductionRows,
  isMissingSupabaseSchemaError,
  shouldAllowDemoFallback,
  shouldFallbackOnMissingSchema,
} from './publicContentUtils';
import {
  createUnconfiguredSiteSettings,
  mapPublicPageRow,
  mergeSiteSettingsRow,
} from './siteSettingsMapper';

export { buildPublicMediaUrl, filterPublicProductionRows, shouldAllowDemoFallback };

// Exact columns granted to anon by Migration 005. Do not replace these projections
// with SELECT *: the underlying tables intentionally keep editorial timestamps private.
export const PUBLIC_CATEGORY_SELECT_COLUMNS =
  'id, slug, name, description, scope, sort_order, is_demo';
export const PUBLIC_TAG_SELECT_COLUMNS = 'id, slug, name, is_demo';

/**
 * Complete snapshot of published public website data loaded at Astro SSG/SSR time.
 * Every entity is guaranteed to come from Supabase `public_*` views or an honest empty state.
 */
export interface PublicContentSnapshot {
  readonly source: 'supabase' | 'demo_fallback';
  readonly siteSettings: SiteConfig;
  readonly pages: readonly SitePage[];
  readonly categories: readonly Category[];
  readonly tags: readonly Tag[];
  readonly practiceAreas: readonly PracticeArea[];
  readonly lawyers: readonly Lawyer[];
  readonly articles: readonly LegalArticle[];
  readonly blogPosts: readonly BlogPost[];
  readonly videos: readonly EducationalVideo[];
  readonly faqs: readonly FaqGroup[];
  readonly offices: readonly OfficeLocation[];
  readonly testimonials: readonly Testimonial[];
  readonly caseStudies: readonly CaseStudy[];
  readonly comments: readonly PublicComment[];
}

function pickNonEmptyEnv(primary: string | undefined, fallback: string | undefined): string | undefined {
  if (typeof primary === 'string' && primary.trim().length > 0) return primary;
  if (typeof fallback === 'string' && fallback.trim().length > 0) return fallback;
  return undefined;
}

function readRuntimeEnv(): EnvRecord {
  const procEnv: Record<string, string | undefined> =
    typeof process !== 'undefined' && typeof process.env === 'object' ? process.env : {};
  const metaEnv: Record<string, string | undefined> =
    typeof import.meta !== 'undefined' &&
    typeof (import.meta as { env?: Record<string, string | undefined> }).env === 'object'
      ? ((import.meta as { env?: Record<string, string | undefined> }).env ?? {})
      : {};

  const metaSupabaseUrl =
    typeof import.meta !== 'undefined' && typeof import.meta.env === 'object'
      ? import.meta.env.PUBLIC_SUPABASE_URL
      : undefined;
  const metaSupabaseKey =
    typeof import.meta !== 'undefined' && typeof import.meta.env === 'object'
      ? import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY
      : undefined;

  return {
    ...procEnv,
    ...metaEnv,
    PUBLIC_SUPABASE_URL: pickNonEmptyEnv(metaSupabaseUrl, procEnv.PUBLIC_SUPABASE_URL),
    PUBLIC_SUPABASE_PUBLISHABLE_KEY: pickNonEmptyEnv(
      metaSupabaseKey,
      procEnv.PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    ),
    NODE_ENV: pickNonEmptyEnv(procEnv.NODE_ENV, metaEnv.MODE),
    PROD: pickNonEmptyEnv(metaEnv.PROD ? 'true' : undefined, procEnv.PROD),
    STRICT_SUPABASE_BUILD: pickNonEmptyEnv(
      procEnv.STRICT_SUPABASE_BUILD,
      metaEnv.STRICT_SUPABASE_BUILD,
    ),
    ALLOW_DEMO_FALLBACK: pickNonEmptyEnv(
      procEnv.ALLOW_DEMO_FALLBACK,
      metaEnv.ALLOW_DEMO_FALLBACK,
    ),
  };
}

function formatPersianDate(iso: string | null | undefined): string {
  if (!iso) return 'منتشرشده';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'منتشرشده';
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(parsed);
  } catch {
    return iso.slice(0, 10);
  }
}

function toStringList(value: Json | null | undefined): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
}

function makeCoverAsset(
  mediaId: string | null | undefined,
  mediaMap: ReadonlyMap<string, { readonly url: string; readonly alt: string }>,
  fallbackAlt: string,
  plateVariant: MediaAsset['plateVariant'] = 'architectural-arch',
): MediaAsset {
  if (mediaId) {
    const resolved = mediaMap.get(mediaId);
    if (resolved && isSafeImageSrc(resolved.url)) {
      return {
        remoteSrc: resolved.url,
        alt: resolved.alt || fallbackAlt,
        plateVariant,
        plateLabel: fallbackAlt,
      };
    }
  }
  return {
    alt: fallbackAlt,
    plateVariant,
    plateLabel: fallbackAlt,
    isPlaceholder: true,
  };
}

function parseMattersHandled(
  value: Json,
): readonly { readonly title: string; readonly description: string }[] {
  if (!Array.isArray(value)) return [];
  const items: { title: string; description: string }[] = [];
  for (const entry of value) {
    if (typeof entry === 'string' && entry.trim()) {
      items.push({ title: entry.trim(), description: '' });
    } else if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      const rec = entry as Record<string, Json>;
      if (typeof rec.title === 'string' && rec.title.trim()) {
        items.push({
          title: rec.title.trim(),
          description: typeof rec.description === 'string' ? rec.description.trim() : '',
        });
      }
    }
  }
  return items;
}

function parseFirmApproach(
  value: Json,
): readonly { readonly step: string; readonly title: string; readonly detail: string }[] {
  if (!Array.isArray(value)) return [];
  const items: { step: string; title: string; detail: string }[] = [];
  value.forEach((entry, idx) => {
    const stepNum = String(idx + 1).padStart(2, '0');
    if (typeof entry === 'string' && entry.trim()) {
      items.push({ step: stepNum, title: entry.trim(), detail: '' });
    } else if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      const rec = entry as Record<string, Json>;
      if (typeof rec.title === 'string' && rec.title.trim()) {
        items.push({
          step: typeof rec.step === 'string' && rec.step.trim() ? rec.step.trim() : stepNum,
          title: rec.title.trim(),
          detail: typeof rec.detail === 'string' ? rec.detail.trim() : '',
        });
      }
    }
  });
  return items;
}

function parseEducation(
  value: Json,
): readonly { readonly degree: string; readonly institution: string; readonly note: string }[] {
  if (!Array.isArray(value)) return [];
  const items: { degree: string; institution: string; note: string }[] = [];
  for (const entry of value) {
    if (typeof entry === 'string' && entry.trim()) {
      items.push({ degree: entry.trim(), institution: '', note: '' });
    } else if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      const rec = entry as Record<string, Json>;
      if (typeof rec.degree === 'string' && rec.degree.trim()) {
        items.push({
          degree: rec.degree.trim(),
          institution: typeof rec.institution === 'string' ? rec.institution.trim() : '',
          note: typeof rec.note === 'string' ? rec.note.trim() : '',
        });
      }
    }
  }
  return items;
}

function parseExperience(
  value: Json,
): readonly { readonly role: string; readonly period: string; readonly detail: string }[] {
  if (!Array.isArray(value)) return [];
  const items: { role: string; period: string; detail: string }[] = [];
  for (const entry of value) {
    if (typeof entry === 'string' && entry.trim()) {
      items.push({ role: entry.trim(), period: '', detail: '' });
    } else if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      const rec = entry as Record<string, Json>;
      if (typeof rec.role === 'string' && rec.role.trim()) {
        items.push({
          role: rec.role.trim(),
          period: typeof rec.period === 'string' ? rec.period.trim() : '',
          detail: typeof rec.detail === 'string' ? rec.detail.trim() : '',
        });
      }
    }
  }
  return items;
}

function parseBioParagraphsAndDoc(raw: Json): {
  readonly paragraphs: readonly string[];
  readonly doc?: TiptapDoc;
} {
  if (Array.isArray(raw)) {
    const paragraphs = toStringList(raw);
    return { paragraphs };
  }
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const doc = normalizeTiptapDoc(raw);
    const plain = extractPlainTextFromTiptap(doc);
    return {
      paragraphs: plain ? [plain] : [],
      doc,
    };
  }
  if (typeof raw === 'string' && raw.trim()) {
    return {
      paragraphs: raw
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean),
    };
  }
  return { paragraphs: [] };
}

/**
 * Honest unconfigured snapshot returned only when Supabase credentials are absent
 * (non-strict local dev) or schema views have not yet been migrated.
 * Contains ZERO fabricated business info, contacts, lawyers, or articles.
 */
function buildEmptyUnconfiguredSnapshot(): PublicContentSnapshot {
  return {
    source: 'demo_fallback',
    siteSettings: createUnconfiguredSiteSettings(),
    pages: [],
    categories: [],
    tags: [],
    practiceAreas: [],
    lawyers: [],
    articles: [],
    blogPosts: [],
    videos: [],
    faqs: [],
    offices: [],
    testimonials: [],
    caseStudies: [],
    comments: [],
  };
}

function createBuildTimePublicClient(env: EnvRecord): {
  readonly client: SupabaseClient<Database>;
  readonly url: string;
} {
  const { url, publishableKey } = validatePublicSupabaseEnv(env);
  const client = createClient<Database>(url, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  return { client, url };
}

/**
 * Fetches the full published public website snapshot from Supabase using ONLY
 * `PUBLIC_SUPABASE_PUBLISHABLE_KEY` + RLS-hardened `public_*` views.
 */
async function fetchSupabasePublicSnapshot(env: EnvRecord): Promise<PublicContentSnapshot> {
  const { client, url } = createBuildTimePublicClient(env);

  const [
    settingsRes,
    pagesRes,
    categoriesRes,
    tagsRes,
    practiceAreasRes,
    lawyersRes,
    articlesRes,
    blogPostsRes,
    videosRes,
    faqsRes,
    officesRes,
    testimonialsRes,
    caseStudiesRes,
    commentsRes,
    mediaRes,
    articleTagsRes,
    blogTagsRes,
    articlePaRes,
    lawyerPaRes,
    videoPaRes,
    videoArticlesRes,
  ] = await Promise.all([
    client.from('public_site_settings').select('*').limit(1).maybeSingle(),
    client.from('public_pages').select('*').order('slug', { ascending: true }),
    client.from('categories').select(PUBLIC_CATEGORY_SELECT_COLUMNS).order('sort_order', { ascending: true }),
    client.from('tags').select(PUBLIC_TAG_SELECT_COLUMNS).order('name', { ascending: true }),
    client.from('public_practice_areas').select('*').order('display_order', { ascending: true }),
    client.from('public_lawyers').select('*').order('featured', { ascending: false }),
    client.from('public_legal_articles').select('*').order('published_at', { ascending: false }),
    client.from('public_blog_posts').select('*').order('published_at', { ascending: false }),
    client.from('public_educational_videos').select('*').order('published_at', { ascending: false }),
    client.from('public_faqs').select('*').order('sort_order', { ascending: true }),
    client.from('public_offices').select('*').order('sort_order', { ascending: true }),
    client.from('public_testimonials').select('*').order('created_at', { ascending: false }),
    client.from('public_case_studies').select('*').order('published_at', { ascending: false }),
    client.from('public_comments').select('*').order('created_at', { ascending: false }),
    client
      .from('media_metadata')
      .select('id, storage_path, alt_text')
      .eq('bucket_id', 'public-media')
      .eq('visibility', 'public'),
    client.from('article_tags').select('article_id, tag_id'),
    client.from('blog_tags').select('blog_post_id, tag_id'),
    client.from('article_practice_areas').select('article_id, practice_area_id'),
    client.from('lawyer_practice_areas').select('lawyer_id, practice_area_id'),
    client.from('video_practice_areas').select('video_id, practice_area_id'),
    client.from('video_related_articles').select('video_id, article_id'),
  ]);

  // A failed read must never be silently converted into an empty taxonomy or content
  // section. In particular, categories/tags are column-granted base tables, not views.
  const queryErrors = [
    ['public_site_settings', settingsRes.error],
    ['public_pages', pagesRes.error],
    ['categories', categoriesRes.error],
    ['tags', tagsRes.error],
    ['public_practice_areas', practiceAreasRes.error],
    ['public_lawyers', lawyersRes.error],
    ['public_legal_articles', articlesRes.error],
    ['public_blog_posts', blogPostsRes.error],
    ['public_educational_videos', videosRes.error],
    ['public_faqs', faqsRes.error],
    ['public_offices', officesRes.error],
    ['public_testimonials', testimonialsRes.error],
    ['public_case_studies', caseStudiesRes.error],
    ['public_comments', commentsRes.error],
    ['media_metadata', mediaRes.error],
    ['article_tags', articleTagsRes.error],
    ['blog_tags', blogTagsRes.error],
    ['article_practice_areas', articlePaRes.error],
    ['lawyer_practice_areas', lawyerPaRes.error],
    ['video_practice_areas', videoPaRes.error],
    ['video_related_articles', videoArticlesRes.error],
  ] as const;
  const failedSources = queryErrors.filter(([, error]) => error !== null);
  if (failedSources.length > 0) {
    const firstError = failedSources[0]?.[1];
    const err = new Error(
      `Failed to fetch public Supabase data for: ${failedSources.map(([source]) => source).join(', ')}.`,
    ) as Error & { code?: string };
    if (firstError?.code) err.code = firstError.code;
    throw err;
  }

  const mediaMap = new Map<string, { readonly url: string; readonly alt: string }>();
  for (const m of mediaRes.data ?? []) {
    mediaMap.set(m.id, {
      url: buildPublicMediaUrl(url, m.storage_path),
      alt: m.alt_text,
    });
  }

  const siteSettings = mergeSiteSettingsRow(settingsRes.data ?? null, mediaMap);

  // Relation maps
  const tagIdsByArticle = new Map<string, string[]>();
  for (const r of articleTagsRes.data ?? []) {
    const arr = tagIdsByArticle.get(r.article_id) ?? [];
    arr.push(r.tag_id);
    tagIdsByArticle.set(r.article_id, arr);
  }

  const tagIdsByBlog = new Map<string, string[]>();
  for (const r of blogTagsRes.data ?? []) {
    const arr = tagIdsByBlog.get(r.blog_post_id) ?? [];
    arr.push(r.tag_id);
    tagIdsByBlog.set(r.blog_post_id, arr);
  }

  const paIdsByArticle = new Map<string, string[]>();
  const articleIdsByPa = new Map<string, string[]>();
  for (const r of articlePaRes.data ?? []) {
    const aArr = paIdsByArticle.get(r.article_id) ?? [];
    aArr.push(r.practice_area_id);
    paIdsByArticle.set(r.article_id, aArr);

    const pArr = articleIdsByPa.get(r.practice_area_id) ?? [];
    pArr.push(r.article_id);
    articleIdsByPa.set(r.practice_area_id, pArr);
  }

  const paIdsByLawyer = new Map<string, string[]>();
  const lawyerIdsByPa = new Map<string, string[]>();
  for (const r of lawyerPaRes.data ?? []) {
    const lArr = paIdsByLawyer.get(r.lawyer_id) ?? [];
    lArr.push(r.practice_area_id);
    paIdsByLawyer.set(r.lawyer_id, lArr);

    const pArr = lawyerIdsByPa.get(r.practice_area_id) ?? [];
    pArr.push(r.lawyer_id);
    lawyerIdsByPa.set(r.practice_area_id, pArr);
  }

  const paIdsByVideo = new Map<string, string[]>();
  const videoIdsByPa = new Map<string, string[]>();
  for (const r of videoPaRes.data ?? []) {
    const vArr = paIdsByVideo.get(r.video_id) ?? [];
    vArr.push(r.practice_area_id);
    paIdsByVideo.set(r.video_id, vArr);

    const pArr = videoIdsByPa.get(r.practice_area_id) ?? [];
    pArr.push(r.video_id);
    videoIdsByPa.set(r.practice_area_id, pArr);
  }

  const articleIdsByVideo = new Map<string, string[]>();
  for (const r of videoArticlesRes.data ?? []) {
    const arr = articleIdsByVideo.get(r.video_id) ?? [];
    arr.push(r.article_id);
    articleIdsByVideo.set(r.video_id, arr);
  }

  const pages: SitePage[] = filterPublicProductionRows(pagesRes.data ?? [], env).map((row) =>
    mapPublicPageRow(row, formatPersianDate),
  );

  const categories: Category[] = filterPublicProductionRows(categoriesRes.data ?? [], env).map(
    (c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      description: c.description,
      scope: c.scope,
    }),
  );

  const tags: Tag[] = filterPublicProductionRows(tagsRes.data ?? [], env).map((t) => ({
    id: t.id,
    slug: t.slug,
    name: t.name,
  }));

  const rawFaqs = filterPublicProductionRows(faqsRes.data ?? [], env);
  const faqsByPracticeArea = new Map<
    string,
    { readonly id: string; readonly question: string; readonly answer: string }[]
  >();
  const faqGroupMap = new Map<
    string,
    FaqGroup & { items: { id: string; question: string; answer: string }[] }
  >();

  for (const faq of rawFaqs) {
    if (faq.practice_area_id) {
      const list = faqsByPracticeArea.get(faq.practice_area_id) ?? [];
      list.push({ id: faq.id, question: faq.question, answer: faq.answer });
      faqsByPracticeArea.set(faq.practice_area_id, list);
    }

    const groupKey = faq.group_slug || 'general';
    const existing = faqGroupMap.get(groupKey);
    if (existing) {
      existing.items.push({ id: faq.id, question: faq.question, answer: faq.answer });
    } else {
      faqGroupMap.set(groupKey, {
        id: groupKey,
        slug: groupKey,
        title: faq.group_title || 'پرسش‌های متداول',
        description: '',
        items: [{ id: faq.id, question: faq.question, answer: faq.answer }],
      });
    }
  }

  const practiceAreas: PracticeArea[] = filterPublicProductionRows(
    practiceAreasRes.data ?? [],
    env,
  ).map((pa, idx) => ({
    id: pa.id,
    slug: pa.slug,
    status: 'published',
    publishedAt: formatPersianDate(pa.published_at ?? pa.updated_at),
    publishedIso: pa.published_at ?? pa.updated_at,
    updatedAt: pa.updated_at,
    seoTitle: pa.seo_title || pa.title,
    seoDescription: pa.seo_description || pa.summary,
    isDemo: pa.is_demo,
    index: pa.display_order || idx + 1,
    title: pa.title,
    englishSubtitle: pa.english_subtitle,
    summary: pa.summary,
    intro: pa.intro,
    editorialLayout: pa.editorial_layout,
    scopeOfServices: toStringList(pa.scope_of_services),
    mattersHandled: parseMattersHandled(pa.matters_handled),
    firmApproach: parseFirmApproach(pa.firm_approach),
    keyDeliverables: toStringList(pa.key_deliverables),
    lawyerIds: lawyerIdsByPa.get(pa.id) ?? [],
    relatedArticleIds: articleIdsByPa.get(pa.id) ?? [],
    relatedVideoIds: videoIdsByPa.get(pa.id) ?? [],
    faqs: faqsByPracticeArea.get(pa.id) ?? [],
    cover: makeCoverAsset(pa.cover_media_id, mediaMap, pa.title, 'architectural-arch'),
    featured: pa.featured,
  }));

  const lawyers: Lawyer[] = filterPublicProductionRows(lawyersRes.data ?? [], env).map((law) => {
    const bio = parseBioParagraphsAndDoc(law.full_bio);
    return {
      id: law.id,
      slug: law.slug,
      status: 'published',
      publishedAt: formatPersianDate(law.published_at ?? law.updated_at),
      publishedIso: law.published_at ?? law.updated_at,
      updatedAt: law.updated_at,
      seoTitle: law.seo_title || `${law.full_name} | ${law.role_title}`,
      seoDescription: law.seo_description || law.short_bio,
      isDemo: law.is_demo,
      fullName: law.full_name,
      englishName: law.english_name,
      role: law.role_title,
      seniorityLabel: law.seniority_label,
      shortBio: law.short_bio,
      fullBio: bio.paragraphs,
      fullBioDoc: bio.doc,
      practiceAreaIds: paIdsByLawyer.get(law.id) ?? [],
      focusAreas: toStringList(law.focus_areas),
      education: parseEducation(law.education),
      experience: parseExperience(law.experience),
      memberships: toStringList(law.memberships),
      languages: toStringList(law.languages),
      portrait: makeCoverAsset(law.portrait_media_id, mediaMap, law.full_name, 'counsel-seal'),
      featured: law.featured,
    };
  });

  const articles: LegalArticle[] = filterPublicProductionRows(articlesRes.data ?? [], env).map(
    (art) => ({
      id: art.id,
      slug: art.slug,
      status: 'published',
      publishedAt: formatPersianDate(art.published_at ?? art.updated_at),
      publishedIso: art.published_at ?? art.updated_at,
      updatedAt: art.updated_at,
      seoTitle: art.seo_title || art.title,
      seoDescription: art.seo_description || art.excerpt,
      isDemo: art.is_demo,
      title: art.title,
      subtitle: art.subtitle,
      excerpt: art.excerpt,
      authorId: art.author_lawyer_id ?? '',
      categoryId: art.primary_category_id ?? '',
      tagIds: tagIdsByArticle.get(art.id) ?? [],
      practiceAreaIds: paIdsByArticle.get(art.id) ?? [],
      readingMinutes: art.reading_minutes || 1,
      cover: makeCoverAsset(art.cover_media_id, mediaMap, art.title, 'legal-monograph'),
      body: [],
      bodyDoc: normalizeTiptapDoc(art.body_json),
      keyTakeaways: toStringList(art.key_takeaways),
      legalDisclaimer: (art.legal_disclaimer || siteSettings.disclaimer || '').trim(),
      featured: art.featured,
    }),
  );

  const blogPosts: BlogPost[] = filterPublicProductionRows(blogPostsRes.data ?? [], env).map(
    (post) => ({
      id: post.id,
      slug: post.slug,
      status: 'published',
      publishedAt: formatPersianDate(post.published_at ?? post.updated_at),
      publishedIso: post.published_at ?? post.updated_at,
      updatedAt: post.updated_at,
      seoTitle: post.seo_title || post.title,
      seoDescription: post.seo_description || post.excerpt,
      isDemo: post.is_demo,
      title: post.title,
      excerpt: post.excerpt,
      authorId: post.author_lawyer_id ?? '',
      categoryId: post.primary_category_id ?? '',
      tagIds: tagIdsByBlog.get(post.id) ?? [],
      readingMinutes: post.reading_minutes || 1,
      cover: makeCoverAsset(post.cover_media_id, mediaMap, post.title, 'chambers-grid'),
      body: [],
      bodyDoc: normalizeTiptapDoc(post.body_json),
      featured: post.featured,
    }),
  );

  const videos: EducationalVideo[] = filterPublicProductionRows(videosRes.data ?? [], env).map(
    (vid) => {
      const validPlaybackId =
        typeof vid.mux_playback_id === 'string' &&
        /^[A-Za-z0-9_-]{8,128}$/.test(vid.mux_playback_id.trim())
          ? vid.mux_playback_id.trim()
          : null;

      const muxStatus: EducationalVideo['mux']['status'] =
        validPlaybackId && vid.processing_status === 'ready'
          ? 'ready'
          : vid.processing_status === 'processing' || vid.processing_status === 'uploading'
            ? 'processing'
            : vid.processing_status === 'errored'
              ? 'errored'
              : 'placeholder_phase_3';

      const muxNote =
        muxStatus === 'ready'
          ? 'استریم تطبیقی HLS این ویدئو از طریق زیرساخت Mux فعال و آماده پخش است.'
          : muxStatus === 'processing'
            ? 'فایل ویدئو دریافت شده و در حال رمزگذاری روی سرورهای Mux است؛ به‌زودی آماده پخش خواهد شد.'
            : muxStatus === 'errored'
              ? 'پردازش فایل ویدئویی با خطا مواجه شده است و توسط تیم فنی در حال پیگیری است.'
              : 'فایل ویدئویی این نشست هنوز پردازش و متصل نشده است.';

      const customCover = makeCoverAsset(vid.cover_media_id, mediaMap, vid.title, 'chambers-grid');
      const resolvedCover: MediaAsset =
        customCover.isPlaceholder && validPlaybackId
          ? {
              remoteSrc: `https://image.mux.com/${validPlaybackId}/thumbnail.webp?time=2`,
              alt: vid.title,
              plateVariant: 'chambers-grid',
              plateLabel: vid.title,
            }
          : customCover;

      return {
        id: vid.id,
        slug: vid.slug,
        status: 'published',
        publishedAt: formatPersianDate(vid.published_at ?? vid.updated_at),
        publishedIso: vid.published_at ?? vid.updated_at,
        updatedAt: vid.updated_at,
        seoTitle: vid.seo_title || vid.title,
        seoDescription: vid.seo_description || vid.summary,
        isDemo: vid.is_demo,
        title: vid.title,
        summary: vid.summary,
        description: vid.description,
        categoryId: vid.primary_category_id ?? '',
        presenterId: vid.presenter_lawyer_id ?? '',
        practiceAreaIds: paIdsByVideo.get(vid.id) ?? [],
        relatedArticleIds: articleIdsByVideo.get(vid.id) ?? [],
        duration: vid.duration_display || '۰:۰۰',
        durationSeconds: vid.duration_seconds ?? 0,
        keyTakeaways: toStringList(vid.key_takeaways),
        cover: resolvedCover,
        mux: {
          playbackId: validPlaybackId,
          status: muxStatus,
          note: muxNote,
        },
        featured: vid.featured,
      };
    },
  );

  const offices: OfficeLocation[] = filterPublicProductionRows(officesRes.data ?? [], env).map(
    (off) => ({
      id: off.id,
      slug: off.slug,
      status: 'published',
      publishedAt: formatPersianDate(off.published_at ?? off.updated_at),
      publishedIso: off.published_at ?? off.updated_at,
      updatedAt: off.updated_at,
      seoTitle: off.seo_title || off.name,
      seoDescription: off.seo_description || off.address,
      isDemo: off.is_demo,
      name: off.name,
      city: off.city,
      roleLabel: off.role_label,
      address: off.address,
      postalNote: off.postal_note,
      phoneDisplay: off.phone_display,
      phoneHref: off.phone_href || (off.phone_display ? `tel:${off.phone_display.replace(/[^\d+]/g, '')}` : ''),
      email: off.email,
      hours: off.hours,
      appointmentNote: off.appointment_note,
      servicesAvailable: toStringList(off.services_available),
      cover: makeCoverAsset(off.cover_media_id, mediaMap, off.name, 'architectural-arch'),
    }),
  );

  const testimonials: Testimonial[] = filterPublicProductionRows(
    testimonialsRes.data ?? [],
    env,
  ).map((t) => ({
    id: t.id,
    slug: t.id,
    status: 'published',
    publishedAt: formatPersianDate(t.created_at),
    publishedIso: t.created_at,
    seoTitle: t.client_label,
    seoDescription: t.quote,
    isDemo: t.is_demo,
    clientLabel: t.client_label,
    clientRole: t.client_role,
    quote: t.quote,
    practiceAreaId: t.practice_area_id ?? undefined,
    verifiedByFirm: true,
  }));

  const caseStudies: CaseStudy[] = filterPublicProductionRows(
    caseStudiesRes.data ?? [],
    env,
  ).map((cs) => ({
    id: cs.id,
    slug: cs.slug,
    status: 'published',
    publishedAt: formatPersianDate(cs.published_at ?? cs.updated_at),
    publishedIso: cs.published_at ?? cs.updated_at,
    updatedAt: cs.updated_at,
    seoTitle: cs.seo_title || cs.title,
    seoDescription: cs.seo_description || cs.summary,
    isDemo: cs.is_demo,
    title: cs.title,
    practiceAreaId: cs.practice_area_id ?? '',
    summary: cs.summary,
    anonymizedOutcome: cs.anonymized_outcome,
    verifiedByFirm: true,
  }));

  const comments: PublicComment[] = (commentsRes.data ?? []).map((c) => ({
    id: c.id,
    targetType: c.target_type,
    targetId: c.target_id,
    authorName: c.author_name,
    body: c.body,
    createdAt: formatPersianDate(c.created_at),
    createdIso: c.created_at,
  }));

  return {
    source: 'supabase',
    siteSettings,
    pages,
    categories,
    tags,
    practiceAreas,
    lawyers,
    articles,
    blogPosts,
    videos,
    faqs: Array.from(faqGroupMap.values()),
    offices,
    testimonials,
    caseStudies,
    comments,
  };
}

let cachedSnapshotPromise: Promise<PublicContentSnapshot> | null = null;
let cachedFallbackExpiresAt = 0;
let schemaMissingWarned = false;

/**
 * Resets the per-build repository cache (primarily for unit tests).
 */
export function resetPublicContentCache(): void {
  cachedSnapshotPromise = null;
  cachedFallbackExpiresAt = 0;
}

async function fetchSnapshotWithNonStrictSchemaFallback(
  env: EnvRecord,
): Promise<PublicContentSnapshot> {
  try {
    return await fetchSupabasePublicSnapshot(env);
  } catch (err) {
    if (shouldFallbackOnMissingSchema(env) && isMissingSupabaseSchemaError(err)) {
      if (!schemaMissingWarned) {
        schemaMissingWarned = true;
        console.warn(
          '[publicContent] Supabase database schema is not initialized yet (missing public_* views/tables). Apply supabase/migrations/*.sql in your Supabase SQL Editor.',
        );
      }
      cachedFallbackExpiresAt = Date.now() + 5000;
      return buildEmptyUnconfiguredSnapshot();
    }
    cachedSnapshotPromise = null;
    throw err;
  }
}

/**
 * Loads and caches the public website snapshot for the current Astro SSR/SSG request.
 */
export async function loadPublicContentSnapshot(
  envOverride?: EnvRecord,
): Promise<PublicContentSnapshot> {
  if (envOverride) {
    if (isPublicSupabaseConfigured(envOverride)) {
      return fetchSnapshotWithNonStrictSchemaFallback(envOverride);
    }
    if (shouldAllowDemoFallback(envOverride)) {
      return buildEmptyUnconfiguredSnapshot();
    }
    throw new Error(
      'PUBLIC_SUPABASE_URL / PUBLIC_SUPABASE_PUBLISHABLE_KEY are missing or invalid. Production and strict builds fail closed unless valid Supabase configuration is provided (non-production previews require ALLOW_DEMO_FALLBACK=true).',
    );
  }

  if (cachedFallbackExpiresAt > 0 && Date.now() >= cachedFallbackExpiresAt) {
    cachedSnapshotPromise = null;
    cachedFallbackExpiresAt = 0;
  }

  if (!cachedSnapshotPromise) {
    const env = readRuntimeEnv();
    if (isPublicSupabaseConfigured(env)) {
      cachedSnapshotPromise = fetchSnapshotWithNonStrictSchemaFallback(env);
    } else if (shouldAllowDemoFallback(env)) {
      cachedSnapshotPromise = Promise.resolve(buildEmptyUnconfiguredSnapshot());
    } else {
      return Promise.reject(
        new Error(
          'PUBLIC_SUPABASE_URL / PUBLIC_SUPABASE_PUBLISHABLE_KEY are missing or invalid. Production and strict builds fail closed unless valid Supabase configuration is provided (non-production previews require ALLOW_DEMO_FALLBACK=true).',
        ),
      );
    }
  }

  return cachedSnapshotPromise;
}

/* =========================== PUBLIC REPOSITORY API =========================== */

export async function getPublicSnapshot(): Promise<PublicContentSnapshot> {
  return loadPublicContentSnapshot();
}

export async function getPublishedPages(): Promise<readonly SitePage[]> {
  return (await loadPublicContentSnapshot()).pages;
}

export async function getPublishedPageBySlug(slug: string): Promise<SitePage | undefined> {
  return (await getPublishedPages()).find((p) => p.slug === slug);
}

export async function getPublishedArticles(): Promise<readonly LegalArticle[]> {
  return (await loadPublicContentSnapshot()).articles;
}

export async function getArticleBySlug(slug: string): Promise<LegalArticle | undefined> {
  return (await getPublishedArticles()).find((a) => a.slug === slug);
}

export async function getPublishedBlogPosts(): Promise<readonly BlogPost[]> {
  return (await loadPublicContentSnapshot()).blogPosts;
}

export async function getBlogPostBySlug(slug: string): Promise<BlogPost | undefined> {
  return (await getPublishedBlogPosts()).find((p) => p.slug === slug);
}

export async function getPublishedVideos(): Promise<readonly EducationalVideo[]> {
  return (await loadPublicContentSnapshot()).videos;
}

export async function getVideoBySlug(slug: string): Promise<EducationalVideo | undefined> {
  return (await getPublishedVideos()).find((v) => v.slug === slug);
}

export async function getPublishedPracticeAreas(): Promise<readonly PracticeArea[]> {
  return (await loadPublicContentSnapshot()).practiceAreas;
}

export async function getPracticeAreaBySlug(slug: string): Promise<PracticeArea | undefined> {
  return (await getPublishedPracticeAreas()).find((pa) => pa.slug === slug);
}

export async function getLawyers(): Promise<readonly Lawyer[]> {
  return (await loadPublicContentSnapshot()).lawyers;
}

export async function getLawyerBySlug(slug: string): Promise<Lawyer | undefined> {
  return (await getLawyers()).find((l) => l.slug === slug);
}

export async function getFAQs(): Promise<readonly FaqGroup[]> {
  return (await loadPublicContentSnapshot()).faqs;
}

export async function getSiteSettings(): Promise<SiteConfig> {
  return (await loadPublicContentSnapshot()).siteSettings;
}

export async function getCategories(): Promise<readonly Category[]> {
  return (await loadPublicContentSnapshot()).categories;
}

export async function getTags(): Promise<readonly Tag[]> {
  return (await loadPublicContentSnapshot()).tags;
}

export async function getPublishedOffices(): Promise<readonly OfficeLocation[]> {
  return (await loadPublicContentSnapshot()).offices;
}

export async function getPublishedTestimonials(): Promise<readonly Testimonial[]> {
  return (await loadPublicContentSnapshot()).testimonials;
}

export async function getPublishedCaseStudies(): Promise<readonly CaseStudy[]> {
  return (await loadPublicContentSnapshot()).caseStudies;
}

export async function getApprovedComments(
  targetType: PublicComment['targetType'],
  targetId: string,
): Promise<readonly PublicComment[]> {
  return (await loadPublicContentSnapshot()).comments.filter(
    (c) => c.targetType === targetType && c.targetId === targetId,
  );
}

export async function getCategoriesByScope(
  scope: Category['scope'],
): Promise<readonly Category[]> {
  return (await getCategories()).filter((c) => c.scope === scope || c.scope === 'shared');
}

export async function getCategoryById(id: string): Promise<Category | undefined> {
  if (!id) return undefined;
  return (await getCategories()).find((c) => c.id === id);
}

export async function getTagById(id: string): Promise<Tag | undefined> {
  if (!id) return undefined;
  return (await getTags()).find((t) => t.id === id);
}

export async function getPracticeAreaById(id: string): Promise<PracticeArea | undefined> {
  if (!id) return undefined;
  return (await getPublishedPracticeAreas()).find((pa) => pa.id === id);
}

export async function getLawyerById(id: string): Promise<Lawyer | undefined> {
  if (!id) return undefined;
  return (await getLawyers()).find((l) => l.id === id);
}

export async function getArticleById(id: string): Promise<LegalArticle | undefined> {
  if (!id) return undefined;
  return (await getPublishedArticles()).find((a) => a.id === id);
}

export async function getVideoById(id: string): Promise<EducationalVideo | undefined> {
  if (!id) return undefined;
  return (await getPublishedVideos()).find((v) => v.id === id);
}

export async function getArticlesByAuthor(lawyerId: string): Promise<readonly LegalArticle[]> {
  return (await getPublishedArticles()).filter((a) => a.authorId === lawyerId);
}

export async function getBlogPostsByAuthor(lawyerId: string): Promise<readonly BlogPost[]> {
  return (await getPublishedBlogPosts()).filter((p) => p.authorId === lawyerId);
}

export async function getVideosByPresenter(
  lawyerId: string,
): Promise<readonly EducationalVideo[]> {
  return (await getPublishedVideos()).filter((v) => v.presenterId === lawyerId);
}

export async function getRelatedArticles(
  article: LegalArticle,
  limit = 3,
): Promise<readonly LegalArticle[]> {
  const articles = await getPublishedArticles();
  const others = articles.filter((a) => a.id !== article.id);
  const sameCategory = others.filter((a) => a.categoryId === article.categoryId);
  const fallback = others.filter((a) => a.categoryId !== article.categoryId);
  return [...sameCategory, ...fallback].slice(0, limit);
}

export async function getRelatedBlogPosts(
  post: BlogPost,
  limit = 3,
): Promise<readonly BlogPost[]> {
  const posts = await getPublishedBlogPosts();
  const others = posts.filter((p) => p.id !== post.id);
  const sameCategory = others.filter((p) => p.categoryId === post.categoryId);
  const fallback = others.filter((p) => p.categoryId !== post.categoryId);
  return [...sameCategory, ...fallback].slice(0, limit);
}

export async function getRelatedVideos(
  video: EducationalVideo,
  limit = 3,
): Promise<readonly EducationalVideo[]> {
  const videos = await getPublishedVideos();
  const others = videos.filter((v) => v.id !== video.id);
  const sameCategory = others.filter((v) => v.categoryId === video.categoryId);
  const fallback = others.filter((v) => v.categoryId !== video.categoryId);
  return [...sameCategory, ...fallback].slice(0, limit);
}
