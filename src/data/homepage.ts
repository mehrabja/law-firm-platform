import type { ImageMetadata } from 'astro';
import conferenceSuiteImg from '@/assets/images/firm_conference_suite_1796300510418.jpg';
import lawLibraryImg from '@/assets/images/hero_law_architecture_1796300510316.jpg';
import lawyerOneImg from '@/assets/images/lawyer_portrait_one_1796300512497.jpg';
import lawyerTwoImg from '@/assets/images/lawyer_portrait_two_1796300512789.jpg';
import editorialDeskImg from '@/assets/images/article_legal_editorial_1796300513983.jpg';

export interface PracticeAreaPreview {
  readonly id: string;
  readonly index: number;
  readonly title: string;
  readonly englishSubtitle: string;
  readonly summary: string;
  readonly href: string;
  readonly isDemo: true;
}

export interface LawyerPreview {
  readonly id: string;
  readonly fullName: string;
  readonly role: string;
  readonly focusAreas: readonly string[];
  readonly bio: string;
  readonly image: ImageMetadata;
  readonly imageAlt: string;
  readonly href: string;
  readonly isDemo: true;
}

export interface ArticlePreview {
  readonly id: string;
  readonly title: string;
  readonly excerpt: string;
  readonly category: string;
  readonly publishedAt: string;
  readonly readingMinutes: number;
  readonly authorName: string;
  readonly image: ImageMetadata;
  readonly imageAlt: string;
  readonly imagePosition?: string;
  readonly href: string;
  readonly isDemo: true;
}

export interface BlogPreview {
  readonly id: string;
  readonly title: string;
  readonly excerpt: string;
  readonly category: string;
  readonly publishedAt: string;
  readonly readingMinutes: number;
  readonly href: string;
  readonly isDemo: true;
}

export interface VideoPreview {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly category: string;
  readonly duration: string;
  readonly speaker: string;
  readonly image: ImageMetadata;
  readonly imageAlt: string;
  readonly imagePosition?: string;
  readonly href: string;
  readonly isDemo: true;
}

export interface FaqPreviewItem {
  readonly id: string;
  readonly question: string;
  readonly answer: string;
}

export const HERO_CONTENT = {
  kicker: 'محتوای نمایشی · پایه طراحی فاز ۲',
  headline: 'مشاوره حقوقی دقیق و وکالت تخصصی برای تصمیم‌های کلان تجاری و حقوقی',
  description:
    'در موسسه حقوقی میزان (نمونه)، تمرکز بر تحلیل مستند قوانین، تنظیم قراردادهای بازدارنده و همراهی شفاف و محرمانه با شرکت‌ها، مدیران و اشخاص حقیقی در پرونده‌های حساس است.',
  primaryCta: {
    label: 'درخواست وقت مشاوره',
    href: '/consultation',
  },
  secondaryCta: {
    label: 'مشاهده حوزه‌های تخصصی',
    href: '/practice-areas',
  },
  image: conferenceSuiteImg,
  imageAlt: 'فضای جلسه و مشاوره حقوقی رسمی با میز چوبی و نور طبیعی روز',
  imageCaption: 'تصویر نمایشی از فضای مشاوره و نشست‌های حقوقی (محتوای نمونه)',
} as const;

export const FIRM_INTRO = {
  kicker: 'رویکرد حرفه‌ای',
  title: 'دقت در تحلیل، شفافیت در فرایند و حفظ کامل محرمانگی',
  paragraphs: [
    'این بخش به عنوان ساختار پایه معرفی موسسه طراحی شده است. در نسخه نهایی، تاریخچه مستند، ساختار شرکا و رویکرد اختصاصی دفتر وکالت جایگزین این متن نمونه خواهد شد.',
    'در معاملات پیچیده شرکتی و دعاوی تجاری، پیشگیری حقوقی از طریق قراردادنویسی دقیق و ارزیابی ریسک پیش از اقدام، همواره کارآمدتر از ورود پرهزینه به اختلافات طولانی است. از این رو تمامی پرونده‌ها با رویکرد مستندسازی، گزارش‌دهی مرحله‌ای و پایبندی به اصول اخلاق حرفه‌ای پیگیری می‌شوند.',
  ],
  pillars: [
    {
      index: 1,
      title: 'تحلیل مستند پیش از اقدام',
      detail: 'بررسی دقیق اسناد، مقررات جاری و ریسک‌های احتمالی پیش از ارائه راهکار حقوقی.',
    },
    {
      index: 2,
      title: 'حفظ محرمانگی اطلاعات موکلین',
      detail: 'مدیریت امن مکاتبات و اسناد پرونده در چارچوب تعهدات اخلاق حرفه‌ای وکالت.',
    },
    {
      index: 3,
      title: 'گزارش‌دهی شفاف و منظم',
      detail: 'اطلاع‌رسانی روشن از مراحل پیگیری، زمان‌بندی‌ها و گزینه‌های حقوقی پیش‌رو.',
    },
  ],
  image: lawLibraryImg,
  imageAlt: 'کتابخانه حقوقی با قفسه‌های چوبی و مجموعه قوانین و رویه‌های قضایی',
} as const;

