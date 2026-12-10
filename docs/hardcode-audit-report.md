# گزارش جامع ممیزی و یکپارچه‌سازی منبع داده (Database Source-of-Truth & Hardcode Audit Report)

این گزارش نتیجه بازبینی سرتاسری مخزن **Mizan Legal Partners** و یکپارچه‌سازی کامل وب‌سایت عمومی و پنل مدیریت (CMS) با پایگاه داده واحد **Supabase PostgreSQL** است.

---

## ۱. دامنه ممیزی و فایل‌های بررسی‌شده

کلیه لایه‌های زیر به‌صورت کامل ممیزی، اصلاح و یکپارچه‌سازی شدند:

- `src/lib/repositories/` (`publicContent.ts`، `publicContentUtils.ts`، `siteSettingsMapper.ts`)
- `src/lib/` (ابزارهای محتوا، سئو، داده‌های ساختاریافته، ناوبری و تست‌های اعتبارسنجی)
- `src/types/content.ts` (تایپ‌های یکپارچه سایت و بلوک‌های صفحه)
- `src/admin/` (`AdminApp.tsx`، `dashboardData.ts`، `DashboardOverview.tsx`، و تمامی ماژول‌های `src/admin/components/cms/*`)
- `src/components/` (`PublicLayout.astro`، `EditorialPlate.astro`، ناوبری، کارت‌های محتوا، بخش‌های صفحه اصلی و `TiptapJsonRenderer.astro`)
- `src/pages/` (کلیه صفحات عمومی، صفحات حقوقی، آرشیوها، صفحات جزئیات، `sitemap.xml.ts` و `robots.txt.ts`)

---

## ۲. جدول نگاشت داده‌های حذف‌شده به منبع اصلی Supabase

| داده یا منبع قدیمی حذف‌شده | محل قبلی | منبع جدید در Supabase |
| --- | --- | --- |
| مشخصات نام موسسه، شماره تماس، ایمیل، نشانی و ساعات کاری پیش‌فرض | `src/data/site.ts` و مقدارهای جایگزین در `siteSettingsMapper.ts` | جدول `site_settings` و نمای `public_site_settings` |
| صفحات `about`، `contact`، `privacy-policy`، `terms` و `legal-disclaimer` و متن‌های ایستا | متن‌های مستقیم در فایل‌های `.astro` و `src/data/homepage.ts` | جدول `pages` و نمای `public_pages` (رندر امن با `TiptapJsonRenderer.astro`) |
| متون معرفی، اصول اعتماد و مراحل روند کاری صفحه اصلی | `src/data/homepage.ts` | بلوک‌های `sections` صفحه `home` در `public_pages` |
| حوزه‌های تخصصی خدمات حقوقی | `src/data/practiceAreas.ts` و `src/lib/content.ts` | `public_practice_areas` + جداول واسط |
| پروفایل وکلا و مشاوران | `src/data/lawyers.ts` و `src/lib/content.ts` | `public_lawyers` + `lawyer_practice_areas` |
| مقالات تحلیلی حقوقی و نکات کلیدی | `src/data/articles.ts` و `src/lib/content.ts` | `public_legal_articles` + `article_tags` + `article_practice_areas` |
| یادداشت‌های وبلاگ | `src/data/blogPosts.ts` و `src/lib/content.ts` | `public_blog_posts` + `blog_tags` |
| ویدئوهای آموزشی و شناسه‌های پخش | `src/data/videos.ts` و `src/lib/content.ts` | `public_educational_videos` + `video_practice_areas` |
| دسته‌بندی‌ها و برچسب‌ها | `src/data/taxonomies.ts` | جداول `categories` و `tags` |
| پرسش‌های متداول (FAQ) | `src/data/faqs.ts` | نمای `public_faqs` |
| شعب و دفاتر ارتباطی | `src/data/offices.ts` | نمای `public_offices` |
| دیدگاه‌های موکلین و خلاصه پرونده‌ها | `src/data/testimonials.ts` | نماهای `public_testimonials` و `public_case_studies` |
| دیدگاه‌های تاییدشده کاربران | بدون اتصال قبلی در صفحات جزئیات | نمای `public_comments` (در صورت فعال بودن `comments_enabled`) |

---

## ۳. فایل‌های منسوخ و حذف‌شده

فایل‌های زیر به‌طور کامل از مخزن حذف شدند تا هیچ مسیر جایگزینی به داده‌های ایستا وجود نداشته باشد:

- `src/lib/content.ts`
- `src/data/articles.ts`
- `src/data/blogPosts.ts`
- `src/data/faqs.ts`
- `src/data/homepage.ts`
- `src/data/lawyers.ts`
- `src/data/offices.ts`
- `src/data/practiceAreas.ts`
- `src/data/site.ts`
- `src/data/taxonomies.ts`
- `src/data/testimonials.ts`
- `src/data/videos.ts`

همچنین کامپوننت `src/components/media/VideoPlayerPlaceholder.astro` بازنشسته شده و جای خود را به `src/components/media/MuxVideoPlayer.astro` داده است.

---

## ۴. رفتار Fail-Closed در تولید و همگام‌سازی CMS

- **تضمین Fail-Closed در بیلد و اجرای تولید (`publicContentUtils.ts` / `publicContent.ts`):**
  - در محیط تولید (`NODE_ENV=production` یا `PROD=true`) و همچنین هنگام تنظیم `STRICT_SUPABASE_BUILD=true`، در صورت نبود متغیرهای محیطی Supabase یا آماده نبودن نماهای عمومی (`public_*`)، برنامه **هرگز** به‌صورت خاموش به داده‌های خالی یا پیش‌فرض بازنمی‌گردد و با خطای صریح متوقف می‌شود.
  - حالت پیش‌نمایش غیرمتصل (`demo_fallback`) منحصراً در محیط‌های غیرتولیدی و تنها با تنظیم صریح `ALLOW_DEMO_FALLBACK=true` فعال می‌شود و در این حالت، بنر هشدار صریح در بالای `PublicLayout.astro` به کاربر نمایش داده می‌شود.
- **یکپارچگی داشبورد مدیریت با کل پایگاه داده (`dashboardData.ts` / `DashboardOverview.tsx` / `AdminApp.tsx`):**
  - داشبورد مدیریت علاوه بر مقالات، وبلاگ، ویدئوها، صف بازبینی و مشاوره‌ها، شمارش زنده و مبتنی بر نقش (`RBAC` و `profile_id`) را برای **حوزه‌های تخصصی (`practice_areas`)**، **وکلا (`lawyers`)**، **دسته‌بندی‌ها (`categories`)** و **برچسب‌ها (`tags`)** نیز از همان Supabase واحد می‌خواند.
  - عنوان داشبورد به‌صورت پویا از نام برند ذخیره‌شده در `site_settings` خوانده می‌شود و با ذخیره تنظیمات در `SiteSettingsManager` بدون نیاز به بارگذاری مجدد صفحه به‌روزرسانی می‌شود.
  - در صورت خالی بودن کامل پایگاه داده، کارت راهنمای راه‌اندازی اولیه با دکمه‌های ایجاد اولین رکورد نمایش داده می‌شود.
  - ویرایش یا حذف در `TaxonomyManager` و `SiteSettingsManager` آمار داشبورد را بلافاصله همگام‌سازی می‌کند.
- **شفافیت رکوردهای آزمایشی (`is_demo`) و حذف مقادیر ساختگی فرم‌ها:**
  - تمامی جداول اصلی CMS (`ArticlesManager`، `BlogManager`، `LawyersManager`، `PracticeAreasManager`، `VideosManager`) ستون `is_demo` را واکشی کرده و برای رکوردهای آزمایشی نشان `آزمایشی (Demo)` نمایش می‌دهند و رکوردهای جدید ایجادشده در CMS (از جمله `pages`، `faqs` و `testimonials`) با `is_demo: false` ثبت می‌شوند.
  - مقدار پیش‌فرض زبان‌ها در فرم خالی وکیل (`LawyersManager.tsx`) و عنوان پیش‌فرض ثابت برند در `EditorialPlate.astro` حذف شدند تا هیچ داده پیش‌فرض تجاری تولید نشود.

---

## ۵. اقلام ساختاری و دارایی‌های مجاز باقی‌مانده

موارد زیر جزو منطق ساختاری و لایه نمایش هستند و عمداً حفظ شده‌اند:

- مسیرهای ناوبری ساختاری، نقش‌های دسترسی RBAC (`admin | editor | lawyer | reviewer`) و وضعیت‌های انتشار (`draft | in_review | published | archived`)
- فایل‌های `src/lib/navigation.ts` و `src/admin/cmsUtils.ts` و توکن‌های طراحی Tailwind CSS v4
- پیام‌های اعتبارسنجی فرم‌ها (`src/lib/contentUtils.ts` و `src/lib/consultation/`) و برچسب‌های دسترس‌پذیری (`aria-*`)
- تصاویر معماری فضا در `src/assets/images/` که به‌عنوان دارایی‌های بصری اتمسفریک صفحه اصلی و دپارتمان‌ها استفاده می‌شوند.
