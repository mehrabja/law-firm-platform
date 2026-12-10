import type { Database, Json } from '@/types/supabase';
import type {
  NavItem,
  PageSectionBlock,
  SiteConfig,
  SiteLink,
  SitePage,
} from '@/types/content';
import {
  DEFAULT_CONSULTATION_CTA,
  DEFAULT_FOOTER_SECONDARY_LINKS,
  DEFAULT_HEADER_NAVIGATION,
  DEFAULT_LEGAL_LINKS,
  normalizeHeaderNavigation,
} from '@/lib/navigation';
import { isSafeHref, isSafeImageSrc, normalizeTiptapDoc, type TiptapDoc } from '@/lib/richText';

export function toJsonRecord(value: Json | null | undefined): Record<string, Json> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, Json>;
  }
  return {};
}

export function createUnconfiguredSiteSettings(): SiteConfig {
  return {
    isConfigured: false,
    missingFields: [
      'brand_name_fa',
      'primary_phone',
      'primary_email',
      'primary_address',
      'legal_disclaimer_fa',
    ],
    brandName: '',
    brandEnglish: '',
    tagline: '',
    demoNotice: '',
    prelaunchMode: true,
    commentsEnabled: false,
    logoUrl: undefined,
    defaultSeoTitle: undefined,
    defaultSeoDescription: undefined,
    consultationCta: DEFAULT_CONSULTATION_CTA,
    contact: {
      phoneDisplay: '',
      phoneHref: '',
      email: '',
      address: '',
      hours: '',
    },
    headerLinks: DEFAULT_HEADER_NAVIGATION,
    footerSummary: '',
    footerSecondaryLinks: DEFAULT_FOOTER_SECONDARY_LINKS,
    legalLinks: DEFAULT_LEGAL_LINKS,
    socialLinks: [],
    disclaimer: '',
    copyright: '',
  };
}

function parseNavLinks(value: Json | undefined): NavItem[] {
  if (!Array.isArray(value)) return [];
  const items: NavItem[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const rec = entry as Record<string, Json>;
    const label = typeof rec.label === 'string' ? rec.label.trim() : '';
    const href = typeof rec.href === 'string' ? rec.href.trim() : '';
    if (label && href && isSafeHref(href)) {
      items.push({ label, href });
    }
  }
  return items;
}

function parseSiteLinks(value: Json | undefined): SiteLink[] {
  if (!Array.isArray(value)) return [];
  const items: SiteLink[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const rec = entry as Record<string, Json>;
    const label = typeof rec.label === 'string' ? rec.label.trim() : '';
    const href = typeof rec.href === 'string' ? rec.href.trim() : '';
    if (label && href && isSafeHref(href)) {
      items.push({ label, href });
    }
  }
  return items;
}

export function mergeSiteSettingsRow(
  row: Database['public']['Views']['public_site_settings']['Row'] | null,
  mediaMap?: ReadonlyMap<string, { readonly url: string; readonly alt: string }>,
): SiteConfig {
  if (!row) {
    return createUnconfiguredSiteSettings();
  }

  const brandName = (row.brand_name_fa ?? '').trim();
  const brandEnglish = (row.brand_name_en ?? '').trim();
  const tagline = (row.tagline_fa ?? '').trim();
  const disclaimer = (row.legal_disclaimer_fa ?? '').trim();
  const phoneDisplay = (row.primary_phone ?? '').trim();
  const cleanPhoneDigits = phoneDisplay.replace(/[^\d+]/g, '');
  const phoneHref = cleanPhoneDigits.length >= 3 ? `tel:${cleanPhoneDigits}` : '';
  const email = (row.primary_email ?? '').trim();
  const address = (row.primary_address ?? '').trim();
  const hours = (row.office_hours ?? '').trim();

  const missingFields: string[] = [];
  if (!brandName) missingFields.push('brand_name_fa');
  if (!phoneDisplay) missingFields.push('primary_phone');
  if (!email) missingFields.push('primary_email');
  if (!address) missingFields.push('primary_address');
  if (!disclaimer) missingFields.push('legal_disclaimer_fa');

  const socialObj = toJsonRecord(row.social_links);
  const socialLinks: SiteLink[] = [];
  const socialMap: ReadonlyArray<readonly [string, string]> = [
    ['linkedin', 'لینکدین'],
    ['instagram', 'اینستاگرام'],
    ['telegram', 'تلگرام'],
    ['aparat', 'آپارات'],
  ];
  for (const [key, label] of socialMap) {
    const rawHref = socialObj[key];
    if (typeof rawHref === 'string') {
      const trimmed = rawHref.trim();
      if (trimmed && isSafeHref(trimmed)) {
        socialLinks.push({ label, href: trimmed });
      }
    }
  }

  const navObj = toJsonRecord(row.navigation_config);
  const rawHeaderLinks = parseNavLinks(navObj.headerLinks);
  const rawFooterLinks = parseSiteLinks(navObj.footerLinks);
  const footerSummary =
    typeof navObj.footerSummaryFa === 'string' ? navObj.footerSummaryFa.trim() : '';

  const seoObj = toJsonRecord(row.seo_defaults);
  const logoMediaId = typeof seoObj.logoMediaId === 'string' ? seoObj.logoMediaId.trim() : '';
  const resolvedMediaLogo = logoMediaId ? mediaMap?.get(logoMediaId)?.url : undefined;
  const rawLogoUrl = typeof seoObj.logoUrl === 'string' ? seoObj.logoUrl.trim() : '';
  const logoUrl =
    resolvedMediaLogo && isSafeImageSrc(resolvedMediaLogo)
      ? resolvedMediaLogo
      : rawLogoUrl && isSafeImageSrc(rawLogoUrl)
        ? rawLogoUrl
        : undefined;

  const defaultSeoTitle =
    typeof seoObj.defaultTitle === 'string' && seoObj.defaultTitle.trim()
      ? seoObj.defaultTitle.trim()
      : undefined;
  const defaultSeoDescription =
    typeof seoObj.defaultDescription === 'string' && seoObj.defaultDescription.trim()
      ? seoObj.defaultDescription.trim()
      : undefined;

  return {
    isConfigured: brandName.length > 0,
    missingFields,
    brandName,
    brandEnglish,
    tagline,
    demoNotice: '',
    prelaunchMode: Boolean(row.prelaunch_mode),
    commentsEnabled: Boolean(row.comments_enabled),
    logoUrl,
    defaultSeoTitle,
    defaultSeoDescription,
    consultationCta: DEFAULT_CONSULTATION_CTA,
    contact: {
      phoneDisplay,
      phoneHref,
      email,
      address,
      hours,
    },
    headerLinks: normalizeHeaderNavigation(rawHeaderLinks),
    footerSummary,
    footerSecondaryLinks:
      rawFooterLinks.length > 0 ? rawFooterLinks : DEFAULT_FOOTER_SECONDARY_LINKS,
    legalLinks: DEFAULT_LEGAL_LINKS,
    socialLinks,
    disclaimer,
    copyright: brandName ? `© ${brandName} — تمامی حقوق محفوظ است.` : '',
  };
}

