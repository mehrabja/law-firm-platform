import type { MegaMenuGroup, NavItem, PracticeArea, SiteLink } from '@/types/content';

/**
 * Structural UI route navigation constants (zero business contact data or firm claims).
 * Site settings from Supabase override headerLinks / footerSecondaryLinks when configured.
 */
export const DEFAULT_HEADER_NAVIGATION: readonly NavItem[] = [
  { label: 'صفحه اصلی', href: '/' },
  { label: 'درباره ما', href: '/about' },
  { label: 'حوزه‌های تخصصی', href: '/practice-areas', hasMegaMenu: true },
  { label: 'وکلا', href: '/lawyers' },
  { label: 'مقالات', href: '/articles' },
  { label: 'وبلاگ', href: '/blog' },
  { label: 'ویدئوهای آموزشی', href: '/videos' },
  { label: 'تماس با ما', href: '/contact' },
] as const;

export const DEFAULT_CONSULTATION_CTA: SiteLink = {
  label: 'درخواست مشاوره',
  href: '/consultation',
} as const;

export const DEFAULT_FOOTER_SECONDARY_LINKS: readonly SiteLink[] = [
  { label: 'پرسش‌های متداول', href: '/faqs' },
  { label: 'دفاتر و شعب', href: '/offices' },
  { label: 'درخواست مشاوره', href: '/consultation' },
] as const;

export const DEFAULT_LEGAL_LINKS: readonly SiteLink[] = [
  { label: 'حریم خصوصی', href: '/privacy-policy' },
  { label: 'سلب مسئولیت حقوقی', href: '/legal-disclaimer' },
  { label: 'شرایط استفاده', href: '/terms' },
] as const;

export const CORE_CMS_PAGE_TEMPLATES: ReadonlyArray<{
  readonly slug: string;
  readonly defaultTitle: string;
  readonly descriptionFa: string;
}> = [
  { slug: 'home', defaultTitle: 'صفحه اصلی', descriptionFa: 'بخش‌های ساختاریافته صفحه نخست وب‌سایت' },
  { slug: 'about', defaultTitle: 'درباره ما', descriptionFa: 'معرفی ساختار، اصول و تاریخچه موسسه' },
  { slug: 'contact', defaultTitle: 'تماس با ما', descriptionFa: 'توضیحات صفحه تماس و راهنمای هماهنگی' },
  { slug: 'privacy-policy', defaultTitle: 'سیاست حفظ حریم خصوصی', descriptionFa: 'سیاست پردازش و نگهداری اطلاعات مراجعین' },
  { slug: 'legal-disclaimer', defaultTitle: 'سلب مسئولیت حقوقی', descriptionFa: 'حدود مسئولیت مطالب و خدمات وب‌سایت' },
  { slug: 'terms', defaultTitle: 'شرایط استفاده', descriptionFa: 'مقررات بهره‌برداری از محتوا و خدمات آنلاین' },
] as const;

/**
 * Ensures header navigation links loaded from Supabase preserve the MegaMenu toggle
 * on the /practice-areas route.
 */
export function normalizeHeaderNavigation(links: readonly NavItem[]): readonly NavItem[] {
  const source = links.length > 0 ? links : DEFAULT_HEADER_NAVIGATION;
  return source.map((item) => ({
    label: item.label,
    href: item.href,
    hasMegaMenu: item.hasMegaMenu ?? item.href.replace(/\/+$/, '') === '/practice-areas',
  }));
}

/**
 * Builds MegaMenu groups dynamically from published Supabase practice areas.
 */
export function buildPracticeAreaMegaMenu(
  practiceAreas: readonly PracticeArea[],
): readonly MegaMenuGroup[] {
  if (practiceAreas.length === 0) return [];

  const splitIdx = Math.ceil(practiceAreas.length / 2);
  const firstHalf = practiceAreas.slice(0, splitIdx);
  const secondHalf = practiceAreas.slice(splitIdx);

  const groups: MegaMenuGroup[] = [];

  if (firstHalf.length > 0) {
    groups.push({
      title: 'حوزه‌های تخصصی محوری',
      description: 'مشاوره حقوقی ساختاریافته و دفاع مستند بر پایه تخصص‌محوری',
      items: firstHalf.map((area) => ({
        label: area.title,
        summary: area.summary,
        href: `/practice-areas/${area.slug}`,
      })),
    });
  }

  if (secondHalf.length > 0) {
    groups.push({
      title: 'سایر دپارتمان‌های تخصصی',
      description: 'پشتیبانی حقوقی جامع در پرونده‌های تخصصی و قراردادهای مرتبط',
      items: secondHalf.map((area) => ({
        label: area.title,
        summary: area.summary,
        href: `/practice-areas/${area.slug}`,
      })),
    });
  }

  return groups;
}
