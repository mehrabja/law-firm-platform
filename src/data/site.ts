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
  readonly footerSecondaryLinks: readonly {
    readonly label: string;
    readonly href: string;
  }[];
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
        href: '/practice-areas/corporate-law',
      },
      {
        label: 'تنظیم و بررسی قراردادهای تجاری',
        summary: 'قراردادهای پیمانکاری، توزیع، فرانچایز و مشارکت‌های تجاری',
        href: '/practice-areas/commercial-contracts',
      },
      {
        label: 'داوری تجاری داخلی و بین‌المللی',
        summary: 'طراحی شرط داوری و پیگیری دعاوی در نهادهای داوری معتبر',
        href: '/practice-areas/commercial-arbitration',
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
        href: '/practice-areas/civil-commercial-litigation',
      },
      {
        label: 'حقوق املاک، مستغلات و پروژه‌های ساختمانی',
        summary: 'قراردادهای مشارکت در ساخت، پیش‌فروش و حل اختلافات ثبتی',
        href: '/practice-areas/real-estate-construction',
      },
      {
        label: 'مالکیت فکری، فناوری و استارتاپ‌ها',
        summary: 'ثبت علامت تجاری، حفاظت از نرم‌افزار و قراردادهای سرمایه‌گذاری',
        href: '/practice-areas/ip-technology-law',
      },
    ],
  },
] as const;

export const SITE_CONFIG: SiteConfig = {
  brandName: 'موسسه حقوقی میزان',
  brandEnglish: 'Mizan Legal Partners',
  tagline: 'مشاوره حقوقی، تنظیم قراردادها و وکالت تخصصی در دعاوی تجاری و مدنی',
  demoNotice:
    'نسخه پیش‌نمایش عمومی (پیش از انتشار): تمامی نام‌ها، سوابق، اطلاعات تماس و مقالات این نسخه صرفاً نمونه ساختاری هستند و پیش از انتشار نهایی با اطلاعات رسمی و تاییدشده موسسه جایگزین می‌شوند.',
  consultationCta: {
    label: 'درخواست مشاوره',
    href: '/consultation',
  },
  contact: {
    phoneDisplay: '+98 21 0000 0000',
    phoneHref: 'tel:+982100000000',
    email: 'info@example-lawfirm.ir',
    address: 'تهران، نشانی نمونه دفتر مرکزی (نشانی رسمی در مرحله استقرار نهایی درج می‌شود)',
    hours: 'شنبه تا چهارشنبه، ساعت ۹:۰۰ تا ۱۷:۳۰ (با تعیین وقت قبلی)',
  },
  footerSecondaryLinks: [
    { label: 'پرسش‌های متداول', href: '/faqs' },
    { label: 'دفاتر و شعب (نمونه)', href: '/offices' },
    { label: 'درخواست مشاوره', href: '/consultation' },
  ],
  legalLinks: [
    { label: 'حریم خصوصی', href: '/privacy-policy' },
    { label: 'سلب مسئولیت حقوقی', href: '/legal-disclaimer' },
    { label: 'شرایط استفاده', href: '/terms' },
  ],
  socialLinks: [
    { label: 'لینکدین (نمونه)', href: '/contact#social' },
    { label: 'کتابخانه ویدئوها', href: '/videos' },
    { label: 'دفاتر موسسه', href: '/offices' },
  ],
  disclaimer:
    'سلب مسئولیت حقوقی: مطالب منتشرشده در این وب‌سایت صرفاً جنبه اطلاع‌رسانی و آموزشی عمومی دارد و جایگزین مشاوره حقوقی اختصاصی یا ایجاد رابطه وکیل و موکل نیست. تمامی نام‌ها، اطلاعات تماس، پروفایل‌ها و سوابق نمایش‌داده‌شده در این نسخه پیش‌نمایش صرفاً نمونه (Demo) هستند.',
  copyright: '© ۱۴۰۵ موسسه حقوقی میزان (نسخه پیش‌نمایش) — تمامی حقوق محفوظ است.',
};