function parseLinkField(raw: Json | undefined): SiteLink | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const rec = raw as Record<string, Json>;
  const label = typeof rec.label === 'string' ? rec.label.trim() : '';
  const href = typeof rec.href === 'string' ? rec.href.trim() : '';
  if (!label || !href || !isSafeHref(href)) return undefined;
  return { label, href };
}

export function parseSitePageSections(rawSections: Json): {
  readonly sections: readonly PageSectionBlock[];
  readonly bodyDoc?: TiptapDoc;
} {
  if (!Array.isArray(rawSections)) {
    const obj = toJsonRecord(rawSections);
    if (obj.body_json) {
      return {
        sections: [{ type: 'rich_text', bodyDoc: normalizeTiptapDoc(obj.body_json) }],
        bodyDoc: normalizeTiptapDoc(obj.body_json),
      };
    }
    return { sections: [] };
  }

  const sections: PageSectionBlock[] = [];
  let primaryDoc: TiptapDoc | undefined;

  for (const item of rawSections) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, Json>;
    const type = typeof rec.type === 'string' && rec.type.trim() ? rec.type.trim() : 'section';
    const bodyDoc = rec.body_json ? normalizeTiptapDoc(rec.body_json) : undefined;
    if (!primaryDoc && bodyDoc) {
      primaryDoc = bodyDoc;
    }

    const items = Array.isArray(rec.items)
      ? rec.items.filter(
          (entry): entry is Record<string, Json> =>
            Boolean(entry) && typeof entry === 'object' && !Array.isArray(entry),
        )
      : undefined;

    const highlights = Array.isArray(rec.highlights)
      ? rec.highlights
          .filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
          .map((entry) => entry.trim())
      : Array.isArray(rec.items)
        ? rec.items
            .filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
            .map((entry) => entry.trim())
        : undefined;

    const imageUrl =
      typeof rec.imageUrl === 'string' && isSafeImageSrc(rec.imageUrl)
        ? rec.imageUrl.trim()
        : undefined;

    sections.push({
      type,
      key: typeof rec.key === 'string' ? rec.key.trim() : undefined,
      title: typeof rec.title === 'string' ? rec.title.trim() : undefined,
      subtitle: typeof rec.subtitle === 'string' ? rec.subtitle.trim() : undefined,
      kicker: typeof rec.kicker === 'string' ? rec.kicker.trim() : undefined,
      body: typeof rec.body === 'string' ? rec.body.trim() : undefined,
      bodyDoc,
      items,
      highlights: highlights && highlights.length > 0 ? highlights : undefined,
      primaryCta: parseLinkField(rec.primaryCta),
      secondaryCta: parseLinkField(rec.secondaryCta),
      imageUrl,
      imageAlt: typeof rec.imageAlt === 'string' ? rec.imageAlt.trim() : undefined,
    });
  }

  return {
    sections,
    bodyDoc: primaryDoc,
  };
}

export function mapPublicPageRow(
  row: Database['public']['Views']['public_pages']['Row'],
  formatPersianDateFn: (iso: string | null | undefined) => string,
): SitePage {
  const heroObj = toJsonRecord(row.hero_section);
  const parsedSections = parseSitePageSections(row.sections);
  return {
    id: row.id,
    slug: row.slug,
    status: 'published',
    publishedAt: formatPersianDateFn(row.published_at ?? row.updated_at),
    publishedIso: row.published_at ?? row.updated_at,
    updatedAt: row.updated_at,
    seoTitle: row.seo_title || row.title,
    seoDescription: row.seo_description || row.subtitle,
    isDemo: row.is_demo,
    title: row.title,
    subtitle: row.subtitle,
    heroEyebrow: typeof heroObj.eyebrow === 'string' ? heroObj.eyebrow.trim() : '',
    heroSummary: typeof heroObj.summary === 'string' ? heroObj.summary.trim() : '',
    heroData: heroObj as Readonly<Record<string, unknown>>,
    bodyDoc: parsedSections.bodyDoc,
    sections: parsedSections.sections,
  };
}
