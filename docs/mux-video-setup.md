# Mux Video Upload & Streaming Setup Guide (Vercel & Netlify)

این راهنما مراحل اتصال کامل زیرساخت ویدئوی **Mux** را برای هر دو میزبان **Vercel** و **Netlify** (بدون تغییر کد) توضیح می‌دهد.

---

## ۱. معماری و جریان امنیتی

1. **آپلود مستقیم مرورگر به Mux (Direct Upload):** فایل‌های ویدئویی هرگز از توابع سروری Vercel یا Netlify عبور نمی‌کنند (در نتیجه به محدودیت حجم ۴.۵ تا ۶ مگابایت Serverless برخورد نمی‌کنید).
2. **احراز هویت و کنترل دسترسی:** کاربر احراز هویت‌شده در `/admin` (نقش‌های فعال `admin`، `editor` یا `lawyer` برای ویدئوهای خودش) از مسیر `/api/mux-create-upload` (روی Vercel) یا `/.netlify/functions/mux-create-upload` (روی Netlify) یک نشانی آپلود یک‌بارمصرف دریافت می‌کند.
3. **وب‌هوک امضاشده و Idempotent:** پس از تکمیل آپلود و پردازش در Mux، رویدادها با امضای رمزنگاری‌شده `Mux-Signature` به `/api/mux-webhook` یا `/.netlify/functions/mux-webhook` ارسال، روی بدنه خام (`rawBody`) اعتبارسنجی و در جدول `educational_videos` ذخیره می‌شوند.
4. **پخش تنبل (Lazy-Loaded `<mux-player>`):** در صفحات عمومی `/videos/[slug]`، اسکریپت پخش‌کننده Mux تا زمان کلیک کاربر روی دکمه پخش بارگذاری نمی‌شود.

---

## ۲. متغیرهای محیطی موردنیاز روی سرور

متغیرهای زیر را در **Vercel → Project Settings → Environment Variables** یا **Netlify → Site configuration → Environment variables** تنظیم کنید (هرگز با پیشوند `PUBLIC_` نسازید):

| متغیر | کاربرد | منبع |
| :--- | :--- | :--- |
| `MUX_TOKEN_ID` | شناسه توکن دسترسی API | Mux Dashboard → Settings → Access Tokens (مجوز **Mux Video: Read & Write**) |
| `MUX_TOKEN_SECRET` | کلید محرمانه توکن API | هنگام ساخت Access Token نمایش داده می‌شود |
| `MUX_WEBHOOK_SECRET` | کلید امضای وب‌هوک (`Signing Secret`) | Mux Dashboard → Settings → Webhooks |
| `PUBLIC_SITE_URL` | نشانی دامنه اصلی سایت (برای محدودسازی `cors_origin` بدون `*`) | مثال: `https://yourdomain.ir` |
| `SUPABASE_SECRET_KEY` | به‌روزرسانی جدول `educational_videos` در وب‌هوک و ثبت `activity_logs` | Supabase Dashboard → Project Settings → API |

---

## ۳. تنظیم Webhook در پنل Mux

در **Mux Dashboard → Settings → Webhooks → Create new webhook**:

- **اگر روی Vercel مستقر کرده‌اید:**
  ```text
  https://<your-domain>/api/mux-webhook
  ```
- **اگر روی Netlify مستقر کرده‌اید:**
  ```text
  https://<your-domain>/.netlify/functions/mux-webhook
  ```

پس از ساخت وب‌هوک، مقدار **Signing Secret** را کپی کرده و در متغیر `MUX_WEBHOOK_SECRET` سرور قرار دهید.

رویدادهایی که به‌صورت خودکار پردازش می‌شوند:
- `video.upload.asset_created` ← ثبت `mux_asset_id` و تغییر وضعیت به `processing`
- `video.asset.ready` ← ثبت `mux_playback_id`، `duration_seconds`، `duration_display` و تغییر وضعیت به `ready`
- `video.asset.errored` / `video.upload.errored` / `video.upload.cancelled` ← تغییر وضعیت به `errored`

---

## ۴. انتشار ویدئو روی وب‌سایت عمومی

1. در پنل مدیریت (`/admin?section=videos`) ویدئوی جدید بسازید و فایل ویدئو را مستقیماً به Mux آپلود کنید.
2. منتظر بمانید وضعیت پردازش از «در حال پردازش» به **«آماده پخش»** تغییر کند (می‌توانید دکمه «استعلام وضعیت پردازش» را بزنید).
3. مدیر سامانه (`admin`) ویدئو را در وضعیت **منتشرشده** ذخیره می‌کند؛ در صورت تنظیم هوک بازسازی فاز ۷، سایت استاتیک Astro به‌طور خودکار بازسازی شده و صفحه `/videos/<slug>` با پخش‌کننده تطبیقی Mux منتشر می‌شود.
