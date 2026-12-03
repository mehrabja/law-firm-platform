import type { BlogPost } from '@/types/content';
import editorialDeskImg from '@/assets/images/article_legal_editorial_1796300513983.jpg';
import legalDeskImg from '@/assets/images/article_legal_desk_1796300258506.jpg';
import meetingImg from '@/assets/images/firm_office_meeting_1796300256883.jpg';
import heroArchImg from '@/assets/images/hero_law_architecture_1796300256745.jpg';

export const BLOG_POSTS: readonly BlogPost[] = [
  {
    id: 'blog-legal-notice-checklist',
    slug: 'practical-checklist-before-sending-official-legal-notice',
    status: 'published',
    publishedAt: '۱۴۰۵/۰۲/۲۴',
    publishedIso: '2026-05-14',
    seoTitle: 'چک‌لیست کاربردی پیش از ارسال اظهارنامه رسمی در اختلافات تجاری | وبلاگ',
    seoDescription:
      'نکات عملی و هشدارهای رایج پیش از ارسال اظهارنامه رسمی تا از ایجاد اقرار ناخواسته به زیان خود جلوگیری کنید (محتوای نمونه).',
    isDemo: true,
    featured: true,
    title: 'چک‌لیست کاربردی پیش از ارسال اظهارنامه رسمی در اختلافات تجاری',
    excerpt:
      'اظهارنامه رسمی اگرچه ابزاری ساده به نظر می‌رسد، اما نگارش شتاب‌زده آن می‌تواند در دادگاه علیه فرستنده مورد استناد قرار گیرد.',
    authorId: 'lawyer-kamali',
    categoryId: 'cat-litigation',
    tagIds: ['tag-procedure', 'tag-risk'],
    readingMinutes: 4,
    cover: {
      image: editorialDeskImg,
      alt: 'میز تحریر حقوقی و اسناد رسمی مکاتبات',
      position: 'object-center',
      isPlaceholder: true,
    },
    body: [
      {
        type: 'paragraph',
        text: 'بسیاری از مدیران هنگام بروز تاخیر در پرداخت یا نقض تعهد از سوی طرف مقابل، بدون بررسی حقوقی اقدام به ارسال اظهارنامه رسمی می‌کنند. در حالی که عبارات درج‌شده در اظهارنامه سند رسمی محسوب می‌شوند و هرگونه بیان نادقیق درباره تاریخ‌ها، مبالغ یا پذیرش بخشی از ادعاهای طرف مقابل می‌تواند موضع دفاعی آینده را تضعیف کند.',
      },
      {
        type: 'heading',
        level: 2,
        id: 'four-points-before-sending',
        text: 'چهار نکته‌ای که پیش از ثبت اظهارنامه باید کنترل کنید',
      },
      {
        type: 'list',
        ordered: false,
        items: [
          'تطابق کامل تاریخ‌ها، شماره قرارداد و مبالغ با اسناد مالی و صورت‌وضعیت‌های امضاشده.',
          'تعیین دقیق مهلت قانونی یا قراردادی برای ایفای تعهد پیش از اعلام فسخ.',
          'پرهیز از لحن احساسی یا اتهام‌زنی غیرمستند که ممکن است تبعات کیفری یا افترا به همراه داشته باشد.',
          'حفظ حق مطالبه خسارات و ارجاع دقیق به شرط حل اختلاف (داوری یا دادگاه).',
        ],
      },
      {
        type: 'paragraph',
        text: 'یادآوری: این یادداشت صرفاً محتوای نمونه اطلاع‌رسانی عمومی است و جایگزین تنظیم اختصاصی اظهارنامه با بررسی اسناد شما نیست.',
      },
    ],
  },
  {
    id: 'blog-electronic-evidence',
    slug: 'role-of-digital-correspondence-in-commercial-disputes',
    status: 'published',
    publishedAt: '۱۴۰۵/۰۲/۱۴',
    publishedIso: '2026-05-04',
    seoTitle: 'جایگاه مکاتبات الکترونیکی و ایمیل در اثبات تعهدات بازرگانی | وبلاگ',
    seoDescription:
      'چگونه ایمیل‌ها و پیام‌های رسمی در قراردادهای تجاری ارزش اثباتی پیدا می‌کنند و چه نکاتی را باید در مکاتبات رعایت کرد (محتوای نمونه).',
    isDemo: true,
    featured: false,
    title: 'جایگاه مکاتبات الکترونیکی و ایمیل در اثبات تعهدات بازرگانی',
    excerpt:
      'درج نشانی ایمیل رسمی در قرارداد و رعایت انضباط در تاییدیه تغییرات اجرایی، ارزش اثباتی مکاتبات دیجیتال را به‌شدت تقویت می‌کند.',
    authorId: 'lawyer-rahimi',
    categoryId: 'cat-regulations',
    tagIds: ['tag-procedure', 'tag-risk'],
    readingMinutes: 5,
    cover: {
      image: heroArchImg,
      alt: 'فضای اداری مدرن حقوقی برای بررسی مکاتبات تجاری',
      position: 'object-right',
      isPlaceholder: true,
    },
    body: [
      {
        type: 'paragraph',
        text: 'امروزه بخش بزرگی از هماهنگی‌های اجرایی پروژه‌ها، تایید پیش‌فاکتورها و درخواست تمدید زمان تحویل از طریق ایمیل و پیام‌رسان‌ها انجام می‌شود. با این حال، در زمان بروز اختلاف، طرف مقابل ممکن است انتساب پیام‌ها یا سمت فرستنده را انکار کند.',
      },
      {
        type: 'heading',
        level: 2,
        id: 'strengthening-digital-proof',
        text: 'راهکارهای تقویت اعتبار مکاتبات دیجیتال',
      },
      {
        type: 'list',
        ordered: false,
        items: [
          'قید کردن نشانی ایمیل رسمی و شماره تماس نمایندگان مجاز هر طرف در متن قرارداد.',
          'مکتوب کردن توافقات تلفنی در قالب ایمیل خلاصه جلسه (Minutes) با درخواست تایید کتبی.',
          'بایگانی منظم مکاتبات همراه با پیوست‌ها و تاریخ ارسال در پرونده دیجیتال هر قرارداد.',
        ],
      },
    ],
  },
  {
    id: 'blog-due-diligence-basics',
    slug: 'what-investors-check-in-legal-due-diligence',
    status: 'published',
    publishedAt: '۱۴۰۵/۰۲/۰۲',
    publishedIso: '2026-04-22',
    seoTitle: 'سرمایه‌گذاران در ارزیابی حقوقی شرکت‌ها چه مواردی را بررسی می‌کنند؟ | وبلاگ',
    seoDescription:
      'مرور سریع اسناد کلیدی که هر شرکت پیش از جذب سرمایه یا فروش سهام باید آماده و مرتب کند (محتوای نمونه).',
    isDemo: true,
    featured: false,
    title: 'سرمایه‌گذاران در ارزیابی حقوقی شرکت‌ها (Legal Due Diligence) چه مواردی را بررسی می‌کنند؟',
    excerpt:
      'آماده‌سازی اتاق داده حقوقی پیش از مذاکره سرمایه‌گذاری، هم سرعت معامله را بالا می‌برد و هم از کاهش غیرضروری ارزش‌گذاری جلوگیری می‌کند.',
    authorId: 'lawyer-shafiei',
    categoryId: 'cat-corporate',
    tagIds: ['tag-startup', 'tag-governance'],
    readingMinutes: 5,
    cover: {
      image: meetingImg,
      alt: 'جلسه بررسی اسناد سرمایه‌گذاری و ارزیابی حقوقی',
      position: 'object-center',
      isPlaceholder: true,
    },
    body: [
      {
        type: 'paragraph',
        text: 'هنگامی که یک شرکت وارد مذاکره جدی برای جذب سرمایه یا ادغام می‌شود، تیم حقوقی سرمایه‌گذار فهرست جامعی از اسناد را برای بررسی ریسک‌های پنهان مطالبه می‌کند. بی‌نظمی در ثبت صورتجلسات یا نبود قرارداد مکتوب با تامین‌کنندگان کلیدی، معمولاً موجب تاخیر یا درخواست شروط تضمین سنگین می‌شود.',
      },
      {
        type: 'list',
        ordered: false,
        items: [
          'زنجیره کامل روزنامه‌های رسمی، تغییرات سهامداران و صورتجلسات مجامع.',
          'وضعیت مالکیت علائم تجاری، دامنه‌ها و قراردادهای انتقال مالکیت فکری تیم فنی.',
          'فهرست دعاوی در جریان، بدهی‌های مالیاتی-بیمه‌ای و ضمانت‌نامه‌های صادرشده.',
        ],
      },
    ],
  },
  {
    id: 'blog-nda-mistakes',
    slug: 'common-mistakes-in-non-disclosure-agreements',
    status: 'published',
    publishedAt: '۱۴۰۵/۰۱/۲۳',
    publishedIso: '2026-04-12',
    seoTitle: 'اشتباهات رایج در تنظیم قراردادهای محرمانگی (NDA) | وبلاگ',
    seoDescription:
      'چرا قراردادهای محرمانگی کلی و بدون تعریف دقیق اطلاعات محرمانه در عمل قابلیت اجرا ندارند (محتوای نمونه).',
    isDemo: true,
    featured: false,
    title: 'سه اشتباه رایج در تنظیم قراردادهای محرمانگی (NDA) میان شرکت‌ها',
    excerpt:
      'تبدیل کردن NDA به فرمی کلی و بدون تعریف مصداقی از اطلاعات حساس، اثبات نقض محرمانگی را در عمل بسیار دشوار می‌سازد.',
    authorId: 'lawyer-rahimi',
    categoryId: 'cat-ip-tech',
    tagIds: ['tag-risk', 'tag-startup'],
    readingMinutes: 4,
    cover: {
      alt: 'لوح یادداشت حقوقی محرمانگی و قراردادهای فناوری',
      plateVariant: 'chambers-grid',
      plateLabel: 'محرمانگی و اسرار تجاری',
      plateSublabel: 'NDA Practice Note',
      isPlaceholder: true,
    },
    body: [
      {
        type: 'paragraph',
        text: 'قرارداد عدم افشا یکی از پرکاربردترین اسناد پیش از شروع مذاکرات همکاری است، اما کپی‌برداری از متن‌های عمومی اغلب سه نقص تکراری ایجاد می‌کند: تعریف بیش از حد مبهم از اطلاعات محرمانه، نادیده گرفتن استثنائات متعارف (مانند اطلاعاتی که پیش‌تر عمومی بوده‌اند) و نبود ضمانت اجرای متناسب و قابل مطالبه.',
      },
      {
        type: 'paragraph',
        text: 'توصیه کاربردی آن است که دسته‌های اصلی اطلاعات حساس (مانند فهرست مشتریان، فرمول قیمت‌گذاری یا کد منبع) به‌طور مصداقی ذکر شوند و تکلیف بازگرداندن یا امحای فایل‌ها پس از پایان مذاکره نیز روشن گردد.',
      },
    ],
  },
  {
    id: 'blog-commercial-lease',
    slug: 'key-clauses-in-commercial-office-lease-agreements',
    status: 'published',
    publishedAt: '۱۴۰۵/۰۱/۱۵',
    publishedIso: '2026-04-04',
    seoTitle: 'نکات کلیدی در اجاره‌نامه دفاتر تجاری و اداری شرکت‌ها | وبلاگ',
    seoDescription:
      'بررسی کاربری اداری، هزینه‌های بازسازی و شرایط تمدید در قراردادهای اجاره تجاری (محتوای نمونه).',
    isDemo: true,
    featured: false,
    title: 'نکات حقوقی کلیدی پیش از امضای اجاره‌نامه دفاتر اداری و تجاری',
    excerpt:
      'تطابق کاربری ملک با ثبت شرکت، تکلیف هزینه‌های تجهیز دفتر و شروط تمدید سالانه، از نکاتی است که پیش از تحویل ملک باید مکتوب شوند.',
    authorId: 'lawyer-ghasemi',
    categoryId: 'cat-real-estate',
    tagIds: ['tag-risk', 'tag-construction'],
    readingMinutes: 4,
    cover: {
      image: legalDeskImg,
      alt: 'اسناد قرارداد اجاره اداری و مجموعه قوانین',
      position: 'object-center',
      isPlaceholder: true,
    },
    body: [
      {
        type: 'paragraph',
        text: 'انتقال دفتر شرکت به یک فضای جدید معمولاً با هزینه‌های سنگین دکوراسیون و زیرساخت همراه است. اگر وضعیت کاربری ملک، اجازه نصب تابلو، نحوه استرداد ودیعه و شرط تمدید برای سال‌های آتی به‌دقت در قرارداد پیش‌بینی نشده باشد، کسب‌وکار در پایان سال اول با ریسک جابه‌جایی ناگهانی روبه‌رو می‌شود.',
      },
      {
        type: 'paragraph',
        text: 'بررسی اصالت سند مالکیت، اخذ امضای دو شاهد مطابق قانون روابط موجر و مستاجر سال ۱۳۷۶ و تنظیم صورتجلسه تحویل ملک همراه با وضعیت تاسیسات، حداقل اقدامات پیشگیرانه پیش از امضا هستند.',
      },
    ],
  },
  {
    id: 'blog-annual-general-meeting',
    slug: 'preparing-annual-general-meeting-minutes-checklist',
    status: 'published',
    publishedAt: '۱۴۰۵/۰۱/۰۹',
    publishedIso: '2026-03-29',
    seoTitle: 'الزامات برگزاری مجمع عمومی عادی سالانه شرکت‌های سهامی | وبلاگ',
    seoDescription:
      'مرور مهلت قانونی، آگهی دعوت، تصویب صورت‌های مالی و انتخاب بازرس در مجمع عمومی عادی سالانه (محتوای نمونه).',
    isDemo: true,
    featured: false,
    title: 'الزامات قانونی برگزاری مجمع عمومی عادی سالانه در شرکت‌های سهامی',
    excerpt:
      'رعایت دقیق تشریفات دعوت، نصاب حضور و ثبت به‌موقع صورتجلسات مجمع سالانه، از ایرادات ثبتی و بانکی در طول سال مالی جلوگیری می‌کند.',
    authorId: 'lawyer-shafiei',
    categoryId: 'cat-regulations',
    tagIds: ['tag-governance', 'tag-board'],
    readingMinutes: 5,
    cover: {
      alt: 'لوح یادداشت مقرراتی مجامع شرکت‌های سهامی',
      plateVariant: 'architectural-arch',
      plateLabel: 'تازه‌های مقرراتی',
      plateSublabel: 'Annual Compliance Brief',
      isPlaceholder: true,
    },
    body: [
      {
        type: 'paragraph',
        text: 'برگزاری منظم مجمع عمومی عادی سالانه ظرف چهار ماه پس از پایان سال مالی، تصویب ترازنامه و حساب سود و زیان و تجدید انتخاب بازرسان اصلی و علی‌البدل از تکالیف اصلی شرکت‌های سهامی است. تاخیر در ثبت این صورتجلسات ممکن است در تمدید کارت بازرگانی، اخذ تسهیلات بانکی یا شرکت در مناقصات اختلال ایجاد کند.',
      },
    ],
  },
] as const;
