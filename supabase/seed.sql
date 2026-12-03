-- =============================================================================
-- DEVELOPMENT & STAGING SEED ONLY — NEVER RUN IN PRODUCTION
-- Project: Persian Law Firm Platform (Phase 4)
--
-- Usage (local or staging Supabase project only):
--   psql "$DEV_SUPABASE_DB_URL" -f supabase/seed.sql
--
-- Safety Rules:
--   1. Every sample record carries `is_demo = true` so production queries can
--      strictly filter `WHERE is_demo = false`.
--   2. Contains ZERO real credentials, ZERO fabricated bar license numbers,
--      ZERO fabricated client testimonials, and ZERO fabricated case outcomes.
--   3. Keeps `site_settings.prelaunch_mode = true` and `comments_enabled = false`.
-- =============================================================================

BEGIN;

-- 1. Singleton Site Settings (Pre-Launch Safe Defaults)
INSERT INTO public.site_settings (
  id,
  brand_name_fa,
  brand_name_en,
  tagline_fa,
  legal_disclaimer_fa,
  primary_phone,
  primary_email,
  primary_address,
  office_hours,
  social_links,
  seo_defaults,
  prelaunch_mode,
  comments_enabled
)
VALUES (
  'default',
  'موسسه حقوقی میزان و عدالت',
  'Mizan & Edalat Legal Practice',
  'مشاوره تخصصی حقوقی، تنظیم قراردادها و نمایندگی در دعاوی پیچیده تجاری و ملکی',
  'اطلاعات منتشرشده در این وب‌سایت صرفاً جنبه آموزشی و اطلاع‌رسانی عمومی دارد و به منزله مشاوره حقوقی اختصاصی یا ایجاد رابطه وکیل و موکل نیست.',
  '۰۲۱-۰۰۰۰۰۰۰۰ (شماره نمایشی پیش‌انتشار)',
  'info@example-lawfirm.ir',
  'تهران — نشانی دفتر مرکزی پس از تکمیل اطلاعات واقعی جایگزین می‌شود',
  'شنبه تا چهارشنبه، ساعت ۹:۰۰ تا ۱۷:۳۰ (با تعیین وقت قبلی)',
  '{"linkedin": "", "instagram": ""}'::jsonb,
  '{"titleSuffix": " | موسسه حقوقی میزان و عدالت", "defaultLocale": "fa_IR"}'::jsonb,
  true,
  false
)
ON CONFLICT (id) DO NOTHING;

-- 2. Categories (Development Fixtures)
INSERT INTO public.categories (id, slug, name, description, scope, sort_order, is_demo)
VALUES
  ('10000000-0000-4000-8000-000000000001', 'corporate-and-contracts', 'حقوق شرکت‌ها و قراردادها', 'تحلیل‌های تخصصی قراردادهای تجاری و ساختار شرکت‌ها (داده نمایشی)', 'shared', 1, true),
  ('10000000-0000-4000-8000-000000000002', 'real-estate-law', 'حقوق املاک و اراضی', 'نکات کاربردی معاملات ملکی، پیش‌فروش و مشارکت در ساخت (داده نمایشی)', 'shared', 2, true),
  ('10000000-0000-4000-8000-000000000003', 'commercial-disputes', 'داوری و دعاوی تجاری', 'راهبردهای حل اختلاف تجاری و اسناد بازرگانی (داده نمایشی)', 'article', 3, true),
  ('10000000-0000-4000-8000-000000000004', 'firm-notes', 'یادداشت‌های تحلیلی و اخبار حقوقی', 'تغییرات مقررات و نکات کوتاه حقوقی (داده نمایشی)', 'blog', 4, true),
  ('10000000-0000-4000-8000-000000000005', 'video-guides', 'آموزش‌های ویدیویی حقوقی', 'راهنماهای ویدیویی ساختاریافته برای مدیران و موکلان (داده نمایشی)', 'video', 5, true)
ON CONFLICT (slug) DO NOTHING;

-- 3. Tags (Development Fixtures)
INSERT INTO public.tags (id, slug, name, is_demo)
VALUES
  ('20000000-0000-4000-8000-000000000001', 'commercial-contracts', 'قراردادهای تجاری', true),
  ('20000000-0000-4000-8000-000000000002', 'arbitration', 'داوری تجاری', true),
  ('20000000-0000-4000-8000-000000000003', 'real-estate', 'املاک و مستغلات', true),
  ('20000000-0000-4000-8000-000000000004', 'corporate-governance', 'حاکمیت شرکتی', true)
ON CONFLICT (slug) DO NOTHING;