export const PRACTICE_AREAS_PREVIEW: readonly PracticeAreaPreview[] = [
  {
    id: 'corporate',
    index: 1,
    title: 'حقوق شرکت‌ها و حاکمیت شرکتی',
    englishSubtitle: 'Corporate & Governance',
    summary:
      'مشاوره در ساختاردهی شرکت‌ها، تنظیم توافق‌نامه سهامداران، صورت‌جلسات هیئت‌مدیره و فرایندهای ادغام و تملک.',
    href: '/practice-areas',
    isDemo: true,
  },
  {
    id: 'contracts',
    index: 2,
    title: 'تنظیم و بازبینی قراردادهای تجاری',
    englishSubtitle: 'Commercial Contracts',
    summary:
      'نگارش و بررسی دقیق قراردادهای پیمانکاری، سرمایه‌گذاری، مشارکت، نمایندگی و قراردادهای دوزبانه بازرگانی.',
    href: '/practice-areas',
    isDemo: true,
  },
  {
    id: 'litigation',
    index: 3,
    title: 'دعاوی حقوقی و بازرگانی',
    englishSubtitle: 'Civil & Commercial Litigation',
    summary:
      'تنظیم لوایح مستدل، دفاع از حقوق موکلین در محاکم بدوی و تجدیدنظر و پیگیری اجرای احکام.',
    href: '/practice-areas',
    isDemo: true,
  },
  {
    id: 'arbitration',
    index: 4,
    title: 'داوری داخلی و بین‌المللی',
    englishSubtitle: 'Commercial Arbitration',
    summary:
      'طراحی شروط داوری کارآمد در قراردادها و نمایندگی در فرایندهای داوری سازمانی و موردی.',
    href: '/practice-areas',
    isDemo: true,
  },
  {
    id: 'real-estate',
    index: 5,
    title: 'حقوق املاک و پروژه‌های ساختمانی',
    englishSubtitle: 'Real Estate & Construction',
    summary:
      'مشاوره در قراردادهای مشارکت در ساخت، پیش‌فروش، دعاوی ملکی و تطبیق اسناد ثبتی و شهرداری.',
    href: '/practice-areas',
    isDemo: true,
  },
  {
    id: 'ip-tech',
    index: 6,
    title: 'مالکیت فکری و کسب‌وکارهای فناورانه',
    englishSubtitle: 'IP & Technology Law',
    summary:
      'حفاظت از علائم تجاری و مالکیت نرم‌افزار، قراردادهای محرمانگی (NDA) و ساختار حقوقی جذب سرمایه.',
    href: '/practice-areas',
    isDemo: true,
  },
] as const;

export const LAWYERS_PREVIEW: readonly LawyerPreview[] = [
  {
    id: 'demo-counsel-1',
    fullName: 'وکیل نمونه اول (پروفایل نمایشی)',
    role: 'مشاور ارشد حقوق شرکت‌ها و قراردادها',
    focusAreas: ['حقوق شرکت‌ها', 'قراردادهای تجاری', 'داوری'],
    bio: 'متن معرفی نمونه برای نمایش ساختار کارت پروفایل وکیل. اطلاعات حقیقی، شماره پروانه و سوابق تحصیلی پس از تأیید رسمی درج خواهد شد.',
    image: lawyerOneImg,
    imageAlt: 'تصویر نمایشی وکیل ارشد مرد در فضای اداری رسمی',
    href: '/lawyers',
    isDemo: true,
  },
  {
    id: 'demo-counsel-2',
    fullName: 'وکیل نمونه دوم (پروفایل نمایشی)',
    role: 'متخصص دعاوی تجاری و مالکیت فکری',
    focusAreas: ['دعاوی بازرگانی', 'مالکیت فکری', 'املاک و ساخت'],
    bio: 'متن معرفی نمونه برای نمایش ترازبندی راست‌به‌چپ پروفایل اعضا. این پروفایل صرفاً نمایشی بوده و فاقد ادعای سابقه واقعی است.',
    image: lawyerTwoImg,
    imageAlt: 'تصویر نمایشی وکیل ارشد زن در دفتر حقوقی',
    href: '/lawyers',
    isDemo: true,
  },
] as const;

