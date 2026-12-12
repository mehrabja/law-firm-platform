# راهنمای ساخت Preview در Vercel

این مخزن تا پیش از تأیید نهایی نباید روی Production منتشر شود.

## مسیر درست برای این پروژه

1. شاخهٔ Production در Vercel باید `main` باقی بماند.
2. تغییرات آزمایشی باید روی شاخهٔ `security/phase7-remediation` انجام شوند.
3. Pull Request این شاخه به `main` باید باز بماند تا Vercel از اتصال GitHub یک Preview مربوط به همان PR بسازد.
4. پس از هر Push جدید به شاخهٔ PR، Vercel باید Preview را به‌روزرسانی کند. در صفحهٔ Deployment حتماً مقدار Environment را بررسی کنید؛ باید `Preview` باشد، نه `Production`.
5. برای این گردش‌کار از ساخت دستی Deployment استفاده نکنید، مگر آن‌که در فرم ایجاد Deployment صراحتاً محیط Preview انتخاب و در جزئیات Deployment تأیید شده باشد.

## متغیرهای لازم برای Preview آزمایشی

این دو متغیر را فقط در Scope مربوط به Preview نگه دارید و در صورت محدودسازی شاخه، شاخهٔ `security/phase7-remediation` را انتخاب کنید:

- `PUBLIC_PRELAUNCH_MODE=true`
- `ALLOW_DEMO_FALLBACK=true`

در این مرحله هیچ‌یک از این مقادیر را به Scope مربوط به Production منتقل نکنید. به‌ویژه `ALLOW_DEMO_FALLBACK=true` نباید در Production فعال شود.

## تشخیص خطای فعلی

پیام زیر نشان می‌دهد Build با محیط Production اجرا شده و چون پیکربندی Supabase Production وارد نشده، برنامه از ادامهٔ ساخت جلوگیری کرده است:

`PUBLIC_SUPABASE_URL / PUBLIC_SUPABASE_PUBLISHABLE_KEY are missing or invalid`

این خطا با افزودن `ALLOW_DEMO_FALLBACK=true` به Production برطرف نشود. راه درست، ساخت Preview واقعی از Pull Request با متغیرهای Preview است.

هشدار Vite دربارهٔ Chunk بزرگ‌تر از ۵۰۰ کیلوبایت، هشدار عملکردی است و علت مستقیم شکست Build گزارش‌شده نیست.
