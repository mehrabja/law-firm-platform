# گزارش تکمیل فاز ۱۰ — انیمیشن‌ها، سئو، کارایی و دسترس‌پذیری

## خلاصه اجرایی
در فاز ۱۰، لایه کامل سئوی فارسی، داده‌های ساختاریافته Schema.org (JSON-LD)، نقشه سایت خودکار (`@astrojs/sitemap`)، فایل `robots.txt` آگاه از حالت پیش‌راه‌اندازی/انتشار، حرکت‌های مینیمال و وقارمند با GSAP + ScrollTrigger و Astro View Transitions، و بهینه‌سازی‌های Core Web Vitals و دسترس‌پذیری (WCAG / RTL) پیاده‌سازی و تایید شدند.

## دستاوردهای پیاده‌سازی‌شده

### ۱. سئوی فارسی، نقشه سایت و کنترل خزش (`robots.txt`)
- پیکربندی `site` و ادغام `@astrojs/sitemap` در `astro.config.mjs` با فیلتر قطعی برای حذف مسیرهای `/admin` و `/404` از `sitemap-index.xml` و `sitemap-0.xml`.
- تبدیل `src/lib/config.ts` به پیکربندی محیط‌محور (`PUBLIC_SITE_URL` و `PUBLIC_PRELAUNCH_MODE` با مقدار امن پیش‌فرض `true` تا پیش از انتشار نهایی فاز ۱۱).
- ایجاد مسیر ایستا `src/pages/robots.txt.ts` (جایگزین فایل ثابت قبلی):
  - در حالت پیش‌راه‌اندازی (`PUBLIC_PRELAUNCH_MODE !== "false"`): انتشار `Disallow: /` برای جلوگیری از ایندکس محتوای نمونه.
  - در حالت انتشار نهایی (`PUBLIC_PRELAUNCH_MODE=false`): اجازه خزش صفحات عمومی، مسدودسازی `/admin`، `/api/` و `/.netlify/` و معرفی خودکار `Sitemap: <origin>/sitemap-index.xml`.
- ارتقای `BaseLayout.astro` با تگ‌های کامل OpenGraph (`og:title`، `og:description`، `og:type`، `og:url`، `og:locale="fa_IR"`، `og:site_name`، `og:image`، `og:image:alt`، `article:published_time`، `article:author`)، کارت‌های Twitter/X، کارت اجتماعی پیش‌فرض برند (`/og-default.svg`)، `theme-color` و پیوند `rel="sitemap"`.

### ۲. موتور داده‌های ساختاریافته Schema.org (JSON-LD)
- ایجاد `src/lib/seo/structuredData.ts` با سریالایز ایمن در برابر XSS (`serializeJsonLd`) و مبدل مدت ویدئو به ISO 8601 (`formatDurationIso8601` با پشتیبانی از ارقام فارسی/انگلیسی).
- اتصال داده‌های ساختاریافته به صفحات عمومی:
  - صفحه اصلی (`/`): `WebSite` + `LegalService`
  - درباره ما، دفاتر، تماس با ما، مشاوره: `LegalService` + `BreadcrumbList`
  - صفحات حوزه‌های تخصصی (`/practice-areas/[slug]`): `Service` + `BreadcrumbList` + `FAQPage` (در صورت وجود پرسش‌های متداول حوزه)
  - صفحات وکلا (`/lawyers/[slug]`): `Attorney` + `BreadcrumbList` (بدون جعل شماره پروانه)
  - مقالات حقوقی (`/articles/[slug]`): `Article` + `BreadcrumbList`
  - یادداشت‌های وبلاگ (`/blog/[slug]`): `BlogPosting` + `BreadcrumbList`
  - ویدئوهای آموزشی (`/videos/[slug]`): `VideoObject` + `BreadcrumbList`
  - پرسش‌های متداول (`/faqs`): `FAQPage` + `BreadcrumbList`

### ۳. حرکت‌های وقارمند GSAP + ScrollTrigger و Astro View Transitions
- پیاده‌سازی `src/lib/motion/editorialMotion.ts` با رعایت کامل `prefers-reduced-motion: reduce` و حفاظت از LCP (تصاویر `eager` و بخش‌های بالای خط شکست هرگز پنهان نمی‌شوند).
- فعال‌سازی `<ClientRouter fallback="swap" />` صرفاً در `PublicLayout.astro` (ایزوله‌سازی کامل `/admin`).
- بازطراحی چرخه عمر تمام اسکریپت‌های تعاملی عمومی (`SiteHeader` با `AbortController`، `FAQAccordion`، `ArchiveFilterBar`، `MuxVideoPlayer`، `ConsultationFormPreview`) روی رویدادهای `astro:page-load` و `astro:before-swap` برای جلوگیری از نشت شنونده یا قفل ماندن اسکرول.

### ۴. کارایی (Core Web Vitals)، کشینگ و دسترس‌پذیری (WCAG / RTL)
- تکمیل `MediaFrame.astro` برای رندر امن تصاویر راه‌دور Supabase (`remoteSrc`) با ویژگی‌های `loading`، `fetchpriority` و `decoding` متناسب با جایگاه تصویر.
- افزودن هدرهای کش پایدار (`Cache-Control: public, max-age=31536000, immutable` برای `/_astro/*`) و هدرهای امنیتی (`X-Frame-Options`، `Permissions-Policy`، `X-Content-Type-Options`، `Referrer-Policy`) در هر دو فایل `vercel.json` و `netlify.toml` ضمن حفظ `noindex, nofollow` و `no-store` روی `/admin`.

## موارد نیازمند تنظیم هنگام انتشار نهایی (فاز ۱۱)
- مقدار `PUBLIC_PRELAUNCH_MODE` به‌طور عمدی روی `true` باقی مانده است تا محتوای نمونه پیش از جایگزینی کامل در فاز ۱۱ توسط موتورهای جستجو ایندکس نشود.
- در فاز ۱۱ پس از جایگزینی محتوای واقعی و تایید حقوقی متون، متغیرهای `PUBLIC_SITE_URL` (دامنه رسمی HTTPS) و `PUBLIC_PRELAUNCH_MODE=false` روی Vercel یا Netlify تنظیم خواهند شد.