export const ARTICLES_PREVIEW: readonly ArticlePreview[] = [
  {
    id: 'shareholder-agreement-guide',
    title: 'بندهای کلیدی توافق‌نامه سهامداران برای پیشگیری از بن‌بست مدیریتی',
    excerpt:
      'بررسی ساختار سازوکارهای رأی‌گیری، حق تقدم انتقال سهام و راهکارهای حل اختلاف میان شرکای تجاری در شرکت‌های سهامی خاص.',
    category: 'حقوق شرکت‌ها',
    publishedAt: '۱۴ آبان ۱۴۰۴',
    readingMinutes: 7,
    authorName: 'تحریریه حقوقی (نمونه)',
    image: editorialDeskImg,
    imageAlt: 'اسناد قراردادی، خودنویس برنزی و کتاب قانون روی میز سنگی',
    href: '/articles',
    isDemo: true,
  },
  {
    id: 'arbitration-clause-drafting',
    title: 'اصول نگارش شرط داوری معتبر در قراردادهای پیمانکاری و بازرگانی',
    excerpt:
      'خطاهای رایج در تعیین مرجع داوری، قانون حاکم و نحوه ابلاغ که می‌تواند موجب بی‌اعتباری یا اطاله اجرای رأی داور شود.',
    category: 'داوری و قراردادها',
    publishedAt: '۲ آبان ۱۴۰۴',
    readingMinutes: 6,
    authorName: 'تحریریه حقوقی (نمونه)',
    image: conferenceSuiteImg,
    imageAlt: 'اتاق جلسات و مذاکره حقوقی برای بررسی اسناد قراردادی',
    href: '/articles',
    isDemo: true,
  },
  {
    id: 'force-majeure-clauses',
    title: 'تفکیک فورس‌ماژور و تغییر بنیادین اوضاع و احوال (Hardship) در قراردادها',
    excerpt:
      'تحلیل تطبیقی آثار حقوقی تعلیق تعهدات، تعدیل قرارداد و الزامات اخطار کتبی هنگام بروز موانع خارج از اراده طرفین.',
    category: 'حقوق قراردادها',
    publishedAt: '۱۸ مهر ۱۴۰۴',
    readingMinutes: 8,
    authorName: 'تحریریه حقوقی (نمونه)',
    image: lawLibraryImg,
    imageAlt: 'قفسه‌های کتب حقوقی و منابع تحلیلی در کتابخانه موسسه',
    imagePosition: 'object-left',
    href: '/articles',
    isDemo: true,
  },
] as const;

export const BLOG_PREVIEW: readonly BlogPreview[] = [
  {
    id: 'blog-1',
    title: 'چک‌لیست حقوقی پیش از امضای قراردادهای مشارکت در ساخت',
    excerpt:
      'مواردی که مالکین و سازندگان باید پیش از تنظیم مبایعه‌نامه یا قرارداد مشارکت درباره تضامین، زمان‌بندی و تقسیم‌نامه بررسی کنند.',
    category: 'نکات کاربردی املاک',
    publishedAt: '۲۰ آبان ۱۴۰۴',
    readingMinutes: 4,
    href: '/blog',
    isDemo: true,
  },
  {
    id: 'blog-2',
    title: 'نکات ضروری درباره اعتبار اسناد الکترونیکی و امضای دیجیتال در دادرسی',
    excerpt:
      'مروری کوتاه بر جایگاه مکاتبات رسمی، پیام‌رسان‌ها و قراردادهای الکترونیکی به عنوان ادله اثبات دعوا در رویه جاری.',
    category: 'تازه‌های مقرراتی',
    publishedAt: '۹ آبان ۱۴۰۴',
    readingMinutes: 5,
    href: '/blog',
    isDemo: true,
  },
  {
    id: 'blog-3',
    title: 'چگونه از اطلاعات محرمانه تجاری در مذاکرات اولیه سرمایه‌گذاری محافظت کنیم؟',
    excerpt:
      'چارچوب کاربردی برای تنظیم توافق‌نامه عدم افشا (NDA) و تعیین دامنه اطلاعات محرمانه پیش از ارائه اسناد مالی.',
    category: 'حقوق استارتاپ‌ها',
    publishedAt: '۲۷ مهر ۱۴۰۴',
    readingMinutes: 4,
    href: '/blog',
    isDemo: true,
  },
] as const;

