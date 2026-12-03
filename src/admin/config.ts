import type { AppRole } from '@/types/supabase';
import type {
  AdminSectionGroupId,
  AdminSectionId,
  AdminSectionMeta,
} from './types';

export const ADMIN_BASE_PATH = '/admin';

export const ADMIN_SECTION_GROUPS: ReadonlyArray<{
  readonly id: AdminSectionGroupId;
  readonly labelFa: string;
}> = [
  { id: 'overview', labelFa: 'نمای کلی' },
  { id: 'editorial', labelFa: 'محتوا و دانش حقوقی' },
  { id: 'engagement', labelFa: 'ارتباط با موکلان' },
  { id: 'system', labelFa: 'ساختار و مدیریت سامانه' },
];

/**
 * Canonical 14 sidebar sections aligned with Phase 5 specification and
 * Phase 4.1 Migration 005 RLS boundaries.
 */
export const ADMIN_SECTIONS: readonly AdminSectionMeta[] = [
  {
    id: 'dashboard',
    labelFa: 'داشبورد',
    group: 'overview',
    icon: 'layout-dashboard',
    descriptionFa: 'خلاصه زنده وضعیت محتوای حقوقی، صف بازبینی و آخرین فعالیت‌های ثبت‌شده در پایگاه داده.',
    allowedRoles: ['admin', 'editor', 'lawyer', 'reviewer'],
    roadmapPhaseFa: 'فاز ۵ (فعال — داده زنده از Supabase)',
    roleNotes: {
      admin: 'دسترسی کامل به آمار تمام بخش‌ها و گزارش فعالیت‌های سامانه.',
      editor: 'مشاهده وضعیت محتوای تحریریه و صف بازبینی (بدون دسترسی به درخواست‌های مشاوره).',
      lawyer: 'مشاهده وضعیت نوشته‌های شخصی و درخواست‌های مشاوره ارجاع‌شده به شما.',
      reviewer: 'نمای بازبینی فقط‌خواندنی از محتوای آماده بررسی.',
    },
  },
  {
    id: 'articles',
    labelFa: 'مقالات حقوقی',
    group: 'editorial',
    icon: 'file-text',
    descriptionFa: 'مدیریت مقالات تخصصی، پیش‌نویس‌ها و جریان بررسی و انتشار محتوای حقوقی.',
    allowedRoles: ['admin', 'editor', 'lawyer', 'reviewer'],
    roadmapPhaseFa: 'ویرایشگر جامع Tiptap و عملیات CRUD در فاز ۶ اضافه می‌شود.',
    roleNotes: {
      admin: 'ایجاد، ویرایش، انتشار و بایگانی تمامی مقالات حقوقی.',
      editor: 'ایجاد و ویرایش پیش‌نویس و ارسال برای بازبینی؛ انتشار نهایی فقط بر عهده مدیر است.',
      lawyer: 'ایجاد و ویرایش پیش‌نویس مقالات متعلق به خود و ارسال برای بازبینی.',
      reviewer: 'دسترسی فقط‌خواندنی برای مطالعه و بازبینی مقالات ارسالی.',
    },
  },
  {
    id: 'blog',
    labelFa: 'وبلاگ',
    group: 'editorial',
    icon: 'newspaper',
    descriptionFa: 'یادداشت‌های کوتاه حقوقی، تحلیل‌های روز و راهنماهای کاربردی وبلاگ موسسه.',
    allowedRoles: ['admin', 'editor', 'lawyer', 'reviewer'],
    roadmapPhaseFa: 'ویرایشگر جامع وبلاگ و عملیات CRUD در فاز ۶ اضافه می‌شود.',
    roleNotes: {
      admin: 'مدیریت کامل، انتشار و بایگانی تمامی مطالب وبلاگ.',
      editor: 'تولید و ویرایش پیش‌نویس مطالب وبلاگ و ارسال به صف بازبینی.',
      lawyer: 'تولید و ویرایش پیش‌نویس یادداشت‌های شخصی و ارسال به صف بازبینی.',
      reviewer: 'مطالعه و بازبینی فقط‌خواندنی مطالب ارسالی وبلاگ.',
    },
  },
  {
    id: 'videos',
    labelFa: 'ویدئوهای آموزشی',
    group: 'editorial',
    icon: 'video',
    descriptionFa: 'مدیریت ویدئوهای آموزشی حقوقی، وضعیت پردازش پخش و پیوند با حوزه‌های تخصصی.',
    allowedRoles: ['admin', 'editor', 'lawyer', 'reviewer'],
    roadmapPhaseFa: 'بارگذاری مستقیم و جریان پخش Mux در فاز ۸ اضافه می‌شود.',
    roleNotes: {
      admin: 'مدیریت کامل، انتشار و بایگانی ویدئوهای آموزشی.',
      editor: 'تنظیم پیش‌نویس توضیحات ویدئوها و ارسال برای بازبینی.',
      lawyer: 'مدیریت پیش‌نویس ویدئوهای آموزشی ارائه‌شده توسط خود.',
      reviewer: 'مشاهده و بازبینی فقط‌خواندنی مشخصات ویدئوهای ارسالی.',
    },
  },
  {
    id: 'practice-areas',
    labelFa: 'حوزه‌های تخصصی',
    group: 'editorial',
    icon: 'scale',
    descriptionFa: 'ساختار دپارتمان‌ها و خدمات تخصصی موسسه، ترتیب نمایش و محتوای معرفی هر حوزه.',
    allowedRoles: ['admin', 'editor', 'lawyer', 'reviewer'],
    roadmapPhaseFa: 'فرم ویرایش ساختاریافته حوزه‌های تخصصی در فاز ۶ اضافه می‌شود.',
    roleNotes: {
      admin: 'مدیریت کامل، انتشار و تغییر ترتیب تمامی حوزه‌های تخصصی.',
      editor: 'ویرایش پیش‌نویس حوزه‌های تخصصی و ارسال برای تأیید مدیر.',
      lawyer: 'مشاهده فهرست حوزه‌های تخصصی ثبت‌شده در سامانه.',
      reviewer: 'بررسی فقط‌خواندنی محتوای حوزه‌های تخصصی در صف بازبینی.',
    },
  },
  {
    id: 'lawyers',
    labelFa: 'وکلا',
    group: 'editorial',
    icon: 'users',
    descriptionFa: 'پرونده معرفی وکلا و مشاوران حقوقی، سوابق تحصیلی، حوزه‌های تمرکز و اطلاعات عمومی.',
    allowedRoles: ['admin', 'editor', 'lawyer', 'reviewer'],
    roadmapPhaseFa: 'ویرایشگر پروفایل وکلا و پیوند تصویر پرتره در فاز ۶ اضافه می‌شود.',
    roleNotes: {
      admin: 'مدیریت کامل، تأیید اعتبار و انتشار پروفایل تمامی وکلا.',
      editor: 'آماده‌سازی پیش‌نویس معرفی وکلا و ارسال جهت تأیید مدیر.',
      lawyer: 'مشاهده و به‌روزرسانی پیش‌نویس اطلاعات پرونده شخصی خود.',
      reviewer: 'مطالعه و بازبینی فقط‌خواندنی پروفایل‌های ارسال‌شده.',
    },
  },
  {
    id: 'categories',
    labelFa: 'دسته‌بندی‌ها',
    group: 'editorial',
    icon: 'folder-tree',
    descriptionFa: 'طبقه‌بندی موضوعی مقالات حقوقی، مطالب وبلاگ و ویدئوهای آموزشی.',
    allowedRoles: ['admin', 'editor'],
    roadmapPhaseFa: 'مدیریت افزودن و ویرایش دسته‌بندی‌ها در فاز ۶ اضافه می‌شود.',
    roleNotes: {
      admin: 'ایجاد، ویرایش و حذف دسته‌بندی‌های موضوعی.',
      editor: 'ایجاد و ویرایش دسته‌بندی‌های محتوایی.',
    },
  },
  {
    id: 'tags',
    labelFa: 'برچسب‌ها',
    group: 'editorial',
    icon: 'tags',
    descriptionFa: 'کلیدواژه‌ها و برچسب‌های مشترک برای پیوند محتوای مرتبط در وب‌سایت.',
    allowedRoles: ['admin', 'editor'],
    roadmapPhaseFa: 'مدیریت برچسب‌ها و اتصال به محتوا در فاز ۶ اضافه می‌شود.',
    roleNotes: {
      admin: 'ایجاد، ویرایش و حذف برچسب‌ها.',
      editor: 'ایجاد و ویرایش برچسب‌های تحریریه.',
    },
  },
  {
    id: 'comments',
    labelFa: 'نظرات',
    group: 'engagement',
    icon: 'message-square',
    descriptionFa: 'صف بررسی دیدگاه‌های کاربران درباره مقالات، وبلاگ و ویدئوها پیش از نمایش عمومی.',
    allowedRoles: ['admin', 'editor', 'reviewer'],
    roadmapPhaseFa: 'ابزار تأیید، رد و مدیریت نظرات در فاز ۹ اضافه می‌شود.',
    roleNotes: {
      admin: 'مشاهده، تأیید، رد یا علامت‌گذاری دیدگاه‌ها.',
      editor: 'مشاهده وضعیت دیدگاه‌های ثبت‌شده (فقط‌خواندنی).',
      reviewer: 'بازبینی فقط‌خواندنی دیدگاه‌های در صف بررسی.',
    },
  },
  {
    id: 'consultations',
    labelFa: 'درخواست‌های مشاوره',
    group: 'engagement',
    icon: 'inbox',
    descriptionFa: 'پیگیری محرمانه درخواست‌های مشاوره حقوقی ثبت‌شده از فرم عمومی وب‌سایت.',
    allowedRoles: ['admin', 'lawyer'],
    roadmapPhaseFa: 'ارجاع درخواست‌ها، یادداشت داخلی و نقطه پایانی فرم در فاز ۹ اضافه می‌شود.',
    roleNotes: {
      admin: 'مشاهده، وضعیت‌دهی و ارجاع تمامی درخواست‌های مشاوره به وکلا.',
      lawyer: 'دسترسی محدود فقط به درخواست‌های مشاوره‌ای که به شما ارجاع داده شده است.',
    },
  },
  {
    id: 'pages',
    labelFa: 'صفحات سایت',
    group: 'system',
    icon: 'panels-top-left',
    descriptionFa: 'مدیریت بخش‌های اصلی صفحات ثابت وب‌سایت از جمله درباره موسسه، تماس و حریم خصوصی.',
    allowedRoles: ['admin', 'editor', 'reviewer'],
    roadmapPhaseFa: 'ویرایشگر بلوک‌های صفحه و متادیتای سئو در فاز ۶ اضافه می‌شود.',
    roleNotes: {
      admin: 'ویرایش، انتشار و بایگانی تمامی صفحات ثابت وب‌سایت.',
      editor: 'ویرایش پیش‌نویس صفحات و ارسال برای تأیید مدیر.',
      reviewer: 'بررسی فقط‌خواندنی پیش‌نویس صفحات ارسالی.',
    },
  },
  {
    id: 'media',
    labelFa: 'رسانه‌ها',
    group: 'system',
    icon: 'image',
    descriptionFa: 'فهرست تصاویر عمومی و اسناد خصوصی ذخیره‌شده در Supabase Storage با تفکیک سطح دسترسی.',
    allowedRoles: ['admin', 'editor', 'lawyer'],
    roadmapPhaseFa: 'بارگذاری فایل، مدیریت متن جایگزین و کتابخانه رسانه در فاز ۶ اضافه می‌شود.',
    roleNotes: {
      admin: 'مدیریت کامل رسانه‌های عمومی و اسناد خصوصی.',
      editor: 'مشاهده و بارگذاری در فضای رسانه‌های عمومی (بدون دسترسی به اسناد خصوصی).',
      lawyer: 'مشاهده رسانه‌های عمومی و مدیریت اسناد خصوصی متعلق به حساب کاربری خود.',
    },
  },
  {
    id: 'users',
    labelFa: 'کاربران',
    group: 'system',
    icon: 'shield-check',
    descriptionFa: 'مدیریت حساب‌های اعضای داخلی موسسه، نقش‌های دسترسی و وضعیت فعال بودن حساب‌ها.',
    allowedRoles: ['admin'],
    roadmapPhaseFa: 'دعوت کاربران و مدیریت نقش‌ها در فاز ۶ و توابع سروری اضافه می‌شود.',
    roleNotes: {
      admin: 'تنها نقش مجاز برای مشاهده و مدیریت حساب‌ها و نقش‌های داخلی.',
    },
  },
  {
    id: 'settings',
    labelFa: 'تنظیمات',
    group: 'system',
    icon: 'settings',
    descriptionFa: 'پیکربندی عمومی برند، اطلاعات تماس، وضعیت پیش‌راه‌اندازی و انتشار سایت عمومی.',
    allowedRoles: ['admin'],
    roadmapPhaseFa: 'ویرایش تنظیمات سایت و دکمه انتشار Netlify Build Hook در فازهای ۶ و ۷ اضافه می‌شود.',
    roleNotes: {
      admin: 'دسترسی انحصاری مدیر برای پیکربندی تنظیمات کلان سامانه.',
    },
  },
];

