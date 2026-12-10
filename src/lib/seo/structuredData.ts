import type {
  BlogPost,
  EducationalVideo,
  Lawyer,
  LegalArticle,
  MediaAsset,
  OfficeLocation,
  PracticeArea,
  SiteConfig,
} from '../../types/content';
import {
  buildAbsoluteAssetUrl,
  buildCanonicalUrl,
  SITE_CANONICAL_BASE,
} from '../config';

export type JsonLdNode = Readonly<Record<string, unknown>>;

export interface SeoBreadcrumb {
  readonly label: string;
  readonly href?: string;
}

export interface SeoFaqItem {
  readonly question: string;
  readonly answer: string;
}

export const DEFAULT_OG_IMAGE_PATH = '/og-default.svg';

/**
 * Safely serializes JSON-LD so untrusted strings can never break out of
 * a <script type="application/ld+json"> tag (XSS protection).
 */
export function serializeJsonLd(schema: JsonLdNode): string {
  return JSON.stringify(schema)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/**
 * Resolves a MediaAsset (Astro imported ImageMetadata or remote Supabase URL)
 * to an absolute URL suitable for OpenGraph and JSON-LD `image` fields.
 */
export function resolveMediaAbsoluteUrl(
  media: MediaAsset | undefined,
  canonicalBase: string = SITE_CANONICAL_BASE,
): string | undefined {
  if (!media) return undefined;
  if (media.remoteSrc) {
    return buildAbsoluteAssetUrl(media.remoteSrc, canonicalBase);
  }
  if (media.image?.src) {
    return buildAbsoluteAssetUrl(media.image.src, canonicalBase);
  }
  return undefined;
}

/**
 * Converts duration formats like "14:25", "۱۴:۲۵", "1:05:10", or seconds
 * into ISO 8601 duration strings (e.g., "PT14M25S", "PT1H5M10S") for VideoObject JSON-LD.
 */
export function formatDurationIso8601(
  rawDuration: string | number | null | undefined,
): string | undefined {
  if (typeof rawDuration === 'number' && Number.isFinite(rawDuration) && rawDuration > 0) {
    const totalSeconds = Math.round(rawDuration);
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    return `PT${h > 0 ? `${h}H` : ''}${m > 0 ? `${m}M` : ''}${s > 0 || (h === 0 && m === 0) ? `${s}S` : ''}`;
  }

  if (typeof rawDuration !== 'string') return undefined;
  const ascii = rawDuration
    .replace(/[۰-۹]/g, (ch) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(ch)))
    .replace(/[٠-٩]/g, (ch) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(ch)))
    .trim();

  if (/^PT(?:\d+H)?(?:\d+M)?(?:\d+S)?$/i.test(ascii) && ascii.length > 2) {
    return ascii.toUpperCase();
  }

  const parts = ascii.split(':').map((p) => Number.parseInt(p.trim(), 10));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) {
    return undefined;
  }

  if (parts.length === 2) {
    const [m, s] = parts;
    if (m === 0 && s === 0) return undefined;
    return `PT${m > 0 ? `${m}M` : ''}${s > 0 ? `${s}S` : ''}`;
  }

  if (parts.length === 3) {
    const [h, m, s] = parts;
    if (h === 0 && m === 0 && s === 0) return undefined;
    return `PT${h > 0 ? `${h}H` : ''}${m > 0 ? `${m}M` : ''}${s > 0 ? `${s}S` : ''}`;
  }

  return undefined;
}

/**
 * Builds WebSite structured data for the Persian Law Firm homepage.
 */
export function buildWebSiteSchema(
  siteSettings: SiteConfig,
  canonicalBase: string = SITE_CANONICAL_BASE,
): JsonLdNode {
  const siteUrl = buildCanonicalUrl('/', canonicalBase);
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${siteUrl}#website`,
    ...(siteSettings.brandName ? { name: siteSettings.brandName } : {}),
    ...(siteSettings.brandEnglish ? { alternateName: siteSettings.brandEnglish } : {}),
    url: siteUrl,
    inLanguage: 'fa-IR',
    ...(siteSettings.tagline ? { description: siteSettings.tagline } : {}),
  };
}

/**
 * Builds LegalService structured data for the firm identity, contact, and offices.
 */
