import type { EducationalVideo } from '@/types/content';
import seminarStudioImg from '@/assets/images/video_lecture_studio_1796300259865.jpg';
import conferenceImg from '@/assets/images/firm_conference_suite_1796300510418.jpg';
import editorialDeskImg from '@/assets/images/article_legal_editorial_1796300513983.jpg';
import meetingImg from '@/assets/images/firm_office_meeting_1796300256883.jpg';

export const EDUCATIONAL_VIDEOS: readonly EducationalVideo[] = [
  {
    id: 'vid-contract-risks',
    slug: 'five-critical-clauses-before-signing-commercial-contracts',
    status: 'published',
    publishedAt: '۱۴۰۵/۰۲/۲۰',
    publishedIso: '2026-05-10',
    seoTitle: 'پنج بند کلیدی پیش از امضای قراردادهای تجاری | ویدئوهای آموزشی',
    seoDescription:
      'نشست آموزشی نمونه درباره پنج بند حیاتی در قراردادهای تجاری از جمله وجه التزام، فورس‌ماژور و حل اختلاف.',
    isDemo: true,
    featured: true,
    title: 'پنج بند کلیدی که پیش از امضای قراردادهای تجاری باید بررسی شوند',
    summary:
      'مرور ساختاریافته پنج محور آسیب‌پذیر در قراردادهای بازرگانی و پیمانکاری شامل حدود تعهدات، تضامین، تعدیل، فسخ و شرط حل اختلاف.',
    description:
      'در این نشست آموزشی نمونه، با نگاهی کاربردی نشان داده می‌شود که چگونه ابهام در تعریف موضوع قرارداد، سکوت درباره شرایط تغییر اوضاع اقتصادی یا نگارش نادرست وجه التزام می‌تواند تعادل یک معامله تجاری را بر هم بزند. هدف این ویدئو ارائه یک چک‌لیست ذهنی برای مدیران و کارشناسان پیش از ورود به مرحله امضا است.',
    categoryId: 'cat-contracts',
    presenterId: 'lawyer-shafiei',
    practiceAreaIds: ['pa-contracts', 'pa-corporate'],
    relatedArticleIds: ['art-contract-damages', 'art-shareholders-agreement'],
    duration: '14:20',
    durationSeconds: 860,
    keyTakeaways: [
      'چرا تعریف دقیق پیوست‌های فنی و استانداردهای تحویل، نیمی از اختلافات پیمانکاری را پیشگیری می‌کند.',
      'تفاوت حقوقی وجه التزام تاخیر در انجام تعهد با وجه التزام عدم انجام تعهد.',
      'نحوه تنظیم شرط فورس‌ماژور و مکانیزم اطلاع‌رسانی کتبی هنگام بروز حادثه.',
      'اصول نگارش شرط داوری یا تعیین دادگاه صالح بدون ایجاد تعارض صلاحیتی.',
    ],
    cover: {
      image: seminarStudioImg,
      alt: 'سالن نشست آموزشی حقوقی با سخنران پشت تریبون',
      position: 'object-center',
      isPlaceholder: true,
    },
    mux: {
      playbackId: null,
      status: 'placeholder_phase_3',
      note: 'پخش‌کننده رسمی Mux و استریم تطبیقی ویدئو در فاز ۸ به این صفحه متصل خواهد شد.',
    },
  },
  {
    id: 'vid-corporate-governance',
    slug: 'shareholders-agreement-vs-articles-of-association',
    status: 'published',
    publishedAt: '۱۴۰۵/۰۲/۰۸',
    publishedIso: '2026-04-28',
    seoTitle: 'تفاوت اساسنامه و توافق‌نامه سهامداران | ویدئوهای آموزشی',
    seoDescription:
      'توضیح کاربردی نقش توافق‌نامه سهامداران در کنار اساسنامه شرکت‌ها برای پیشگیری از اختلاف شرکا (محتوای نمونه).',
    isDemo: true,
    featured: true,
    title: 'تفاوت اساسنامه و توافق‌نامه سهامداران در مدیریت اختلاف شرکا',
    summary:
      'بررسی دلایل ناکافی بودن اساسنامه تیپ برای شرکت‌های در حال رشد و نقش شروط حق تقدم، وتو و خروج شرکا.',
    description:
      'بسیاری از شرکت‌ها در آغاز فعالیت به اساسنامه نمونه بسنده می‌کنند، اما با رشد ارزش شرکت یا ورود سرمایه‌گذار جدید، نبود قواعد روشن درباره تقسیم سود، حق وتو و ارزش‌گذاری سهام هنگام خروج به بن‌بست منجر می‌شود. این جلسه نمونه، ساختار اصولی توافق‌نامه سهامداران را تشریح می‌کند.',
    categoryId: 'cat-corporate',
    presenterId: 'lawyer-shafiei',
    practiceAreaIds: ['pa-corporate'],
    relatedArticleIds: ['art-shareholders-agreement', 'art-board-liability'],
    duration: '18:05',
    durationSeconds: 1085,
    keyTakeaways: [
      'چه موضوعاتی باید در اساسنامه ثبتی باشد و چه مواردی در توافق‌نامه محرمانه سهامداران.',
      'آشنایی با شروط Drag-Along، Tag-Along و سازوکار رفع بن‌بست (Deadlock).',
      'نحوه هماهنگ‌سازی توافق‌نامه سهامداران با الزامات آمره قانون تجارت.',
    ],
    cover: {
      image: conferenceImg,
      alt: 'اتاق جلسات هیئت‌مدیره برای نشست آموزشی حقوق شرکت‌ها',
      position: 'object-center',
      isPlaceholder: true,
    },
    mux: {
      playbackId: null,
      status: 'placeholder_phase_3',
      note: 'در فاز ۸، استریم رسمی این ویدئو از طریق زیرساخت Mux فعال می‌شود.',
    },
  },
  {
    id: 'vid-arbitration-basics',
    slug: 'drafting-enforceable-arbitration-clauses',
    status: 'published',
    publishedAt: '۱۴۰۵/۰۱/۲۵',
    publishedIso: '2026-04-14',
    seoTitle: 'اصول نگارش شرط داوری قابل اجرا | ویدئوهای آموزشی',
    seoDescription:
      'آموزش نمونه نکات ضروری برای تنظیم شرط داوری معتبر و پیشگیری از ابطال رای داور.',
    isDemo: true,
    featured: false,
    title: 'اصول نگارش شرط داوری قابل اجرا در قراردادهای بازرگانی',
    summary:
      'چگونه از شرط‌های داوری معیوب اجتناب کنیم و انتخاب داور، آیین رسیدگی و مهلت داوری را دقیق تعریف کنیم.',
    description:
      'یک شرط داوری ناقص نه‌تنها روند حل اختلاف را تسریع نمی‌کند، بلکه طرفین را درگیر ماه‌ها اختلاف مقدماتی درباره صلاحیت در دادگاه می‌کند. در این ویدئوی نمونه، ارکان یک موافقت‌نامه داوری کارآمد بررسی می‌شود.',
    categoryId: 'cat-arbitration',
    presenterId: 'lawyer-kamali',
    practiceAreaIds: ['pa-arbitration', 'pa-contracts'],
    relatedArticleIds: ['art-arbitration-clause'],
    duration: '11:45',
    durationSeconds: 705,
    keyTakeaways: [
      'تفاوت داوری سازمانی و داوری موردی و معیار انتخاب هرکدام.',
      'ضرورت تعیین دقیق نحوه انتخاب داور جایگزین و مهلت صدور رای.',
      'موارد کلیدی که در دادگاه موجب ابطال رای داور می‌شوند.',
    ],
    cover: {
      image: editorialDeskImg,
      alt: 'اسناد داوری و قرارداد تجاری روی میز کار حقوقی',
      position: 'object-center',
      isPlaceholder: true,
    },
    mux: {
      playbackId: null,
      status: 'placeholder_phase_3',
      note: 'پخش‌کننده ویدئوی Mux در فاز ۸ جایگزین این پیش‌نمایش خواهد شد.',
    },
  },
  {
    id: 'vid-real-estate-jv',
    slug: 'risk-management-in-construction-joint-ventures',
    status: 'published',
    publishedAt: '۱۴۰۵/۰۱/۱۹',
    publishedIso: '2026-04-08',
    seoTitle: 'مدیریت ریسک در قراردادهای مشارکت در ساخت | ویدئوهای آموزشی',
    seoDescription:
      'مرور نکات کلیدی مالکان و سازندگان در تنظیم قرارداد مشارکت در ساخت و انتقال قدرالسهم (محتوای نمونه).',
    isDemo: true,
    featured: false,
    title: 'مدیریت ریسک در قراردادهای مشارکت در ساخت برای مالک و سازنده',
    summary:
      'تشریح زمان‌بندی انتقال قدرالسهم، ضمانت‌نامه‌های حسن انجام کار و جلوگیری از توقف پروژه‌های ساختمانی.',
    description:
      'بخش قابل توجهی از دعاوی ملکی از ناهماهنگی میان پیشرفت واقعی ساخت‌وساز و زمان انتقال سهم سازنده ناشی می‌شود. این نشست نمونه، مهم‌ترین بندهای حفاظتی برای هر دو طرف مشارکت را تحلیل می‌کند.',
    categoryId: 'cat-real-estate',
    presenterId: 'lawyer-ghasemi',
    practiceAreaIds: ['pa-real-estate'],
    relatedArticleIds: ['art-construction-jv'],
    duration: '16:10',
    durationSeconds: 970,
    keyTakeaways: [
      'رابطه مرحله‌ای میان پیشرفت فیزیکی کار و اعطای وکالت یا انتقال قدرالسهم.',
      'لزوم تهیه پیوست دقیق مشخصات فنی مصالح و تاسیسات.',
      'تکلیف جرایم کمیسیون ماده ۱۰۰ و هزینه‌های انشعابات در قرارداد.',
    ],
    cover: {
      image: meetingImg,
      alt: 'فضای جلسه مشاوره املاک و مشارکت در ساخت',
      position: 'object-center',
      isPlaceholder: true,
    },
    mux: {
      playbackId: null,
      status: 'placeholder_phase_3',
      note: 'پیش‌نمایش ساختار کتابخانه ویدئویی؛ اتصال Mux در فاز ۸ انجام می‌شود.',
    },
  },
  {
    id: 'vid-startup-ip',
    slug: 'protecting-brand-and-software-ip-in-startups',
    status: 'published',
    publishedAt: '۱۴۰۵/۰۱/۱۴',
    publishedIso: '2026-04-03',
    seoTitle: 'صیانت از برند و مالکیت فکری نرم‌افزار در کسب‌وکارهای نوپا | ویدئوهای آموزشی',
    seoDescription:
      'آشنایی با اصول ثبت علامت تجاری و مالکیت کد منبع در استارتاپ‌ها و شرکت‌های فناوری (محتوای نمونه).',
    isDemo: true,
    featured: false,
    title: 'صیانت از برند و مالکیت فکری نرم‌افزار در کسب‌وکارهای نوپا',
    summary:
      'چگونه از بروز تعارض مالکیت کد، نام تجاری و اسرار کسب‌وکار در میان هم‌بنیان‌گذاران و پیمانکاران پیشگیری کنیم.',
    description:
      'هنگام جذب سرمایه، نخستین پرسش سرمایه‌گذار درباره مالکیت قطعی علامت تجاری، دامنه‌ها و کد نرم‌افزار است. در این نشست نمونه، چارچوب قراردادی صیانت از دارایی‌های فکری در استارتاپ‌ها بررسی می‌شود.',
    categoryId: 'cat-ip-tech',
    presenterId: 'lawyer-rahimi',
    practiceAreaIds: ['pa-ip-tech'],
    relatedArticleIds: ['art-ip-brand-protection'],
    duration: '13:30',
    durationSeconds: 810,
    keyTakeaways: [
      'استعلام پیشینی علامت تجاری پیش از سرمایه‌گذاری در هویت بصری برند.',
      'بندهای ضروری انتقال مالکیت فکری در قرارداد کارکنان و فریلنسرها.',
      'محدودیت‌های عملی و حقوقی قراردادهای عدم افشا (NDA).',
    ],
    cover: {
      alt: 'کاور معماری نشست آموزشی مالکیت فکری و فناوری',
      plateVariant: 'counsel-seal',
      plateLabel: 'نشست آموزشی مالکیت فکری',
      plateSublabel: 'IP & Software Counsel',
      isPlaceholder: true,
    },
    mux: {
      playbackId: null,
      status: 'placeholder_phase_3',
      note: 'آماده اتصال به استریم رسمی Mux در فاز ۸.',
    },
  },
] as const;