const SECTION_MAP: ReadonlyMap<AdminSectionId, AdminSectionMeta> = new Map(
  ADMIN_SECTIONS.map((section) => [section.id, section]),
);

export function getSectionMeta(sectionId: AdminSectionId): AdminSectionMeta {
  return SECTION_MAP.get(sectionId) ?? ADMIN_SECTIONS[0];
}

export function isValidAdminSectionId(value: string | null | undefined): value is AdminSectionId {
  if (!value) {
    return false;
  }
  return SECTION_MAP.has(value as AdminSectionId);
}

export function getVisibleSectionsForRole(role: AppRole): readonly AdminSectionMeta[] {
  return ADMIN_SECTIONS.filter((section) => section.allowedRoles.includes(role));
}

export function canRoleAccessSection(role: AppRole, sectionId: AdminSectionId): boolean {
  const meta = SECTION_MAP.get(sectionId);
  if (!meta) {
    return false;
  }
  return meta.allowedRoles.includes(role);
}

export function parseAdminSectionFromSearch(search: string): {
  readonly section: AdminSectionId;
  readonly isUnknown: boolean;
} {
  const params = new URLSearchParams(search);
  const raw = params.get('section');
  if (!raw) {
    return { section: 'dashboard', isUnknown: false };
  }
  if (isValidAdminSectionId(raw)) {
    return { section: raw, isUnknown: false };
  }
  return { section: 'dashboard', isUnknown: true };
}

