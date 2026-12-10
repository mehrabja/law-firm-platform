import type { ImageMetadata } from 'astro';
import type { TiptapDoc } from '@/lib/richText';

/**
 * Shared publication lifecycle statuses aligned with the future Supabase CMS.
 */
export type PublicationStatus = 'draft' | 'in_review' | 'published' | 'archived';

/**
 * Structured rich-text blocks that map cleanly to Tiptap/JSONB in Phase 6-7
 * and render safely without raw HTML injection.
 */
export type RichTextBlock =
  | {
      readonly type: 'heading';
      readonly level: 2 | 3;
      readonly id: string;
      readonly text: string;
    }
  | {
      readonly type: 'paragraph';
      readonly text: string;
    }
  | {
      readonly type: 'quote';
      readonly text: string;
      readonly attribution?: string;
    }
  | {
      readonly type: 'list';
      readonly ordered?: boolean;
      readonly items: readonly string[];
    }
  | {
      readonly type: 'callout';
      readonly title: string;
      readonly text: string;
    };

export type EditorialPlateVariant =
  | 'architectural-arch'
  | 'legal-monograph'
  | 'chambers-grid'
  | 'counsel-seal';

export interface MediaAsset {
  readonly image?: ImageMetadata;
  readonly remoteSrc?: string;
  readonly alt: string;
  readonly position?: string;
  readonly plateVariant?: EditorialPlateVariant;
  readonly plateLabel?: string;
  readonly plateSublabel?: string;
  readonly caption?: string;
  readonly isPlaceholder?: boolean;
}

export interface PublishableEntity {
  readonly id: string;
  readonly slug: string;
  readonly status: PublicationStatus;
  readonly publishedAt: string; // Persian formatted display date or ISO-ready string
  readonly publishedIso: string; // ISO 8601 date for <time datetime> & sorting
  readonly updatedAt?: string;
  readonly seoTitle: string;
  readonly seoDescription: string;
  readonly isDemo: boolean;
}

export interface Category {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly description: string;
  readonly scope: 'article' | 'blog' | 'video' | 'shared';
}

export interface Tag {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
}

export interface PracticeAreaFaq {
  readonly id: string;
  readonly question: string;
  readonly answer: string;
}

export interface PracticeArea extends PublishableEntity {
  readonly index: number;
  readonly title: string;
  readonly englishSubtitle: string;
  readonly summary: string;
  readonly intro: string;
  readonly editorialLayout: 'split' | 'monograph' | 'band';
  readonly scopeOfServices: readonly string[];
  readonly mattersHandled: readonly {
    readonly title: string;
    readonly description: string;
  }[];
  readonly firmApproach: readonly {
    readonly step: string;
    readonly title: string;
    readonly detail: string;
  }[];
  readonly keyDeliverables: readonly string[];
  readonly lawyerIds: readonly string[];
  readonly relatedArticleIds: readonly string[];
  readonly relatedVideoIds: readonly string[];
  readonly faqs: readonly PracticeAreaFaq[];
  readonly cover: MediaAsset;
  readonly featured: boolean;
}

export interface Lawyer extends PublishableEntity {
  readonly fullName: string;
  readonly englishName: string;
  readonly role: string;
  readonly seniorityLabel: string;
  readonly shortBio: string;
  readonly fullBio: readonly string[];
  readonly fullBioDoc?: TiptapDoc;
  readonly practiceAreaIds: readonly string[];
  readonly focusAreas: readonly string[];
  readonly education: readonly {
    readonly degree: string;
    readonly institution: string;
    readonly note: string;
  }[];
  readonly experience: readonly {
    readonly role: string;
    readonly period: string;
    readonly detail: string;
  }[];
  readonly memberships: readonly string[];
  readonly languages: readonly string[];
  readonly portrait: MediaAsset;
  readonly featured: boolean;
}

export interface LegalArticle extends PublishableEntity {
  readonly title: string;
  readonly subtitle: string;
  readonly excerpt: string;
  readonly authorId: string;
  readonly categoryId: string;
  readonly tagIds: readonly string[];
  readonly practiceAreaIds: readonly string[];
  readonly readingMinutes: number;
  readonly cover: MediaAsset;
  readonly body: readonly RichTextBlock[];
  readonly bodyDoc?: TiptapDoc;
  readonly keyTakeaways: readonly string[];
  readonly legalDisclaimer: string;
  readonly featured: boolean;
}

export interface BlogPost extends PublishableEntity {
  readonly title: string;
  readonly excerpt: string;
  readonly authorId: string;
  readonly categoryId: string;
  readonly tagIds: readonly string[];
  readonly readingMinutes: number;
  readonly cover: MediaAsset;
  readonly body: readonly RichTextBlock[];
  readonly bodyDoc?: TiptapDoc;
  readonly featured: boolean;
}

