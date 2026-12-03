export interface NavItem {
  readonly label: string;
  readonly href: string;
  readonly hasMegaMenu?: boolean;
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
  readonly brandName: string;
  readonly brandEnglish: string;
  readonly tagline: string;
  readonly demoNotice: string;
  readonly consultationCta: {
    readonly label: string;
    readonly href: string;
  };
  readonly contact: {
    readonly phoneDisplay: string;
    readonly phoneHref: string;
    readonly email: string;
    readonly address: string;
    readonly hours: string;
  };
  readonly legalLinks: readonly {
    readonly label: string;
    readonly href: string;
  }[];
  readonly socialLinks: readonly {
    readonly label: string;
    readonly href: string;
  }[];
  readonly disclaimer: string;
  readonly copyright: string;
}

export const MAIN_NAVIGATION: readonly NavItem[] = [
  { label: 'صفحه اصلی', href: '/' },
  { label: 'درباره ما', href: '/about' },
  { label: 'حوزه‌های تخصصی', href: '/practice-areas', hasMegaMenu: true },
  { label: 'وکلا', href: '/lawyers' },
  { label: 'مقالات', href: '/articles' },
  { label: 'وبلاگ', href: '/blog' },
  { label: 'ویدئوهای آموزشی', href: '/videos' },
  { label: 'تماس با ما', href: '/contact' },
] as const;

export const PRACTICE_MEGA_MENU: readonly MegaMenuGroup[] = [
  {
    title: 'حقوق شرکت‌ها و تجارت',
    description: 'مشاوره ساختاریافته برای بنگاه‌های اقتصادی، سرمایه‌گذاران و قراردادهای کلان',
    items: [
      {
        label: 'حقوق شرکت‌ها و حاکمیت شرکتی',
        summary: 'تنظیم اساسنامه، توافق‌نامه سهامداران و ادغام و تملک (M&A)',
        href: '/practice-areas#corporate',
      },
      {
        label: 'تنظیم و بررسی قراردادهای تجاری',
        summary: 'قراردادهای پیمانکاری، توزیع، فرانچایز و مشارکت‌های تجاری',
        href: '/practice-areas#contracts',
      },
      {
        label: 'داوری تجاری داخلی و بین‌المللی',
        summary: 'طراحی شرط داوری و پیگیری دعاوی در نهادهای داوری معتبر',
        href: '/practice-areas#arbitration',
      },
    ],
  },
  {
    title: 'دعاوی، املاک و مالکیت فکری',
    description: 'دفاع مستند در محاکم حقوقی و صیانت از دارایی‌های مادی و معنوی',
    items: [
      {
        label: 'دعاوی حقوقی و بازرگانی',
        summary: 'پیگیری مطالبات، اختلافات قراردادی و دفاع مستدل در مراحل دادرسی',
        href: '/practice-areas#litigation',
      },
      {
        label: 'حقوق املاک، مستغلات و پروژه‌های ساختمانی',
        summary: 'قراردادهای مشارکت در ساخت، پیش‌فروش و حل اختلافات ثبتی',
        href: '/practice-areas#real-estate',
      },
      {
        label: 'مالکیت فکری، فناوری و استارتاپ‌ها',
        summary: 'ثبت علامت تجاری، حفاظت از نرم‌افزار و قراردادهای سرمایه‌گذاری',
        href: '/practice-areas#ip-tech',
      },
    ],
  },
] as const;

export const SITE_CONFIG: SiteConfig = {
  brandName: 'موسسه حقوقی میزان',
  brandEnglish: 'Mizan Legal Partners',
  tagline: 'مشاوره حقوقی، تنظیم قراردادها و وکالت تخصصی در دعاوی تجاری و مدنی',
  demoNotice:
    'اطلاعات نمایش‌داده‌شده در این نسخه پیش‌نمایش (فاز ۲) محتوای نمونه و نمایشی است و پس از استقرار نهایی با اطلاعات رسمی موسسه جایگزین خواهد شد.',
  consultationCta: {
    label: 'درخواست مشاوره',
    href: '/consultation',
  },
  contact: {
    phoneDisplay: '+98 21 0000 0000',
    phoneHref: 'tel:+982100000000',
    email: 'info@example-lawfirm.ir',
    address: 'تهران، نشانی نمونه دفتر مرکزی (اطلاعات رسمی در مرحله استقرار نهایی درج می‌شود)',
    hours: 'شنبه تا چهارشنبه، ساعت ۹:۰۰ تا ۱۷:۳۰ (با تعیین وقت قبلی)',
  },
  legalLinks: [
    { label: 'حریم خصوصی', href: '/privacy-policy' },
    { label: 'سلب مسئولیت حقوقی', href: '/legal-disclaimer' },
    { label: 'شرایط استفاده', href: '/terms' },
  ],
  socialLinks: [
    { label: 'لینکدین (نمونه)', href: '/contact#social' },
    { label: 'آپارات / ویدئوها', href: '/videos' },
    { label: 'ارتباط مستقیم', href: '/contact' },
  ],
  disclaimer:
    'سلب مسئولیت حقوقی: مطالب منتشرشده در این وب‌سایت صرفاً جنبه اطلاع‌رسانی و آموزشی عمومی دارد و جایگزین مشاوره حقوقی اختصاصی یا ایجاد رابطه وکیل و موکل نیست. تمامی نام‌ها، اطلاعات تماس و سوابق در این نسخه آزمایشی صرفاً نمونه (Demo) هستند.',
  copyright: '© ۱۴۰۵ موسسه حقوقی میزان (نسخه نمایشی) — تمامی حقوق محفوظ است.',
};