export function buildLegalServiceSchema(
  siteSettings: SiteConfig,
  offices: readonly OfficeLocation[] = [],
  canonicalBase: string = SITE_CANONICAL_BASE,
): JsonLdNode {
  const siteUrl = buildCanonicalUrl('/', canonicalBase);
  const logoUrl = buildAbsoluteAssetUrl(
    siteSettings.logoUrl ?? DEFAULT_OG_IMAGE_PATH,
    canonicalBase,
  );
  const primaryOffice = offices[0];
  const resolvedAddress = primaryOffice?.address || siteSettings.contact.address;

  return {
    '@context': 'https://schema.org',
    '@type': 'LegalService',
    '@id': `${siteUrl}#organization`,
    ...(siteSettings.brandName ? { name: siteSettings.brandName } : {}),
    ...(siteSettings.brandEnglish ? { alternateName: siteSettings.brandEnglish } : {}),
    url: siteUrl,
    ...(siteSettings.tagline ? { description: siteSettings.tagline } : {}),
    image: logoUrl,
    ...(siteSettings.contact.phoneDisplay ? { telephone: siteSettings.contact.phoneDisplay } : {}),
    ...(siteSettings.contact.email ? { email: siteSettings.contact.email } : {}),
    inLanguage: 'fa-IR',
    areaServed: {
      '@type': 'Country',
      name: 'Iran',
    },
    knowsLanguage: ['fa', 'en'],
    ...(resolvedAddress
      ? {
          address: {
            '@type': 'PostalAddress',
            streetAddress: resolvedAddress,
            ...(primaryOffice?.city ? { addressLocality: primaryOffice.city } : {}),
            addressCountry: 'IR',
          },
        }
      : {}),
  };
}

/**
 * Builds BreadcrumbList structured data matching visible Breadcrumbs.astro items.
 */
export function buildBreadcrumbListSchema(
  items: readonly SeoBreadcrumb[],
  currentPath: string,
  canonicalBase: string = SITE_CANONICAL_BASE,
): JsonLdNode {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => {
      const isLast = idx === items.length - 1;
      const resolvedHref = item.href ?? (isLast ? currentPath : undefined);
      return {
        '@type': 'ListItem',
        position: idx + 1,
        name: item.label,
        ...(resolvedHref ? { item: buildCanonicalUrl(resolvedHref, canonicalBase) } : {}),
      };
    }),
  };
}

/**
 * Builds Service structured data for an individual Practice Area page.
 */
export function buildPracticeAreaSchema(
  area: PracticeArea,
  brandName: string,
  canonicalBase: string = SITE_CANONICAL_BASE,
): JsonLdNode {
  const url = buildCanonicalUrl(`/practice-areas/${area.slug}`, canonicalBase);
  const siteUrl = buildCanonicalUrl('/', canonicalBase);
  const imageUrl =
    resolveMediaAbsoluteUrl(area.cover, canonicalBase) ??
    buildAbsoluteAssetUrl(DEFAULT_OG_IMAGE_PATH, canonicalBase);

  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    '@id': `${url}#service`,
    name: area.title,
    alternateName: area.englishSubtitle,
    serviceType: 'LegalService',
    description: area.seoDescription || area.summary,
    url,
    image: imageUrl,
    inLanguage: 'fa-IR',
    provider: {
      '@type': 'LegalService',
      '@id': `${siteUrl}#organization`,
      name: brandName,
      url: siteUrl,
    },
  };
}

/**
 * Builds Attorney structured data for an individual lawyer profile page.
 * Strictly avoids fabricating bar license numbers or unverified credentials.
 */
export function buildAttorneySchema(
  lawyer: Lawyer,
  brandName: string,
  practiceAreaNames: readonly string[],
  canonicalBase: string = SITE_CANONICAL_BASE,
): JsonLdNode {
  const url = buildCanonicalUrl(`/lawyers/${lawyer.slug}`, canonicalBase);
  const siteUrl = buildCanonicalUrl('/', canonicalBase);
  const imageUrl =
    resolveMediaAbsoluteUrl(lawyer.portrait, canonicalBase) ??
    buildAbsoluteAssetUrl(DEFAULT_OG_IMAGE_PATH, canonicalBase);

  return {
    '@context': 'https://schema.org',
    '@type': 'Attorney',
    '@id': `${url}#attorney`,
    name: lawyer.fullName,
    alternateName: lawyer.englishName,
    jobTitle: lawyer.role,
    description: lawyer.seoDescription || lawyer.shortBio,
    url,
    image: imageUrl,
    knowsLanguage: lawyer.languages,
    ...(practiceAreaNames.length > 0 ? { knowsAbout: practiceAreaNames } : {}),
    worksFor: {
      '@type': 'LegalService',
      '@id': `${siteUrl}#organization`,
      name: brandName,
      url: siteUrl,
    },
  };
}

