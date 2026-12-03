import type { OfficeLocation } from '@/types/content';
import officeConferenceImg from '@/assets/images/firm_conference_suite_1796300510418.jpg';
import officeMeetingImg from '@/assets/images/firm_office_meeting_1796300256883.jpg';

export const OFFICES: readonly OfficeLocation[] = [
  {
    id: 'office-tehran-hq',
    slug: 'tehran-central-office',
    status: 'published',
    publishedAt: '۱۴۰۵/۰۱/۱۰',
    publishedIso: '2026-03-30',
    seoTitle: 'دفتر مرکزی تهران (نشانی نمونه) | موسسه حقوقی میزان',
    seoDescription: 'اطلاعات نمونه دفتر مرکزی موسسه حقوقی میزان در تهران.',
    isDemo: true,
    name: 'دفتر مرکزی تهران (نشانی نمونه)',
    city: 'تهران',
    roleLabel: 'واحد مشاوره شرکتی، قراردادها و داوری',
    address:
      'تهران، منطقه مرکزی اداری — نشانی نمونه (نشانی دقیق و رسمی دفتر پیش از انتشار عمومی درج خواهد شد)',
    postalNote: 'کد پستی نمونه: ۰۰۰۰۰-۰۰۰۰۰',
    phoneDisplay: '+98 21 0000 0000',
    phoneHref: 'tel:+982100000000',
    email: 'tehran@example-lawfirm.ir',
    hours: 'شنبه تا چهارشنبه، ساعت ۹:۰۰ تا ۱۷:۳۰ — پنج‌شنبه‌ها با هماهنگی قبلی',
    appointmentNote:
      'پذیرش مراجعین حضوری صرفاً با هماهنگی قبلی و تعیین وقت جلسه مشاوره انجام می‌شود.',
    servicesAvailable: [
      'جلسات مشاوره حقوقی شرکت‌ها و هیئت‌مدیره',
      'بازبینی و مذاکره قراردادهای تجاری و پیمانکاری',
      'آماده‌سازی پرونده‌های داوری و دعاوی بازرگانی',
    ],
    cover: {
      image: officeConferenceImg,
      alt: 'فضای نمونه اتاق جلسات دفتر مرکزی با میز چوبی و نور طبیعی',
      position: 'object-center',
      isPlaceholder: true,
    },
  },
  {
    id: 'office-north-chambers',
    slug: 'tehran-advisory-suite',
    status: 'published',
    publishedAt: '۱۴۰۵/۰۱/۱۰',
    publishedIso: '2026-03-30',
    seoTitle: 'واحد مشاوره و جلسات اختصاصی (نمونه) | موسسه حقوقی میزان',
    seoDescription: 'اطلاعات نمونه واحد جلسات اختصاصی املاک، مالکیت فکری و مشاوره حقوقی.',
    isDemo: true,
    name: 'واحد جلسات و مشاوره اختصاصی (نمونه)',
    city: 'تهران',
    roleLabel: 'واحد املاک، مالکیت فکری و جلسات محرمانه موکلین',
    address:
      'تهران، محدوده اداری شمال شهر — نشانی نمونه (اطلاعات رسمی واحد پس از تایید نهایی موسسه منتشر می‌شود)',
    postalNote: 'کد پستی نمونه: ۰۰۰۰۰-۰۰۰۰۱',
    phoneDisplay: '+98 21 0000 0001',
    phoneHref: 'tel:+982100000001',
    email: 'advisory@example-lawfirm.ir',
    hours: 'شنبه تا چهارشنبه، ساعت ۹:۳۰ تا ۱۷:۰۰ (جلسات با تعیین وقت قبلی)',
    appointmentNote:
      'امکان برگزاری جلسات مشاوره آنلاین و تلفنی برای موکلین خارج از تهران و ایرانیان مقیم خارج فراهم است.',
    servicesAvailable: [
      'مشاوره قراردادهای مشارکت در ساخت و پرونده‌های ملکی',
      'مشاوره مالکیت فکری، استارتاپ‌ها و قراردادهای فناوری',
      'جلسات محرمانه بررسی اسناد و میانجی‌گری قراردادی',
    ],
    cover: {
      image: officeMeetingImg,
      alt: 'اتاق مشاوره نمونه با پنجره‌های قدی و صندلی‌های سبز یشمی',
      position: 'object-center',
      isPlaceholder: true,
    },
  },
] as const;
