# راهنمای تنظیم فرم مشاوره، Cloudflare Turnstile و کنترل هرزنامه (Vercel و Netlify)

این راهنما نحوه راه‌اندازی امن فرم درخواست مشاوره عمومی (`/consultation`) و ماژول مدیریت درخواست‌ها در `/admin` را برای هر دو میزبان **Vercel** و **Netlify** توضیح می‌دهد.

---

## ۱. مسیرهای سرورلس (بدون وابستگی به میزبان)

فرم عمومی `/consultation` به‌صورت خودکار ابتدا مسیر Vercel و در صورت نبود آن مسیر Netlify را فراخوانی می‌کند:
- **Vercel:** `/api/submit-consultation` و `/api/submit-comment`
- **Netlify:** `/.netlify/functions/submit-consultation` و `/.netlify/functions/submit-comment`

---

## ۲. متغیرهای محیطی موردنیاز

| متغیر | محیط | توضیح |
| :--- | :--- | :--- |
| `PUBLIC_TURNSTILE_SITE_KEY` | عمومی (Build-time) | کلید عمومی سایت از Cloudflare Turnstile؛ در صورت تنظیم، ویجت تایید انسانی روی `/consultation` نمایش داده می‌شود. |
| `TURNSTILE_SECRET_KEY` | **فقط سرور** | کلید محرمانه Turnstile برای اعتبارسنجی سرورساید توکن پیش از ثبت در Supabase. |
| `REQUIRE_TURNSTILE` | **فقط سرور** | در محیط Production روی `true` قرار دهید تا در نبود `TURNSTILE_SECRET_KEY` سرور به‌صورت Fail-Closed رفتار کند. |
| `CONSULTATION_RATE_LIMIT_SALT` | **فقط سرور** | نمک اختصاصی برای هش یک‌طرفه HMAC-SHA256 نشانی IP (هیچ IP خامی در پایگاه‌داده ذخیره نمی‌شود). |
| `CONSULTATION_RATE_LIMIT_MAX` | **فقط سرور** | سقف مجاز ارسال از هر نشانی هش‌شده در بازه زمانی (پیش‌فرض: `5`). |
| `CONSULTATION_RATE_LIMIT_WINDOW_MINUTES` | **فقط سرور** | بازه زمانی محدودیت نرخ بر حسب دقیقه (پیش‌فرض: `15`). |
| `SUPABASE_SECRET_KEY` | **فقط سرور** | ثبت امن درخواست در جدول `consultation_requests` (دسترسی `anon` به این جدول به‌طور کامل مسدود است). |

---

## ۳. کنترل دسترسی در پنل مدیریت (`/admin`)

- **مدیر سامانه (`admin`):** مشاهده همه درخواست‌ها، فیلتر و جستجو، ارجاع به وکیل مسئول (`assigned_lawyer_id`)، تغییر وضعیت پیگیری (`new` → `reviewing` → `contacted` → `completed` → `archived`)، ثبت یادداشت داخلی محرمانه و حذف درخواست‌های هرزنامه.
- **وکیل (`lawyer`):** صرفاً مشاهده و ثبت یادداشت/تغییر وضعیت برای درخواست‌هایی که مدیر سامانه به او ارجاع داده است (اعمال‌شده در هر دو لایه رابط کاربری و RLS پایگاه‌داده).
- **سردبیر و بازبین (`editor` / `reviewer`):** عدم دسترسی کامل به درخواست‌های مشاوره (محافظت از حریم خصوصی موکلان).
- **دیدگاه‌ها (`comments`):** به‌صورت پیش‌فرض در `site_settings.comments_enabled = false` غیرفعال است؛ در صورت فعال‌سازی، تمامی دیدگاه‌ها در وضعیت `pending` ذخیره شده و صرفاً توسط `admin` قابل تایید یا رد هستند.
