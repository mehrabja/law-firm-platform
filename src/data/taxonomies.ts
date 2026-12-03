import type { Category, Tag } from '@/types/content';

export const CATEGORIES: readonly Category[] = [
  {
    id: 'cat-corporate',
    slug: 'corporate-law',
    name: 'حقوق شرکت‌ها',
    description: 'حاکمیت شرکتی، ساختار سهامداری، ادغام و تملک و مسئولیت مدیران.',
    scope: 'shared',
  },
  {
    id: 'cat-contracts',
    slug: 'commercial-contracts',
    name: 'قراردادهای تجاری',
    description: 'تنظیم، مذاکره، مدیریت ریسک و تضمین اجرای قراردادهای بازرگانی.',
    scope: 'shared',
  },
  {
    id: 'cat-arbitration',
    slug: 'arbitration-disputes',
    name: 'داوری و حل اختلاف',
    description: 'داوری تجاری داخلی و بین‌المللی، شرط داوری و اجرای آرای داوری.',
    scope: 'shared',
  },
  {
    id: 'cat-real-estate',
    slug: 'real-estate-construction',
    name: 'املاک و ساخت‌وساز',
    description: 'مشارکت در ساخت، پیش‌فروش ساختمان، اسناد رسمی و اختلافات ملکی.',
    scope: 'shared',
  },
  {
    id: 'cat-ip-tech',
    slug: 'ip-technology',
    name: 'مالکیت فکری و فناوری',
    description: 'علائم تجاری، نرم‌افزار، داده‌های تجاری و قراردادهای استارتاپی.',
    scope: 'shared',
  },
  {
    id: 'cat-litigation',
    slug: 'civil-litigation',
    name: 'دعاوی حقوقی و رویه قضایی',
    description: 'تحلیل آرای وحدت رویه، ادله اثبات دعوا و استراتژی دادرسی مدنی.',
    scope: 'shared',
  },
  {
    id: 'cat-regulations',
    slug: 'regulatory-updates',
    name: 'تازه‌های مقرراتی',
    description: 'بررسی تغییرات قوانین، آیین‌نامه‌ها و الزامات انطباق حقوقی.',
    scope: 'blog',
  },
] as const;

export const TAGS: readonly Tag[] = [
  { id: 'tag-sha', slug: 'shareholders-agreement', name: 'توافق‌نامه سهامداران' },
  { id: 'tag-governance', slug: 'corporate-governance', name: 'حاکمیت شرکتی' },
  { id: 'tag-arbitration-clause', slug: 'arbitration-clause', name: 'شرط داوری' },
  { id: 'tag-risk', slug: 'contract-risk', name: 'مدیریت ریسک قراردادی' },
  { id: 'tag-construction', slug: 'joint-venture-construction', name: 'مشارکت در ساخت' },
  { id: 'tag-trademark', slug: 'trademark-protection', name: 'علامت تجاری' },
  { id: 'tag-damages', slug: 'contractual-damages', name: 'خسارت قراردادی' },
  { id: 'tag-board', slug: 'board-liability', name: 'مسئولیت هیئت‌مدیره' },
  { id: 'tag-startup', slug: 'startup-investment', name: 'سرمایه‌گذاری استارتاپی' },
  { id: 'tag-procedure', slug: 'civil-procedure', name: 'آیین دادرسی مدنی' },
] as const;
