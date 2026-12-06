# گزارش تکمیل فاز ۱۱ — تست نهایی، استقرار و تحویل سامانه

## خلاصه اجرایی
فاز ۱۱ به‌عنوان آخرین مرحله نقشه راه ۱۱ فازی پروژه «پلتفرم وب موسسه حقوقی فارسی» تکمیل و تایید شد. در این مرحله، سامانه اعتبارسنجی پیش از انتشار برای تفکیک محیط‌های `Staging` و `Production`، تست‌های یکپارچگی و انطباق چندفازی، راهنمای فارسی مدیران و نویسندگان، و چک‌لیست نهایی استقرار روی هر دو پلتفرم Vercel و Netlify آماده و مستند شدند.

## دستاوردهای فاز ۱۱

### ۱. اعتبارسنجی پیش از انتشار و تفکیک محیط Staging / Production
- پیاده‌سازی ماژول `src/lib/release/envAudit.ts` (`evaluateReleaseReadiness`) برای کنترل جامع متغیرهای محیطی پیش از هر استقرار:
  - جلوگیری قطعی از نشت کلیدهای محرمانه (`sb_secret_...` یا `service_role`) در متغیرهای `PUBLIC_*`
  - اعتبارسنجی کلیدهای مدرن Supabase (عمومی و سرور)
  - الزام `PUBLIC_PRELAUNCH_MODE=true` در محیط `Staging` (جلوگیری از ایندکس شدن نسخه آزمایشی)
  - الزام `PUBLIC_SITE_URL` با پروتکل HTTPS غیرنمونه، `STRICT_SUPABASE_BUILD=true`، `REQUIRE_TURNSTILE=true` و `CONSULTATION_RATE_LIMIT_SALT` ایمن در محیط `Production`
  - بررسی تنظیم هوک بازسازی (`DEPLOY_BUILD_HOOK_URL` / `VERCEL_DEPLOY_HOOK_URL` / `NETLIFY_BUILD_HOOK`) و هشدار شفاف درباره وضعیت اختیاری Mux
- افزودن اسکریپت خط فرمان `scripts/verify-release.ts` و اسکریپت‌های یکپارچه `npm test` و `npm run verify:release` در `package.json`.

### ۲. مجموعه تست‌های انطباق و امنیت چندفازی (`src/lib/release/phase11.test.ts`)
- اعتبارسنجی قوانین سخت‌گیرانه Staging و Production
- تطبیق ۱-به-۱ تمامی ۵ درگاه سرورلس میان پوشه Vercel (`/api/*.ts`) و پوشه Netlify (`/netlify/functions/*.ts`)
- تایید وجود تمام ۶ مهاجرت ترتیبی پایگاه‌داده (`001` تا `006`)، فایل `seed.sql` و تست‌های امنیتی `supabase/tests/rls_security.sql`
- تایید یکسانی هدرهای امنیتی و کشینگ در `vercel.json` و `netlify.toml` (شامل `noindex, nofollow` و `no-store` برای `/admin` و کش `immutable` برای `/_astro/*`)
- تایید پوشش `.gitignore` برای فایل‌های `.env*` و نبود کلید واقعی در `.env.example`

### ۳. مستندات تحویل و بهره‌برداری
- **`docs/admin-guide-fa.md`:** راهنمای کامل فارسی کار با پنل مدیریت (`/admin`) ویژه مدیران کل، ویراستاران، بازبینان و وکلا (شامل ماتریس دسترسی نقش‌ها، نگارش مقاله، تایید مدارک وکیل، آپلود ویدئوی Mux، رسیدگی به درخواست‌های مشاوره و بازسازی سایت).
- **`docs/launch-checklist.md`:** چک‌لیست مرحله‌به‌مرحله استقرار، تنظیم Supabase، Vercel/Netlify، Cloudflare Turnstile، Mux، جایگزینی محتوای نمونه، تایید حقوقی اسناد و انتشار نهایی (`PUBLIC_PRELAUNCH_MODE=false`).

## وضعیت صادقانه اقلام محیط عملیاتی (خارج از کد مخزن)
کد، معماری، تست‌های خودکار، بررسی نوع‌ها و بیلد نهایی پروژه به‌طور کامل آماده و تایید شده‌اند. موارد زیر وابسته به حساب‌های کاربری واقعی موسسه هستند و در زمان استقرار مطابق `docs/launch-checklist.md` تنظیم می‌شوند:
1. ایجاد پروژه‌های واقعی Staging و Production در Supabase، اجرای ۶ Migration و اجرای تست `supabase/tests/rls_security.sql`.
2. ثبت کلیدهای واقعی محیطی روی Vercel یا Netlify (Supabase، Deploy/Build Hook، Cloudflare Turnstile، Salt محدودیت نرخ و در صورت نیاز Mux).
3. جایگزینی محتوای نمونه (`is_demo = true`) با اطلاعات تاییدشده موسسه و تایید حقوقی صفحات سلب مسئولیت، حریم خصوصی و شرایط استفاده پیش از تنظیم `PUBLIC_PRELAUNCH_MODE=false`.
