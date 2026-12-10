# گزارش جامع ممیزی و حذف داده‌های ایستا (Hardcode Audit Report)

این گزارش نتیجه بازبینی سرتاسری مخزن **Mizan Legal Partners** و جایگزینی کامل داده‌های آزمایشی، مقادیر پیش‌فرض جعلی و فایل‌های ایستای `@/data/*` با معماری یکپارچه مبتنی بر پایگاه داده **Supabase PostgreSQL** است.

---

## ۱. دامنه ممیزی و فایل‌های بررسی‌شده

کلیه لایه‌های زیر به‌صورت کامل ممیزی و به‌روزرسانی شدند:

- `src/lib/` (لایه داده، مپرهای تنظیمات سایت، ابزارهای محتوا، سئو و داده‌های ساختاریافته)
- `src/types/content.ts` (تایپ‌های یکپارچه سایت و بلوک‌های صفحه)
- `src/admin/` (احراز هویت، پنل مدیریت و تمامی ماژول‌های CMS)
- `src/components/` (چیدمان‌ها، ناوبری، کارت‌های محتوا، بخش‌های صفحه اصلی و کامپوننت رندر ایمن Tiptap)
- `src/pages/` (کلیه صفحات عمومی، صفحات حقوقی، آرشیوها، صفحات جزئیات و `robots.txt.ts`)

---

## ۲. جدول نگاشت داده‌های حذف‌شده به منبع اصلی Supabase

| داده یا منبع قدیمی حذف‌شده | محل قبلی | منبع جدید در Supabase |
| --- | --- | --- |
| مشخصات نام موسسه، شماره تماس، ایمیل، نشانی و ساعات کاری پیش‌فرض | `src/data/site.ts` و مقدارهای جایگزین در `siteSettingsMapper.ts` | جدول `site_settings` و نمای `public_site_settings` |
| صفحات `about`، `contact`، `privacy-policy`، `terms` و `legal-disclaimer` و متن‌های ایستا | متن‌های مستقیم در فایل‌های `.astro` و `src/data/homepage.ts` | جدول `site_pages` و نمای `public_pages` (رندر امن با `TiptapJsonRenderer.astro`) |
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

همچنین کامپوننت `src/components/media/VideoPlayerPlaceholder.astro` پیش‌تر بازنشسته شده و جای خود را به `src/components/media/MuxVideoPlayer.astro` داده است.

---

## ۴. سیاست وضعیت خالی و حذف برچسب‌های آزمایشی

- در صورت خالی بودن یا عدم پیکربندی فیلدهای پایگاه داده (`site_settings`، `public_pages` یا هر یک از جداول محتوا)، هیچ نام برند، شماره تماس، ایمیل، نشانی، بیوگرافی یا آمار ساختگی تولید نمی‌شود و وضعیت خالی شفاف (Empty / Unconfigured State) به کاربر نمایش داده می‌شود.
- تمام برچسب‌های موقت و آزمایشی (`نمونه`، `پروفایل نمونه`، `فاز ۳`، `فاز ۱۱`، `(Demo)`، `(Placeholder)`) از رابط عمومی و پنل مدیریت حذف شدند.
- در صفحات جزئیات و بخش‌های CMS، به‌جای استفاده از `set:html`، محتوای غنی Tiptap به‌صورت امن از طریق `TiptapJsonRenderer.astro` و `TiptapInline.astro` با اعتبارسنجی دقیق لینک‌ها (`isSafeHref`) و تصاویر (`isSafeImageSrc`) رندر می‌شود.

---

## ۵. اقلام ساختاری و دارایی‌های مجاز باقی‌مانده

موارد زیر جزو منطق ساختاری و لایه نمایش هستند و عمداً حفظ شده‌اند:

- مسیرهای ناوبری ساختاری، نقش‌های دسترسی RBAC (`admin | editor | lawyer | reviewer`) و وضعیت‌های انتشار (`draft | in_review | published | archived`)
- فایل‌های `src/lib/navigation.ts` و `src/admin/cmsUtils.ts` و توکن‌های طراحی Tailwind CSS v4
- پیام‌های اعتبارسنجی فرم‌ها (`src/lib/contentUtils.ts` و `src/lib/consultation/`) و برچسب‌های دسترس‌پذیری (`aria-*`)
- تصاویر معماری فضا در `src/assets/images/` که به‌عنوان دارایی‌های بصری اتمسفریک صفحه اصلی و دپارتمان‌ها استفاده می‌شوند.
