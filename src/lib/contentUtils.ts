import type { PublishableEntity, RichTextBlock } from '@/types/content';
import type { TiptapDoc } from '@/lib/richText';

export interface TocItem {
  readonly id: string;
  readonly text: string;
  readonly level: 2 | 3;
}

export interface ContentFilterCriteria {
  readonly query?: string;
  readonly categorySlug?: string;
  readonly tagSlug?: string;
}

export interface FilterableContentItem {
  readonly title: string;
  readonly excerpt: string;
  readonly categorySlug: string;
  readonly tagSlugs: readonly string[];
}

export interface PaginationResult<T> {
  readonly items: readonly T[];
  readonly totalItems: number;
  readonly totalPages: number;
  readonly currentPage: number;
  readonly hasMore: boolean;
}

export interface ConsultationFormInput {
  readonly fullName: string;
  readonly phone: string;
  readonly email: string;
  readonly practiceArea: string;
  readonly contactMethod: string;
  readonly summary: string;
  readonly confidentialityAccepted: boolean;
}

export interface ConsultationValidationResult {
  readonly valid: boolean;
  readonly errors: Partial<Record<keyof ConsultationFormInput, string>>;
}

/**
 * Filters entities to only those with publication status === 'published'.
 * Preserves public/draft separation ahead of Phase 5 Supabase integration.
 */
export function getPublishedItems<T extends PublishableEntity>(items: readonly T[]): readonly T[] {
  return items.filter((item) => item.status === 'published');
}

/**
 * Extracts Table of Contents heading entries from structured rich text blocks.
 */
export function extractArticleToc(
  blocks: readonly RichTextBlock[],
  richTextDoc?: TiptapDoc,
): readonly TocItem[] {
  if (richTextDoc && richTextDoc.content.length > 0) {
    return extractTiptapToc(richTextDoc);
  }
  return blocks
    .filter((block): block is Extract<RichTextBlock, { type: 'heading' }> => block.type === 'heading')
    .map((block) => ({
      id: block.id,
      text: block.text,
      level: block.level,
    }));
}

/**
 * Computes deterministic anchor IDs for Tiptap H2/H3 heading nodes.
 * Shared between `extractTiptapToc` and `TiptapJsonRenderer.astro`.
 */
export function buildTiptapHeadingId(
  node: TiptapDoc['content'][number],
  index: number,
): string | null {
  if (node.type !== 'heading') return null;
  const rawLevel = node.attrs?.level ?? 2;
  if (rawLevel !== 2 && rawLevel !== 3) return null;
  const text = (node.content ?? [])
    .map((child) => (child.type === 'text' && child.text ? child.text : ''))
    .join('')
    .trim();
  if (!text) return null;
  const slug = text
    .toLowerCase()
    .replace(/[\u200C\u200D]/g, '-')
    .replace(/[^a-z0-9\u0600-\u06FF\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return slug ? `sec-${slug}` : `sec-${index + 1}`;
}

/**
 * Extracts Table of Contents heading entries (H2 & H3) from a Tiptap JSON document,
 * generating identical anchor IDs to `TiptapJsonRenderer.astro`.
 */
export function extractTiptapToc(doc: TiptapDoc): readonly TocItem[] {
  const items: TocItem[] = [];
  doc.content.forEach((node, index) => {
    if (node.type !== 'heading') return;
    const rawLevel = node.attrs?.level ?? 2;
    if (rawLevel !== 2 && rawLevel !== 3) return;
    const text = (node.content ?? [])
      .map((child) => (child.type === 'text' && child.text ? child.text : ''))
      .join('')
      .trim();
    const id = buildTiptapHeadingId(node, index);
    if (!text || !id) return;
    items.push({
      id,
      text,
      level: rawLevel,
    });
  });
  return items;
}

/**
 * Pure client/server filter logic for articles, blog posts, and video archives.
 */
export function filterContentItems<T extends FilterableContentItem>(
  items: readonly T[],
  criteria: ContentFilterCriteria
): readonly T[] {
  const normalizedQuery = (criteria.query ?? '').trim().toLocaleLowerCase('fa');
  const category = (criteria.categorySlug ?? '').trim();
  const tag = (criteria.tagSlug ?? '').trim();

  return items.filter((item) => {
    if (category && category !== 'all' && item.categorySlug !== category) {
      return false;
    }
    if (tag && tag !== 'all' && !item.tagSlugs.includes(tag)) {
      return false;
    }
    if (normalizedQuery) {
      const haystack = `${item.title} ${item.excerpt}`.toLocaleLowerCase('fa');
      return haystack.includes(normalizedQuery);
    }
    return true;
  });
}

/**
 * Pure pagination helper for progressive archive pagination / load-more.
 */
export function paginateItems<T>(
  items: readonly T[],
  page: number,
  pageSize: number
): PaginationResult<T> {
  const safePageSize = Math.max(1, pageSize);
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const start = (currentPage - 1) * safePageSize;
  const end = start + safePageSize;

  return {
    items: items.slice(start, end),
    totalItems,
    totalPages,
    currentPage,
    hasMore: currentPage < totalPages,
  };
}

/**
 * Pure client-side validation for the Phase 3 Consultation Form Preview.
 * Does NOT transmit or store data.
 */
export function validateConsultationForm(
  input: ConsultationFormInput
): ConsultationValidationResult {
  const errors: Partial<Record<keyof ConsultationFormInput, string>> = {};

  if (input.fullName.trim().length < 3) {
    errors.fullName = 'لطفاً نام و نام خانوادگی خود را به‌طور کامل وارد کنید (حداقل ۳ نویسه).';
  }

  const normalizedPhone = input.phone.replace(/[\s\-()]/g, '');
  if (!/^(\+?\d{8,15}|[۰-۹+]{8,15})$/.test(normalizedPhone)) {
    errors.phone = 'لطفاً یک شماره تماس معتبر وارد کنید.';
  }

  if (input.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    errors.email = 'نشانی ایمیل واردشده معتبر نیست.';
  }

  if (!input.practiceArea.trim()) {
    errors.practiceArea = 'لطفاً حوزه تخصصی مرتبط با موضوع خود را انتخاب کنید.';
  }

  if (!input.contactMethod.trim()) {
    errors.contactMethod = 'لطفاً روش ترجیحی تماس را مشخص کنید.';
  }

  if (input.summary.trim().length < 15) {
    errors.summary =
      'لطفاً خلاصه‌ای کوتاه و غیرمحرمانه از موضوع حقوقی خود بنویسید (حداقل ۱۵ نویسه).';
  }

  if (!input.confidentialityAccepted) {
    errors.confidentialityAccepted =
      'تایید آگاهی از شرایط سلب مسئولیت و عدم ارسال اسناد محرمانه الزامی است.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}