export interface EducationalVideo extends PublishableEntity {
  readonly title: string;
  readonly summary: string;
  readonly description: string;
  readonly categoryId: string;
  readonly presenterId: string;
  readonly practiceAreaIds: readonly string[];
  readonly relatedArticleIds: readonly string[];
  readonly duration: string;
  readonly durationSeconds: number;
  readonly keyTakeaways: readonly string[];
  readonly cover: MediaAsset;
  /**
   * Mux streaming metadata populated via Supabase & Phase 8 Mux webhooks.
   * Demo fallback videos remain in `placeholder_phase_3` with null playbackId.
   */
  readonly mux: {
    readonly playbackId: string | null;
    readonly status: 'ready' | 'processing' | 'errored' | 'placeholder_phase_3';
    readonly note: string;
  };
  readonly featured: boolean;
}

export interface FaqItem {
  readonly id: string;
  readonly question: string;
  readonly answer: string;
  readonly practiceAreaSlug?: string;
}

export interface FaqGroup {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly description: string;
  readonly relatedPracticeAreaSlug?: string;
  readonly items: readonly FaqItem[];
}

export interface OfficeLocation extends PublishableEntity {
  readonly name: string;
  readonly city: string;
  readonly roleLabel: string;
  readonly address: string;
  readonly postalNote: string;
  readonly phoneDisplay: string;
  readonly phoneHref: string;
  readonly email: string;
  readonly hours: string;
  readonly appointmentNote: string;
  readonly servicesAvailable: readonly string[];
  readonly cover: MediaAsset;
}

/**
 * Prepared CMS-ready interfaces for real testimonials and anonymized case studies.
 * Intentionally kept empty in Phase 3 to avoid fabricating client endorsements or outcomes.
 */
export interface Testimonial extends PublishableEntity {
  readonly clientLabel: string;
  readonly clientRole: string;
  readonly quote: string;
  readonly practiceAreaId?: string;
  readonly verifiedByFirm: boolean;
}

export interface CaseStudy extends PublishableEntity {
  readonly title: string;
  readonly practiceAreaId: string;
  readonly summary: string;
  readonly anonymizedOutcome: string;
  readonly verifiedByFirm: boolean;
}

export interface NavItem {
  readonly label: string;
  readonly href: string;
  readonly hasMegaMenu?: boolean;
}

export interface SiteLink {
  readonly label: string;
  readonly href: string;
}

export interface MegaMenuGroup {
  readonly title: string;
  readonly description: string;
  readonly items: readonly {
    readonly label: string;
    readonly summary: string;
    readonly href: string;
  }[];
}

export interface SiteConfig {
  readonly isConfigured: boolean;
  readonly missingFields: readonly string[];
  readonly brandName: string;
  readonly brandEnglish: string;
  readonly tagline: string;
  readonly demoNotice: string;
  readonly prelaunchMode: boolean;
  readonly commentsEnabled: boolean;
  readonly logoUrl?: string;
  readonly defaultSeoTitle?: string;
  readonly defaultSeoDescription?: string;
  readonly consultationCta: SiteLink;
  readonly contact: {
    readonly phoneDisplay: string;
    readonly phoneHref: string;
    readonly email: string;
    readonly address: string;
    readonly hours: string;
  };
  readonly headerLinks: readonly NavItem[];
  readonly footerSummary: string;
  readonly footerSecondaryLinks: readonly SiteLink[];
  readonly legalLinks: readonly SiteLink[];
  readonly socialLinks: readonly SiteLink[];
  readonly disclaimer: string;
  readonly copyright: string;
}

export interface PageSectionBlock {
  readonly type: string;
  readonly key?: string;
  readonly title?: string;
  readonly subtitle?: string;
  readonly kicker?: string;
  readonly body?: string;
  readonly bodyDoc?: TiptapDoc;
  readonly items?: readonly Record<string, unknown>[];
  readonly highlights?: readonly string[];
  readonly primaryCta?: SiteLink;
  readonly secondaryCta?: SiteLink;
  readonly imageUrl?: string;
  readonly imageAlt?: string;
}

export interface SitePage extends PublishableEntity {
  readonly title: string;
  readonly subtitle: string;
  readonly heroEyebrow: string;
  readonly heroSummary: string;
  readonly heroData: Readonly<Record<string, unknown>>;
  readonly bodyDoc?: TiptapDoc;
  readonly sections: readonly PageSectionBlock[];
}

export interface PublicComment {
  readonly id: string;
  readonly targetType: 'article' | 'blog' | 'video';
  readonly targetId: string;
  readonly authorName: string;
  readonly body: string;
  readonly createdAt: string;
  readonly createdIso: string;
}