export interface PreviewRouteDefinition {
  readonly slug: string;
  readonly title: string;
  readonly subtitle: string;
  readonly phaseNote: string;
}

/**
 * Temporary Phase 2 static routes ensuring zero broken navigation links
 * without prematurely implementing Phase 3 full public pages.
 */
export const PHASE_TWO_PREVIEW_ROUTES: readonly PreviewRouteDefinition[] = [
  {
    slug: 'about',
    title: 'درباره موسسه',
    subtitle: 'معرفی ساختار حرفه‌ای، ارزش‌ها و رویکرد مشاوره حقوقی',
    phaseNote: 'صفحه کامل «درباره ما» به همراه جزئیات ساختاری و اعضای تیم در فاز ۳ پیاده‌سازی می‌شود.',
  },
  {
    slug: 'practice-areas',
    title: 'حوزه‌های تخصصی',
    subtitle: 'فهرست خدمات تخصصی در حوزه حقوق شرکت‌ها، قراردادها، داوری و املاک',
    phaseNote: 'فهرست کامل و صفحات اختصاصی هر حوزه تخصصی در فاز ۳ پیاده‌سازی می‌شوند.',
  },
  {
    slug: 'lawyers',
    title: 'وکلا و مشاوران حقوقی',
    subtitle: 'آشنایی با ساختار تیم تخصصی و پروفایل‌های حقوقی',
    phaseNote: 'دایرکتوری کامل وکلا و صفحات پروفایل فردی در فاز ۳ پیاده‌سازی می‌شوند.',
  },
  {
    slug: 'articles',
    title: 'مقالات حقوقی',
    subtitle: 'یادداشت‌های تحلیلی، بررسی رویه‌ها و مقالات تخصصی حقوقی',
    phaseNote: 'آرشیو کامل مقالات با جستجو، فیلتر دسته‌بندی و صفحه مطالعه مقاله در فاز ۳ پیاده‌سازی می‌شود.',
  },
  {
    slug: 'blog',
    title: 'وبلاگ و تازه‌های حقوقی',
    subtitle: 'تحلیل تغییرات مقرراتی و نکات کاربردی برای مدیران و شهروندان',
    phaseNote: 'بخش کامل وبلاگ و صفحات جزئیات مطالب در فاز ۳ پیاده‌سازی می‌شود.',
  },
  {
    slug: 'videos',
    title: 'ویدئوهای آموزشی',
    subtitle: 'مجموعه نشست‌ها و آموزش‌های کوتاه حقوقی',
    phaseNote: 'کتابخانه ویدئویی در فاز ۳ و اتصال رسمی پخش‌کننده Mux در فاز ۸ پیاده‌سازی می‌شود.',
  },
  {
    slug: 'contact',
    title: 'تماس با ما',
    subtitle: 'راه‌های ارتباطی، نشانی دفتر و ساعات پاسخ‌گویی',
    phaseNote: 'صفحه کامل تماس با ما و دفاتر در فاز ۳ و پردازش فرم سرورلس در فاز ۹ پیاده‌سازی می‌شود.',
  },
  {
    slug: 'consultation',
    title: 'درخواست مشاوره حقوقی',
    subtitle: 'ثبت درخواست اولیه برای هماهنگی جلسه مشاوره تخصصی',
    phaseNote: 'فرم کامل درخواست مشاوره و اتصال امن به پایگاه‌داده در فازهای ۳ و ۹ تکمیل می‌شود.',
  },
  {
    slug: 'privacy-policy',
    title: 'سیاست حفظ حریم خصوصی',
    subtitle: 'چارچوب نگهداری محرمانه اطلاعات مراجعین و کاربران وب‌سایت',
    phaseNote: 'متن نهایی و مصوب سیاست حریم خصوصی در فاز ۳ درج خواهد شد.',
  },
  {
    slug: 'legal-disclaimer',
    title: 'سلب مسئولیت حقوقی',
    subtitle: 'حدود مسئولیت محتوای آموزشی و اطلاع‌رسانی منتشرشده در وب‌سایت',
    phaseNote: 'متن جامع سلب مسئولیت حقوقی در فاز ۳ تکمیل خواهد شد.',
  },
  {
    slug: 'terms',
    title: 'شرایط استفاده',
    subtitle: 'ضوابط بهره‌برداری از محتوا و خدمات آنلاین وب‌سایت',
    phaseNote: 'متن جامع شرایط استفاده در فاز ۳ تکمیل خواهد شد.',
  },
] as const;