-- 4. Practice Areas (Development Fixtures)
INSERT INTO public.practice_areas (
  id, slug, display_order, title, english_subtitle, summary, intro, editorial_layout,
  scope_of_services, matters_handled, firm_approach, key_deliverables,
  status, featured, is_demo, seo_title, seo_description, published_at
)
VALUES
  (
    '30000000-0000-4000-8000-000000000001',
    'corporate-and-commercial-law',
    1,
    'حقوق شرکت‌ها و تجارت',
    'Corporate & Commercial Law',
    'مشاوره ساختاریافته در تنظیم قراردادهای تجاری، توافق‌نامه سهامداران و حاکمیت شرکتی (داده نمایشی).',
    'این حوزه تخصصی بر کاهش ریسک‌های قراردادی و سامان‌دهی ساختار حقوقی کسب‌وکارها تمرکز دارد (متن نمایشی توسعه).',
    'split',
    '["تنظیم و بازبینی قراردادهای تجاری", "توافق‌نامه سهامداران و ساختار هیئت‌مدیره"]'::jsonb,
    '[{"title": "اختلافات شرکا و سهامداران", "description": "بررسی حقوقی تعهدات سهامداران و راهکارهای حل‌وفصل مسالمت‌آمیز یا قضایی."}]'::jsonb,
    '[{"step": "۰۱", "title": "ارزیابی اولیه اسناد", "detail": "بررسی دقیق مدارک شرکت و قراردادهای موجود پیش از هرگونه اقدام حقوقی."}]'::jsonb,
    '["گزارش ارزیابی ریسک قراردادی", "پیش‌نویس نهایی قرارداد با قابلیت اجرا"]'::jsonb,
    'published',
    true,
    true,
    'حقوق شرکت‌ها و تجارت (نمایشی)',
    'خدمات تخصصی حقوق شرکت‌ها و قراردادهای بازرگانی — داده نمایشی توسعه',
    timezone('utc', now())
  ),
  (
    '30000000-0000-4000-8000-000000000002',
    'real-estate-and-construction',
    2,
    'دعاوی ملکی و قراردادهای ساخت',
    'Real Estate & Construction',
    'بررسی اسناد مالکیت، قراردادهای مشارکت در ساخت و پیگیری دعاوی ملکی (داده نمایشی).',
    'حوزه املاک نیازمند تدقیق کامل در سوابق ثبتی و شروط قراردادی پیش از امضاست (متن نمایشی توسعه).',
    'monograph',
    '["تنظیم قرارداد مشارکت در ساخت", "دعاوی الزام به تنظیم سند رسمی و خلع ید"]'::jsonb,
    '[{"title": "اختلافات مشارکت در ساخت", "description": "تحلیل تعهدات سازنده و مالک، زمان‌بندی پروژه و خسارات تأخیر."}]'::jsonb,
    '[{"step": "۰۱", "title": "استعلام و تدقیق ثبتی", "detail": "بررسی سلسله ایادی، وضعیت ثبتی و تعارضات احتمالی ملک."}]'::jsonb,
    '["گزارش بررسی حقوقی ملک", "قرارداد اختصاصی مشارکت یا پیش‌فروش"]'::jsonb,
    'published',
    true,
    true,
    'دعاوی ملکی و قراردادهای ساخت (نمایشی)',
    'مشاوره و وکالت در امور ملکی و مشارکت در ساخت — داده نمایشی توسعه',
    timezone('utc', now())
  )
ON CONFLICT (slug) DO NOTHING;