export function buildAdminSectionUrl(sectionId: AdminSectionId): string {
  if (sectionId === 'dashboard') {
    return ADMIN_BASE_PATH;
  }
  return `${ADMIN_BASE_PATH}?section=${encodeURIComponent(sectionId)}`;
}

export function getRoleLabelFa(role: AppRole): string {
  switch (role) {
    case 'admin':
      return 'مدیر سامانه';
    case 'editor':
      return 'سردبیر محتوا';
    case 'lawyer':
      return 'وکیل و نویسنده';
    case 'reviewer':
      return 'بازبین محتوا';
  }
}

export function getRoleDescriptionFa(role: AppRole): string {
  switch (role) {
    case 'admin':
      return 'اختیار کامل مدیریت محتوا، انتشار نهایی، تنظیمات و کاربران';
    case 'editor':
      return 'تولید و ویرایش پیش‌نویس و ارسال برای بازبینی (انتشار نهایی با مدیر)';
    case 'lawyer':
      return 'مدیریت نوشته‌های شخصی و پیگیری مشاوره‌های ارجاع‌شده';
    case 'reviewer':
      return 'دسترسی فقط‌خواندنی برای بازبینی محتوای ارسالی پیش از انتشار';
  }
}

export function getPublicationStatusLabelFa(status: string): {
  readonly label: string;
  readonly tone: 'published' | 'review' | 'draft' | 'neutral';
} {
  switch (status) {
    case 'published':
    case 'approved':
    case 'completed':
      return { label: status === 'published' ? 'منتشرشده' : status === 'approved' ? 'تأییدشده' : 'تکمیل‌شده', tone: 'published' };
    case 'in_review':
    case 'pending':
    case 'reviewing':
    case 'new':
      return {
        label:
          status === 'in_review'
            ? 'در انتظار بازبینی'
            : status === 'pending'
              ? 'در انتظار تأیید'
              : status === 'new'
                ? 'جدید'
                : 'در حال بررسی',
        tone: 'review',
      };
    case 'draft':
    case 'contacted':
      return { label: status === 'draft' ? 'پیش‌نویس' : 'تماس گرفته شده', tone: 'draft' };
    case 'archived':
    case 'rejected':
    case 'spam':
      return {
        label: status === 'archived' ? 'بایگانی‌شده' : status === 'rejected' ? 'ردشده' : 'هرزنامه',
        tone: 'neutral',
      };
    default:
      return { label: status, tone: 'neutral' };
  }
}

export function getBreadcrumbItems(sectionId: AdminSectionId): ReadonlyArray<{
  readonly label: string;
  readonly sectionId: AdminSectionId | null;
}> {
  const current = getSectionMeta(sectionId);
  if (sectionId === 'dashboard') {
    return [
      { label: 'پنل مدیریت', sectionId: 'dashboard' },
      { label: 'داشبورد', sectionId: null },
    ];
  }
  return [
    { label: 'پنل مدیریت', sectionId: 'dashboard' },
    { label: current.labelFa, sectionId: null },
  ];
}
