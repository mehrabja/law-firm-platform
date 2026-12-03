import type { CaseStudy, Testimonial } from '@/types/content';

/**
 * Intentionally empty in Phase 3.
 * Real client testimonials and anonymized case studies may only be added
 * once verified by the law firm and cleared under bar ethics guidelines.
 */
export const TESTIMONIALS: readonly Testimonial[] = [] as const;
export const CASE_STUDIES: readonly CaseStudy[] = [] as const;

export const CREDENTIALS_PLACEHOLDER_ITEMS = [
  {
    id: 'cred-license',
    label: 'ساختار پروانه‌ها و صلاحیت حرفه‌ای',
    status: 'در انتظار درج اطلاعات رسمی',
    description:
      'شماره پروانه وکالت پایه یک، کانون متبوع و سوابق رسمی اعضای موسسه پس از تایید نهایی در این بخش ثبت خواهد شد.',
  },
  {
    id: 'cred-memberships',
    label: 'عضویت در مجامع و نهادهای داوری',
    status: 'در انتظار تایید موسسه',
    description:
      'عضویت‌های معتبر در کمیسیون‌های تخصصی، مراکز داوری و انجمن‌های حقوقی صرفاً پس از ارائه مستندات رسمی نمایش داده می‌شوند.',
  },
  {
    id: 'cred-publications',
    label: 'تألیفات و پژوهش‌های حقوقی',
    status: 'بخش نشریات آماده اتصال به CMS',
    description:
      'فهرست مقالات چاپ‌شده، کتب تخصصی و نشست‌های علمی واقعی وکلا از طریق پنل مدیریت در فازهای بعدی قابل بارگذاری است.',
  },
] as const;