-- 5. Demo Lawyer Profile (Unverified Demo Record)
INSERT INTO public.lawyers (
  id, slug, full_name, english_name, role_title, seniority_label,
  short_bio, full_bio, focus_areas, education, experience, memberships, languages,
  verified_credentials, status, featured, is_demo, seo_title, seo_description, published_at
)
VALUES (
  '40000000-0000-4000-8000-000000000001',
  'demo-senior-counsel',
  'وکیل نمونه (پروفایل نمایشی)',
  'Demo Senior Counsel',
  'وکیل پایه یک (نمایشی)',
  'پروفایل نمایشی محیط توسعه',
  'این پروفایل صرفاً جهت تست ساختار پایگاه داده و نمایش محیط توسعه ایجاد شده است.',
  '["پاراگراف اول معرفی نمایشی وکیل برای آزمایش رندر JSONB در محیط توسعه."]'::jsonb,
  '["حقوق شرکت‌ها", "قراردادهای تجاری"]'::jsonb,
  '[{"degree": "کارشناسی ارشد حقوق خصوصی (نمایشی)", "institution": "دانشگاه نمونه", "note": "داده نمایشی"}]'::jsonb,
  '[{"role": "مشاور حقوقی (نمایشی)", "period": "۱۴۰۰ تاکنون", "detail": "داده نمایشی محیط توسعه"}]'::jsonb,
  '["عضویت نمایشی جهت تست ساختار"]'::jsonb,
  '["فارسی", "انگلیسی"]'::jsonb,
  false,
  'published',
  true,
  true,
  'وکیل نمونه — پروفایل نمایشی',
  'پروفایل نمایشی برای تست محیط توسعه پایگاه داده',
  timezone('utc', now())
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.lawyer_practice_areas (lawyer_id, practice_area_id)
VALUES
  ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001'),
  ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002')
ON CONFLICT DO NOTHING;

-- 6. Sample Published + Draft Legal Articles (To verify RLS filtering in dev)
INSERT INTO public.legal_articles (
  id, slug, title, subtitle, excerpt, body_json, key_takeaways, legal_disclaimer,
  reading_minutes, author_lawyer_id, primary_category_id, status, featured, is_demo,
  seo_title, seo_description, published_at
)
VALUES
  (
    '50000000-0000-4000-8000-000000000001',
    'demo-shareholders-agreement-guide',
    'اصول کلیدی تنظیم توافق‌نامه سهامداران (مقاله نمایشی)',
    'چارچوب پیشنهادی برای پیشگیری از اختلافات شرکا در شرکت‌های سهامی خاص',
    'مقاله نمایشی برای آزمایش خواندن محتوای منتشرشده از پایگاه داده سوپابیس.',
    '{"type":"doc","content":[{"type":"heading","attrs":{"level":2},"content":[{"type":"text","text":"ضرورت تنظیم توافق‌نامه سهامداران"}]},{"type":"paragraph","content":[{"type":"text","text":"این متن صرفاً داده نمایشی محیط توسعه است و پیش از انتشار نهایی حذف خواهد شد."}]}]}'::jsonb,
    '["تعیین دقیق سازوکار خروج شریک و حق تقدم خرید سهام", "پیش‌بینی شرط داوری شفاف برای کاهش اطاله دادرسی"]'::jsonb,
    'این نوشتار صرفاً جنبه آموزشی دارد و جایگزین مشاوره حقوقی اختصاصی نیست.',
    8,
    '40000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    'published',
    true,
    true,
    'اصول تنظیم توافق‌نامه سهامداران (نمایشی)',
    'راهنمای نمایشی تنظیم توافق‌نامه سهامداران در محیط توسعه',
    timezone('utc', now())
  ),
  (
    '50000000-0000-4000-8000-000000000002',
    'demo-unpublished-draft-article',
    'پیش‌نویس داخلی — نباید در دسترسی عمومی نمایش داده شود',
    'تست جداسازی پیش‌نویس در RLS',
    'این رکورد در وضعیت draft قرار دارد و نقش anon نباید به آن دسترسی داشته باشد.',
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"محتوای پیش‌نویس محرمانه توسعه."}]}]}'::jsonb,
    '[]'::jsonb,
    '',
    5,
    '40000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    'draft',
    false,
    true,
    'پیش‌نویس تست',
    'پیش‌نویس تست',
    NULL
  )
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.article_tags (article_id, tag_id)
VALUES
  ('50000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001'),
  ('50000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000004')
ON CONFLICT DO NOTHING;

-- 7. Sample FAQ & Office (Development Fixtures)
INSERT INTO public.faqs (
  id, group_slug, group_title, question, answer, practice_area_id, sort_order, status, is_demo
)
VALUES (
  '60000000-0000-4000-8000-000000000001',
  'general',
  'پرسش‌های عمومی مشاوره',
  'چگونه می‌توانم برای مشاوره حقوقی وقت تعیین کنم؟ (نمونه)',
  'از طریق صفحه درخواست مشاوره، شرح کوتاه موضوع و راه ارتباطی خود را ثبت کنید تا پس از بررسی اولیه با شما تماس گرفته شود.',
  '30000000-0000-4000-8000-000000000001',
  1,
  'published',
  true
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.offices (
  id, slug, name, city, role_label, address, phone_display, email, hours,
  services_available, sort_order, status, is_demo, published_at
)
VALUES (
  '70000000-0000-4000-8000-000000000001',
  'tehran-main-office',
  'دفتر مرکزی تهران (نمایشی)',
  'تهران',
  'دفتر اصلی',
  'تهران — نشانی واقعی دفتر پیش از راه‌اندازی رسمی ثبت خواهد شد',
  '۰۲۱-۰۰۰۰۰۰۰۰',
  'office@example-lawfirm.ir',
  'شنبه تا چهارشنبه، ۹:۰۰ تا ۱۷:۳۰',
  '["مشاوره حضوری با وقت قبلی", "بررسی اسناد و قراردادها"]'::jsonb,
  1,
  'published',
  true,
  timezone('utc', now())
)
ON CONFLICT (slug) DO NOTHING;

COMMIT;
