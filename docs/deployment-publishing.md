# Deployment & Automated Publishing Guide (Vercel & Netlify)

این راهنما نحوه اتصال سایت استاتیک Astro و پنل مدیریت (`/admin`) به Supabase و فعال‌سازی بازسازی خودکار وب‌سایت روی **هر دو سرویس Vercel و Netlify** را بدون نیاز به تغییر کد توضیح می‌دهد.

---

## معماری انتشار مستقل از میزبان (Provider-Agnostic)

برای آنکه هنگام استقرار روی **Vercel** یا **Netlify** (یا مهاجرت بین این دو در آینده) هیچ تغییری در کد پروژه لازم نباشد:

1. **هسته مشترک انتشار (`src/lib/publish/publishHandler.ts`):**
   - با استاندارد وب (`Request` / `Response`) پیاده‌سازی شده است.
   - توکن JWT کاربر را با سرور Supabase Auth (`auth.getUser`) اعتبارسنجی می‌کند.
   - فعال بودن کاربر و نقش `admin` را در جدول `public.profiles` بررسی می‌کند (`editor`، `lawyer` و `reviewer` اجازه انتشار عمومی ندارند).
   - پیش‌نویس‌ها (`draft`) و موارد در انتظار بازبینی (`in_review`) هرگز بیلد سایت را فعال نمی‌کنند.
   - از طریق فیلد `site_settings.last_publish_triggered_at` و بازه محافظت (`PUBLISH_COOLDOWN_SECONDS`) مانع بیلدهای تکراری پشت‌سرهم می‌شود.
   - نشانی هوک بازسازی را صرفاً سمت سرور نگه می‌دارد و هرگز در پاسخ HTTP یا کد مرورگر برنمی‌گرداند.
2. **دو نقطه ورودی سبک و هم‌رفتار:**
   - برای **Vercel**: فایل `api/publish-content.ts` در مسیر `/api/publish-content`
   - برای **Netlify**: فایل `netlify/functions/publish-content.ts` در مسیر `/.netlify/functions/publish-content`
3. **تشخیص خودکار در پنل مدیریت (`src/admin/publishClient.ts`):**
   - به‌صورت خودکار ابتدا `/api/publish-content` و در صورت نبود مسیر (محیط Netlify)، `/.netlify/functions/publish-content` را فراخوانی می‌کند.
   - در صورت نیاز می‌توانید مسیر دلخواه را با `PUBLIC_PUBLISH_ENDPOINT` مشخص کنید.
4. **اولویت متغیر هوک بازسازی روی سرور (`src/lib/publish/deployHook.ts`):**
   1. `DEPLOY_BUILD_HOOK_URL` (پیشنهادی — یک نام ثابت برای هر دو میزبان)
   2. `VERCEL_DEPLOY_HOOK_URL`
   3. `NETLIFY_BUILD_HOOK`

---

## گزینه ۱: استقرار و تنظیم روی Vercel

1. مخزن GitHub را در داشبورد Vercel متصل کنید (تنظیمات `vercel.json` به‌صورت خودکار دستور `npm run build` و پوشه `dist` را اعمال می‌کند).
2. در **Project Settings -> Git -> Deploy Hooks** یک Deploy Hook برای شاخه `main` بسازید (نشانی آن به شکل `https://api.vercel.com/v1/integrations/deploy/...` خواهد بود).
3. در **Project Settings -> Environment Variables** متغیرهای زیر را تعریف کنید:
   - `PUBLIC_SUPABASE_URL` — نشانی پروژه Supabase
   - `PUBLIC_SUPABASE_PUBLISHABLE_KEY` — کلید `sb_publishable_...`
   - `PUBLIC_SITE_URL` — دامنه رسمی وب‌سایت (مثلاً `https://example.ir`)
   - `SUPABASE_SECRET_KEY` — کلید `sb_secret_...` (فقط سمت سرور)
   - `DEPLOY_BUILD_HOOK_URL` (یا `VERCEL_DEPLOY_HOOK_URL`) — نشانی Deploy Hook ساخته‌شده در مرحله ۲
   - `PUBLISH_COOLDOWN_SECONDS` — پیش‌فرض `45`
   - `STRICT_SUPABASE_BUILD` — مقدار `true` برای محیط Production تا در نبود تنظیمات Supabase، بیلد با داده دمو منتشر نشود.
4. پس از Deploy، پنل `/admin` به‌صورت خودکار به `/api/publish-content` متصل می‌شود.

---

## گزینه ۲: استقرار و تنظیم روی Netlify

1. مخزن GitHub را در داشبورد Netlify متصل کنید (تنظیمات `netlify.toml` به‌صورت خودکار دستور `npm run build`، پوشه خروجی `dist` و پوشه `netlify/functions` را فعال می‌کند).
2. در **Site Configuration -> Build & deploy -> Continuous deployment -> Build hooks** یک Build Hook برای شاخه `main` بسازید (نشانی آن به شکل `https://api.netlify.com/build_hooks/...` خواهد بود).
3. در **Site Configuration -> Environment variables** متغیرهای زیر را تعریف کنید:
   - `PUBLIC_SUPABASE_URL` — نشانی پروژه Supabase
   - `PUBLIC_SUPABASE_PUBLISHABLE_KEY` — کلید `sb_publishable_...`
   - `PUBLIC_SITE_URL` — دامنه رسمی وب‌سایت
   - `SUPABASE_SECRET_KEY` — کلید `sb_secret_...` (فقط در Scope توابع سرورلس / Build — هرگز عمومی نشود)
   - `DEPLOY_BUILD_HOOK_URL` (یا `NETLIFY_BUILD_HOOK`) — نشانی Build Hook ساخته‌شده در مرحله ۲
   - `PUBLISH_COOLDOWN_SECONDS` — پیش‌فرض `45`
   - `STRICT_SUPABASE_BUILD` — مقدار `true` برای محیط Production
4. پس از Deploy، پنل `/admin` به‌صورت خودکار مسیر `/.netlify/functions/publish-content` را تشخیص داده و فراخوانی می‌کند.

---

## گزینه ۳: هوک سفارشی CI/CD (GitHub Actions / Webhook داخلی)

در صورتی که در آینده از زیرساخت دیگری غیر از Vercel و Netlify استفاده کنید:
- نشانی HTTPS هوک را در `DEPLOY_BUILD_HOOK_URL` قرار دهید.
- دامنه مجاز آن را در `DEPLOY_HOOK_ALLOWED_HOSTS` اضافه کنید (به‌صورت پیش‌فرض فقط `api.vercel.com` و `api.netlify.com` در فهرست مجاز هستند و آدرس‌های HTTP یا IPهای داخلی مسدود می‌شوند).

---

## چک‌لیست امنیتی پیش از انتشار رسمی

- کلید `SUPABASE_SECRET_KEY` و نشانی هوک بازسازی **هرگز** با پیشوند `PUBLIC_` تعریف نشوند.
- در محیط Production، مقدار `STRICT_SUPABASE_BUILD=true` فعال باشد تا خروجی سایت صرفاً از داده‌های واقعی منتشرشده در Supabase (`status = 'published'` و `is_demo = false`) تولید شود.
- صفحات `/admin/*` با هدر `X-Robots-Tag: noindex, nofollow` (در هر دو فایل `vercel.json` و `netlify.toml`) از ایندکس موتورهای جستجو خارج شده‌اند.