/**
 * Builds Article or BlogPosting structured data for legal articles and blog posts.
 */
export function buildArticleSchema(options: {
  readonly schemaType: 'Article' | 'BlogPosting';
  readonly article: LegalArticle | BlogPost;
  readonly pathname: string;
  readonly author?: Lawyer;
  readonly brandName: string;
  readonly canonicalBase?: string;
}): JsonLdNode {
  const canonicalBase = options.canonicalBase ?? SITE_CANONICAL_BASE;
  const url = buildCanonicalUrl(options.pathname, canonicalBase);
  const siteUrl = buildCanonicalUrl('/', canonicalBase);
  const imageUrl =
    resolveMediaAbsoluteUrl(options.article.cover, canonicalBase) ??
    buildAbsoluteAssetUrl(DEFAULT_OG_IMAGE_PATH, canonicalBase);
  const logoUrl = buildAbsoluteAssetUrl(DEFAULT_OG_IMAGE_PATH, canonicalBase);

  return {
    '@context': 'https://schema.org',
    '@type': options.schemaType,
    '@id': `${url}#article`,
    headline: options.article.title,
    description: options.article.seoDescription || options.article.excerpt,
    inLanguage: 'fa-IR',
    url,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': url,
    },
    datePublished: options.article.publishedIso,
    image: imageUrl ? [imageUrl] : undefined,
    author: options.author
      ? {
          '@type': 'Person',
          name: options.author.fullName,
          url: buildCanonicalUrl(`/lawyers/${options.author.slug}`, canonicalBase),
        }
      : {
          '@type': 'Organization',
          name: options.brandName,
          url: siteUrl,
        },
    publisher: {
      '@type': 'LegalService',
      '@id': `${siteUrl}#organization`,
      name: options.brandName,
      url: siteUrl,
      logo: {
        '@type': 'ImageObject',
        url: logoUrl,
      },
    },
  };
}

/**
 * Builds VideoObject structured data for educational legal video pages.
 */
export function buildVideoObjectSchema(options: {
  readonly video: EducationalVideo;
  readonly presenter?: Lawyer;
  readonly brandName: string;
  readonly canonicalBase?: string;
}): JsonLdNode {
  const canonicalBase = options.canonicalBase ?? SITE_CANONICAL_BASE;
  const url = buildCanonicalUrl(`/videos/${options.video.slug}`, canonicalBase);
  const siteUrl = buildCanonicalUrl('/', canonicalBase);
  const playbackId =
    options.video.mux.status === 'ready' && options.video.mux.playbackId
      ? options.video.mux.playbackId.trim()
      : null;

  const thumbnailUrl =
    resolveMediaAbsoluteUrl(options.video.cover, canonicalBase) ??
    (playbackId ? `https://image.mux.com/${playbackId}/thumbnail.webp?time=2` : undefined) ??
    buildAbsoluteAssetUrl(DEFAULT_OG_IMAGE_PATH, canonicalBase);

  const isoDuration = formatDurationIso8601(options.video.duration);

  return {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    '@id': `${url}#video`,
    name: options.video.title,
    description: options.video.seoDescription || options.video.description,
    inLanguage: 'fa-IR',
    uploadDate: options.video.publishedIso,
    thumbnailUrl: thumbnailUrl ? [thumbnailUrl] : undefined,
    ...(isoDuration ? { duration: isoDuration } : {}),
    ...(playbackId
      ? {
          contentUrl: `https://stream.mux.com/${playbackId}.m3u8`,
          embedUrl: url,
        }
      : {}),
    publisher: {
      '@type': 'LegalService',
      '@id': `${siteUrl}#organization`,
      name: options.brandName,
      url: siteUrl,
    },
    ...(options.presenter
      ? {
          author: {
            '@type': 'Person',
            name: options.presenter.fullName,
            url: buildCanonicalUrl(`/lawyers/${options.presenter.slug}`, canonicalBase),
          },
        }
      : {}),
  };
}

/**
 * Builds FAQPage structured data for /faqs and practice area FAQ sections.
 */
export function buildFaqPageSchema(items: readonly SeoFaqItem[]): JsonLdNode {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    inLanguage: 'fa-IR',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };
}