export const VIDEOS_PREVIEW: readonly VideoPreview[] = [
  {
    id: 'video-1',
    title: 'آشنایی با ریسک‌های رایج در قراردادهای تجاری دوزبانه',
    summary:
      'تشریح نحوه تعیین متن حاکم (Prevailing Language)، قانون حاکم و مرجع حل اختلاف در معاملات فرامرزی.',
    category: 'قراردادها و تجارت',
    duration: '۱۲:۴۰',
    speaker: 'سخنران نمونه (محتوای نمایشی)',
    image: editorialDeskImg,
    imageAlt: 'پیش‌نمایش ویدئوی آموزشی قراردادهای تجاری',
    href: '/videos',
    isDemo: true,
  },
  {
    id: 'video-2',
    title: 'مراحل تنظیم و پیگیری دادخواست حقوقی از مشاوره تا اجرا',
    summary:
      'توضیح گام‌به‌گام فرایند ارزیابی اسناد، ارسال اظهارنامه، تقدیم دادخواست و نکات مهم در جلسات رسیدگی.',
    category: 'آیین دادرسی مدنی',
    duration: '۰۹:۱۵',
    speaker: 'سخنران نمونه (محتوای نمایشی)',
    image: conferenceSuiteImg,
    imageAlt: 'پیش‌نمایش ویدئوی آموزشی مراحل دادرسی حقوقی',
    href: '/videos',
    isDemo: true,
  },
] as const;

export const FAQS_PREVIEW: readonly FaqPreviewItem[] = [
  {
    id: 'faq-1',
    question: 'روند تعیین وقت و برگزاری جلسه مشاوره حقوقی چگونه است؟',
    answer:
      'پس از ثبت درخواست اولیه از طریق صفحه مشاوره یا تماس با دفتر، هماهنگی زمان جلسه (حضوری یا آنلاین) انجام می‌شود. توصیه می‌شود خلاصه‌ای از موضوع را مطرح کرده و از ارسال اسناد محرمانه پیش از تأیید رسمی خودداری کنید.',
  },
  {
    id: 'faq-2',
    question: 'آیا مطالعه مقالات و ویدئوهای سایت جایگزین مشاوره اختصاصی است؟',
    answer:
      'خیر. تمامی مقالات، یادداشت‌ها و ویدئوهای آموزشی صرفاً برای افزایش آگاهی عمومی منتشر می‌شوند و هر پرونده حقوقی نیازمند بررسی اختصاصی اسناد و شرایط واقعی خود توسط وکیل است.',
  },
  {
    id: 'faq-3',
    question: 'آیا امکان همکاری مستمر به عنوان مشاور حقوقی شرکت‌ها وجود دارد؟',
    answer:
      'بله، در ساختار خدمات شرکتی می‌توان همکاری را به‌صورت مشاوره موردی (برای یک قرارداد یا پرونده مشخص) یا قرارداد مشاوره حقوقی مستمر ماهانه تعریف کرد.',
  },
  {
    id: 'faq-4',
    question: 'اطلاعات و اسناد ارائه‌شده در جلسات مشاوره چگونه محافظت می‌شود؟',
    answer:
      'حفظ اسرار موکلین و مراجعین از اصول بنیادین حرفه وکالت است و کلیه اطلاعات ارائه‌شده در فرایند ارزیابی و مشاوره به‌صورت کاملاً محرمانه نگهداری می‌شود.',
  },
] as const;

export const FINAL_CTA_CONTENT = {
  kicker: 'هماهنگی جلسه مشاوره',
  title: 'پیش از اتخاذ تصمیم‌های مهم حقوقی و قراردادی، با اطمینان مشورت کنید',
  description:
    'برای بررسی اولیه موضوع حقوقی، تنظیم قرارداد یا دریافت وقت مشاوره تخصصی (حضوری یا آنلاین) با دفتر تماس بگیرید یا درخواست خود را ثبت نمایید.',
  primaryAction: {
    label: 'ثبت درخواست مشاوره',
    href: '/consultation',
  },
  secondaryAction: {
    label: 'اطلاعات تماس دفتر',
    href: '/contact',
  },
} as const;
