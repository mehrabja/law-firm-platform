import { useCallback, useEffect, useState, type SyntheticEvent } from 'react';
import { Image as ImageIcon, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import type { TypedSupabaseClient } from '@/lib/supabase/client';
import type { Json } from '@/types/supabase';
import {
  DEFAULT_FOOTER_SECONDARY_LINKS,
  DEFAULT_HEADER_NAVIGATION,
} from '@/lib/navigation';
import { isSafeHref } from '@/lib/richText';
import { isSessionExpiredError, mapAuthErrorToPersian } from '../../authUtils';
import { jsonObjectRecord, logAdminActivity } from '../../cmsUtils';
import { notifyAdminPublishTrigger } from '../../publishClient';
import type { AdminUserProfile } from '../../types';
import {
  CmsFormSection,
  CmsPageHeader,
  HINT_CLASS,
  INPUT_CLASS,
  LABEL_CLASS,
} from './CmsPrimitives';
import { MediaPickerModal } from './MediaPickerModal';
import type { ToastTone } from './ToastRegion';

interface SiteSettingsManagerProps {
  readonly client: TypedSupabaseClient;
  readonly profile: AdminUserProfile;
  readonly onToast: (tone: ToastTone, title: string, detail?: string) => void;
  readonly onSessionExpired: () => Promise<void>;
  readonly onDataChanged?: () => void;
  readonly onBrandUpdated?: (brandNameFa: string) => void;
}

interface NavLinkItem {
  label: string;
  href: string;
}

interface SettingsFormState {
  id: string | null;
  brandNameFa: string;
  brandNameEn: string;
  taglineFa: string;
  legalDisclaimerFa: string;
  primaryPhone: string;
  primaryEmail: string;
  primaryAddress: string;
  officeHours: string;
  logoMediaId: string | null;
  logoUrl: string;
  defaultSeoTitle: string;
  defaultSeoDescription: string;
  footerSummaryFa: string;
  headerLinks: NavLinkItem[];
  footerLinks: NavLinkItem[];
  linkedinUrl: string;
  instagramUrl: string;
  telegramUrl: string;
  aparatUrl: string;
  prelaunchMode: boolean;
  commentsEnabled: boolean;
}

function createEmptySettingsForm(): SettingsFormState {
  return {
    id: null,
    brandNameFa: '',
    brandNameEn: '',
    taglineFa: '',
    legalDisclaimerFa: '',
    primaryPhone: '',
    primaryEmail: '',
    primaryAddress: '',
    officeHours: '',
    logoMediaId: null,
    logoUrl: '',
    defaultSeoTitle: '',
    defaultSeoDescription: '',
    footerSummaryFa: '',
    headerLinks: [],
    footerLinks: [],
    linkedinUrl: '',
    instagramUrl: '',
    telegramUrl: '',
    aparatUrl: '',
    prelaunchMode: true,
    commentsEnabled: false,
  };
}

function parseLinksArray(value: Json | undefined): NavLinkItem[] {
  if (!Array.isArray(value)) return [];
  const parsed: NavLinkItem[] = [];
  for (const entry of value) {
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      const rec = entry as Record<string, Json>;
      if (typeof rec.label === 'string' && typeof rec.href === 'string') {
        parsed.push({ label: rec.label, href: rec.href });
      }
    }
  }
  return parsed;
}

export function SiteSettingsManager({
  client,
  profile,
  onToast,
  onSessionExpired,
  onDataChanged,
  onBrandUpdated,
}: SiteSettingsManagerProps) {
  const [form, setForm] = useState<SettingsFormState>(() => createEmptySettingsForm());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);

  const isAdmin = profile.role === 'admin';

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: queryErr } = await client
        .from('site_settings')
        .select('*')
        .limit(1)
        .maybeSingle();

      if (queryErr) {
        if (isSessionExpiredError(queryErr)) {
          await onSessionExpired();
          return;
        }
        throw queryErr;
      }

      if (data) {
        const social = jsonObjectRecord(data.social_links);
        const nav = jsonObjectRecord(data.navigation_config);
        const seo = jsonObjectRecord(data.seo_defaults);

        setForm({
          id: data.id,
          brandNameFa: data.brand_name_fa,
          brandNameEn: data.brand_name_en,
          taglineFa: data.tagline_fa,
          legalDisclaimerFa: data.legal_disclaimer_fa,
          primaryPhone: data.primary_phone,
          primaryEmail: data.primary_email,
          primaryAddress: data.primary_address,
          officeHours: data.office_hours,
          logoMediaId: typeof seo.logoMediaId === 'string' ? seo.logoMediaId : null,
          logoUrl: typeof seo.logoUrl === 'string' ? seo.logoUrl : '',
          defaultSeoTitle: typeof seo.defaultTitle === 'string' ? seo.defaultTitle : '',
          defaultSeoDescription:
            typeof seo.defaultDescription === 'string' ? seo.defaultDescription : '',
          footerSummaryFa:
            typeof nav.footerSummaryFa === 'string' ? nav.footerSummaryFa : '',
          headerLinks: parseLinksArray(nav.headerLinks),
          footerLinks: parseLinksArray(nav.footerLinks),
          linkedinUrl: typeof social.linkedin === 'string' ? social.linkedin : '',
          instagramUrl: typeof social.instagram === 'string' ? social.instagram : '',
          telegramUrl: typeof social.telegram === 'string' ? social.telegram : '',
          aparatUrl: typeof social.aparat === 'string' ? social.aparat : '',
          prelaunchMode: data.prelaunch_mode,
          commentsEnabled: data.comments_enabled,
        });
      } else {
        setForm(createEmptySettingsForm());
      }
    } catch (err) {
      setError(mapAuthErrorToPersian(err));
    } finally {
      setLoading(false);
    }
  }, [client, onSessionExpired]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isAdmin) return;
    setError(null);

    if (form.brandNameFa.trim().length < 2) {
      setError('نام فارسی موسسه الزامی است.');
      return;
    }

    const emailTrimmed = form.primaryEmail.trim();
    if (emailTrimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
      setError('نشانی رایانامه رسمی معتبر نیست.');
      return;
    }

    const socialUrls = [
      form.linkedinUrl,
      form.instagramUrl,
      form.telegramUrl,
      form.aparatUrl,
    ].map((u) => u.trim());
    for (const url of socialUrls) {
      if (url && !isSafeHref(url)) {
        setError('نشانی یکی از شبکه‌های اجتماعی معتبر یا ایمن نیست (از https:// استفاده کنید).');
        return;
      }
    }

    const cleanHeaderLinks = form.headerLinks
      .filter((l) => l.label.trim() && l.href.trim())
      .map((l) => ({ label: l.label.trim(), href: l.href.trim() }));
    const cleanFooterLinks = form.footerLinks
      .filter((l) => l.label.trim() && l.href.trim())
      .map((l) => ({ label: l.label.trim(), href: l.href.trim() }));

    for (const link of [...cleanHeaderLinks, ...cleanFooterLinks]) {
      if (!isSafeHref(link.href)) {
        setError(`مسیر پیوند «${link.label}» معتبر نیست.`);
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        brand_name_fa: form.brandNameFa.trim(),
        brand_name_en: form.brandNameEn.trim(),
        tagline_fa: form.taglineFa.trim(),
        legal_disclaimer_fa: form.legalDisclaimerFa.trim(),
        primary_phone: form.primaryPhone.trim(),
        primary_email: emailTrimmed,
        primary_address: form.primaryAddress.trim(),
        office_hours: form.officeHours.trim(),
        social_links: {
          linkedin: form.linkedinUrl.trim(),
          instagram: form.instagramUrl.trim(),
          telegram: form.telegramUrl.trim(),
          aparat: form.aparatUrl.trim(),
        },
        navigation_config: {
          footerSummaryFa: form.footerSummaryFa.trim(),
          headerLinks: cleanHeaderLinks,
          footerLinks: cleanFooterLinks,
        },
        seo_defaults: {
          logoMediaId: form.logoMediaId,
          logoUrl: form.logoUrl.trim(),
          defaultTitle: form.defaultSeoTitle.trim(),
          defaultDescription: form.defaultSeoDescription.trim(),
        },
        prelaunch_mode: form.prelaunchMode,
        comments_enabled: form.commentsEnabled,
        updated_by: profile.id,
      };

      let settingsId = form.id;
      if (settingsId) {
        const { error: updateErr } = await client
          .from('site_settings')
          .update(payload)
          .eq('id', settingsId);
        if (updateErr) {
          if (isSessionExpiredError(updateErr)) {
            await onSessionExpired();
            return;
          }
          throw updateErr;
        }
      } else {
        const { data: inserted, error: insertErr } = await client
          .from('site_settings')
          .insert(payload)
          .select('id')
          .single();
        if (insertErr) {
          if (isSessionExpiredError(insertErr)) {
            await onSessionExpired();
            return;
          }
          throw insertErr;
        }
        settingsId = inserted.id;
      }

      await logAdminActivity(client, profile.id, 'update', 'site_settings', settingsId, {
        brandNameFa: payload.brand_name_fa,
      });

      setForm((prev) => ({ ...prev, id: settingsId }));
      onBrandUpdated?.(payload.brand_name_fa);
      onDataChanged?.();
      onToast('success', 'تنظیمات سایت با موفقیت ذخیره شد');
      void notifyAdminPublishTrigger({
        client,
        role: profile.role,
        targetStatus: 'rebuild_only',
        reason: 'به‌روزرسانی تنظیمات عمومی سایت',
        onToast,
      });
    } catch (err) {
      const msg = mapAuthErrorToPersian(err);
      setError(msg);
      onToast('error', 'ذخیره تنظیمات انجام نشد', msg);
    } finally {
      setSaving(false);
    }
  }

  function updateLinkList(
    key: 'headerLinks' | 'footerLinks',
    index: number,
    field: 'label' | 'href',
    value: string,
  ) {
    setForm((prev) => ({
      ...prev,
      [key]: prev[key].map((item, idx) =>
        idx === index ? { ...item, [field]: value } : item,
      ),
    }));
  }

  function addLinkItem(key: 'headerLinks' | 'footerLinks') {
    setForm((prev) => ({
      ...prev,
      [key]: [...prev[key], { label: '', href: '/' }],
    }));
  }

  function removeLinkItem(key: 'headerLinks' | 'footerLinks', index: number) {
    setForm((prev) => ({
      ...prev,
      [key]: prev[key].filter((_, idx) => idx !== index),
    }));
  }

  if (loading) {
    return (
      <div className="space-y-6" aria-hidden="true">
        <div className="border-b border-border pb-5">
          <div className="admin-skeleton h-7 w-48 rounded-[4px]" />
          <div className="admin-skeleton mt-2 h-4 w-80 rounded-[4px]" />
        </div>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="space-y-6 xl:col-span-8">
            <div className="admin-card-surface h-64 border border-border bg-surface p-5">
              <div className="admin-skeleton h-4 w-44 rounded-[4px]" />
              <div className="admin-skeleton mt-6 h-10 w-full rounded-[4px]" />
              <div className="admin-skeleton mt-4 h-20 w-full rounded-[4px]" />
            </div>
          </div>
          <div className="space-y-6 xl:col-span-4">
            <div className="admin-card-surface h-48 border border-border bg-surface p-5">
              <div className="admin-skeleton h-4 w-32 rounded-[4px]" />
              <div className="admin-skeleton mt-6 h-24 w-full rounded-[4px]" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
      <CmsPageHeader
        title="تنظیمات کلان سایت"
        description="مدیریت هویت برند، لوگو، اطلاعات تماس، شبکه‌های اجتماعی، منوها، پابرگ و متن سلب مسئولیت حقوقی."
        actions={
          isAdmin ? (
            <button
              type="submit"
              disabled={saving}
              className="btn-luxe inline-flex min-h-[42px] items-center gap-2 rounded-[var(--radius-sm)] bg-primary px-5 py-2 text-xs font-semibold text-ink-inverse shadow-subtle transition-colors hover:bg-primary-hover disabled:opacity-55"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>ذخیره تنظیمات سایت</span>
            </button>
          ) : undefined
        }
      />

      {error && (
        <div role="alert" className="rounded-[var(--radius-md)] border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900">
          {error}
        </div>
      )}

      {!error && form.id === null && (
        <div
          role="status"
          className="rounded-[var(--radius-md)] border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-6 text-amber-950"
        >
          تنظیمات عمومی سایت هنوز در پایگاه داده ثبت نشده است. تا زمان تکمیل و ذخیره این فرم، بخش‌های عمومی بدون نام برند یا اطلاعات تماس جعلی و به‌صورت پیکربندی‌نشده نمایش داده می‌شوند.
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-8">
          <CmsFormSection
            title="هویت برند و سلب مسئولیت حقوقی"
            description="نام رسمی موسسه، شعار و متن حقوقی نمایش‌داده‌شده در پابرگ و مقالات."
          >
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="set-brand-fa" className={LABEL_CLASS}>
                    نام فارسی موسسه *
                  </label>
                  <input
                    id="set-brand-fa"
                    type="text"
                    disabled={!isAdmin}
                    value={form.brandNameFa}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, brandNameFa: e.target.value }))
                    }
                    className={`mt-1.5 ${INPUT_CLASS}`}
                  />
                </div>
                <div>
                  <label htmlFor="set-brand-en" className={LABEL_CLASS}>
                    نام انگلیسی موسسه
                  </label>
                  <input
                    id="set-brand-en"
                    type="text"
                    dir="ltr"
                    disabled={!isAdmin}
                    value={form.brandNameEn}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, brandNameEn: e.target.value }))
                    }
                    className={`mt-1.5 text-left ${INPUT_CLASS}`}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="set-tagline" className={LABEL_CLASS}>
                  شعار و معرفی کوتاه (Tagline)
                </label>
                <input
                  id="set-tagline"
                  type="text"
                  disabled={!isAdmin}
                  value={form.taglineFa}
                  onChange={(e) => setForm((prev) => ({ ...prev, taglineFa: e.target.value }))}
                  className={`mt-1.5 ${INPUT_CLASS}`}
                />
              </div>

              <div>
                <label htmlFor="set-disclaimer" className={LABEL_CLASS}>
                  متن رسمی سلب مسئولیت حقوقی
                </label>
                <textarea
                  id="set-disclaimer"
                  rows={3}
                  disabled={!isAdmin}
                  value={form.legalDisclaimerFa}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, legalDisclaimerFa: e.target.value }))
                  }
                  className={`mt-1.5 ${INPUT_CLASS}`}
                />
              </div>
            </div>
          </CmsFormSection>

          <CmsFormSection
            title="اطلاعات تماس و دفتر مرکزی"
            description="تلفن، ایمیل، نشانی و ساعات پاسخ‌گویی برای نمایش در هدر، فوتر و صفحه تماس."
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="set-phone" className={LABEL_CLASS}>
                  تلفن اصلی دفتر
                </label>
                <input
                  id="set-phone"
                  type="text"
                  dir="ltr"
                  disabled={!isAdmin}
                  value={form.primaryPhone}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, primaryPhone: e.target.value }))
                  }
                  className={`mt-1.5 text-left ${INPUT_CLASS}`}
                />
              </div>
              <div>
                <label htmlFor="set-email" className={LABEL_CLASS}>
                  رایانامه رسمی
                </label>
                <input
                  id="set-email"
                  type="email"
                  dir="ltr"
                  disabled={!isAdmin}
                  value={form.primaryEmail}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, primaryEmail: e.target.value }))
                  }
                  className={`mt-1.5 text-left ${INPUT_CLASS}`}
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="set-address" className={LABEL_CLASS}>
                  نشانی دفتر مرکزی
                </label>
                <input
                  id="set-address"
                  type="text"
                  disabled={!isAdmin}
                  value={form.primaryAddress}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, primaryAddress: e.target.value }))
                  }
                  className={`mt-1.5 ${INPUT_CLASS}`}
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="set-hours" className={LABEL_CLASS}>
                  ساعات پاسخ‌گویی
                </label>
                <input
                  id="set-hours"
                  type="text"
                  disabled={!isAdmin}
                  value={form.officeHours}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, officeHours: e.target.value }))
                  }
                  className={`mt-1.5 ${INPUT_CLASS}`}
                />
              </div>
            </div>
          </CmsFormSection>

          <CmsFormSection
            title="منوی ناوبری و پابرگ (Footer)"
            description="پیوندهای منوی اصلی، متن معرفی پابرگ و پیوندهای سریع."
          >
            <div className="space-y-5">
              <div>
                <label htmlFor="set-footer-summary" className={LABEL_CLASS}>
                  متن معرفی کوتاه پابرگ
                </label>
                <textarea
                  id="set-footer-summary"
                  rows={2}
                  disabled={!isAdmin}
                  value={form.footerSummaryFa}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, footerSummaryFa: e.target.value }))
                  }
                  className={`mt-1.5 ${INPUT_CLASS}`}
                />
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className={LABEL_CLASS}>پیوندهای منوی اصلی (Header Navigation)</p>
                  <div className="flex items-center gap-3">
                    {isAdmin && form.headerLinks.length === 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            headerLinks: DEFAULT_HEADER_NAVIGATION.map((l) => ({
                              label: l.label,
                              href: l.href,
                            })),
                            footerLinks:
                              prev.footerLinks.length > 0
                                ? prev.footerLinks
                                : DEFAULT_FOOTER_SECONDARY_LINKS.map((l) => ({
                                    label: l.label,
                                    href: l.href,
                                  })),
                          }))
                        }
                        className="text-xs font-medium text-accent hover:underline"
                      >
                        درج ساختار مسیرهای پیش‌فرض
                      </button>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => addLinkItem('headerLinks')}
                        className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>افزودن پیوند</span>
                      </button>
                    )}
                  </div>
                </div>
                <div className="mt-2 space-y-2">
                  {form.headerLinks.map((link, idx) => (
                    <div key={`header-${idx}`} className="flex items-center gap-2">
                      <input
                        type="text"
                        disabled={!isAdmin}
                        value={link.label}
                        onChange={(e) =>
                          updateLinkList('headerLinks', idx, 'label', e.target.value)
                        }
                        placeholder="عنوان فارسی"
                        className={INPUT_CLASS}
                      />
                      <input
                        type="text"
                        dir="ltr"
                        disabled={!isAdmin}
                        value={link.href}
                        onChange={(e) =>
                          updateLinkList('headerLinks', idx, 'href', e.target.value)
                        }
                        placeholder="/practice-areas"
                        className={`text-left ${INPUT_CLASS}`}
                      />
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => removeLinkItem('headerLinks', idx)}
                          aria-label="حذف پیوند"
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-border text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <p className={LABEL_CLASS}>پیوندهای پابرگ (Footer Links)</p>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => addLinkItem('footerLinks')}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>افزودن پیوند</span>
                    </button>
                  )}
                </div>
                <div className="mt-2 space-y-2">
                  {form.footerLinks.map((link, idx) => (
                    <div key={`footer-${idx}`} className="flex items-center gap-2">
                      <input
                        type="text"
                        disabled={!isAdmin}
                        value={link.label}
                        onChange={(e) =>
                          updateLinkList('footerLinks', idx, 'label', e.target.value)
                        }
                        placeholder="عنوان فارسی"
                        className={INPUT_CLASS}
                      />
                      <input
                        type="text"
                        dir="ltr"
                        disabled={!isAdmin}
                        value={link.href}
                        onChange={(e) =>
                          updateLinkList('footerLinks', idx, 'href', e.target.value)
                        }
                        placeholder="/privacy-policy"
                        className={`text-left ${INPUT_CLASS}`}
                      />
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => removeLinkItem('footerLinks', idx)}
                          aria-label="حذف پیوند"
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-border text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </CmsFormSection>
        </div>

        <div className="space-y-6 xl:col-span-4">
          <CmsFormSection title="لوگوی رسمی موسسه">
            {form.logoUrl ? (
              <div className="space-y-3">
                <div className="flex items-center justify-center rounded-[var(--radius-sm)] border border-border bg-canvas p-6">
                  <img
                    src={form.logoUrl}
                    alt={form.brandNameFa}
                    className="max-h-20 max-w-full object-contain"
                  />
                </div>
                {isAdmin && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMediaPickerOpen(true)}
                      className="flex-1 rounded-[var(--radius-sm)] border border-border-strong px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-subtle"
                    >
                      تغییر لوگو
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({ ...prev, logoMediaId: null, logoUrl: '' }))
                      }
                      className="rounded-[var(--radius-sm)] border border-border px-3 py-1.5 text-xs text-red-800 hover:bg-red-50"
                    >
                      حذف
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                disabled={!isAdmin}
                onClick={() => setMediaPickerOpen(true)}
                className="flex w-full flex-col items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-dashed border-border-strong bg-canvas/40 py-7 text-xs text-ink-muted hover:border-primary hover:text-primary disabled:opacity-50"
              >
                <ImageIcon className="h-5 w-5" />
                <span>انتخاب یا بارگذاری تصویر لوگو</span>
              </button>
            )}
          </CmsFormSection>

          <CmsFormSection title="شبکه‌های اجتماعی رسمی">
            <div className="space-y-3">
              <div>
                <label htmlFor="set-linkedin" className={LABEL_CLASS}>
                  لینکدین (LinkedIn)
                </label>
                <input
                  id="set-linkedin"
                  type="url"
                  dir="ltr"
                  disabled={!isAdmin}
                  value={form.linkedinUrl}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, linkedinUrl: e.target.value }))
                  }
                  placeholder="https://linkedin.com/company/..."
                  className={`mt-1.5 text-left ${INPUT_CLASS}`}
                />
              </div>
              <div>
                <label htmlFor="set-instagram" className={LABEL_CLASS}>
                  اینستاگرام (Instagram)
                </label>
                <input
                  id="set-instagram"
                  type="url"
                  dir="ltr"
                  disabled={!isAdmin}
                  value={form.instagramUrl}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, instagramUrl: e.target.value }))
                  }
                  placeholder="https://instagram.com/..."
                  className={`mt-1.5 text-left ${INPUT_CLASS}`}
                />
              </div>
              <div>
                <label htmlFor="set-telegram" className={LABEL_CLASS}>
                  تلگرام (Telegram)
                </label>
                <input
                  id="set-telegram"
                  type="url"
                  dir="ltr"
                  disabled={!isAdmin}
                  value={form.telegramUrl}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, telegramUrl: e.target.value }))
                  }
                  placeholder="https://t.me/..."
                  className={`mt-1.5 text-left ${INPUT_CLASS}`}
                />
              </div>
              <div>
                <label htmlFor="set-aparat" className={LABEL_CLASS}>
                  آپارات (Aparat)
                </label>
                <input
                  id="set-aparat"
                  type="url"
                  dir="ltr"
                  disabled={!isAdmin}
                  value={form.aparatUrl}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, aparatUrl: e.target.value }))
                  }
                  placeholder="https://aparat.com/..."
                  className={`mt-1.5 text-left ${INPUT_CLASS}`}
                />
              </div>
            </div>
          </CmsFormSection>

          <CmsFormSection title="تنظیمات سئو پیش‌فرض و وضعیت سامانه">
            <div className="space-y-4">
              <div>
                <label htmlFor="set-seo-title" className={LABEL_CLASS}>
                  عنوان سئو پیش‌فرض
                </label>
                <input
                  id="set-seo-title"
                  type="text"
                  disabled={!isAdmin}
                  value={form.defaultSeoTitle}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, defaultSeoTitle: e.target.value }))
                  }
                  className={`mt-1.5 ${INPUT_CLASS}`}
                />
              </div>
              <div>
                <label htmlFor="set-seo-desc" className={LABEL_CLASS}>
                  توضیحات سئو پیش‌فرض
                </label>
                <textarea
                  id="set-seo-desc"
                  rows={2}
                  disabled={!isAdmin}
                  value={form.defaultSeoDescription}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, defaultSeoDescription: e.target.value }))
                  }
                  className={`mt-1.5 ${INPUT_CLASS}`}
                />
              </div>
              <div className="space-y-2.5 border-t border-border pt-3">
                <label className="flex items-start gap-2 text-xs text-ink">
                  <input
                    type="checkbox"
                    disabled={!isAdmin}
                    checked={form.commentsEnabled}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, commentsEnabled: e.target.checked }))
                    }
                    className="mt-0.5 h-4 w-4 accent-primary"
                  />
                  <span>فعال بودن ثبت دیدگاه کاربران زیر مقالات و مطالب وبلاگ</span>
                </label>
                <label className="flex items-start gap-2 text-xs text-ink">
                  <input
                    type="checkbox"
                    disabled={!isAdmin}
                    checked={form.prelaunchMode}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, prelaunchMode: e.target.checked }))
                    }
                    className="mt-0.5 h-4 w-4 accent-primary"
                  />
                  <span>
                    حالت پیش‌انتشار (Pre-launch Mode)
                    <span className={HINT_CLASS}>
                      مناسب دوره آماده‌سازی محتوا پیش از رونمایی رسمی وب‌سایت.
                    </span>
                  </span>
                </label>
              </div>
            </div>
          </CmsFormSection>
        </div>
      </div>

      <MediaPickerModal
        open={mediaPickerOpen}
        client={client}
        profile={profile}
        selectedMediaId={form.logoMediaId}
        onSelect={(picked) => {
          setForm((prev) => ({
            ...prev,
            logoMediaId: picked.id,
            logoUrl: picked.url,
          }));
        }}
        onClose={() => setMediaPickerOpen(false)}
      />
    </form>
  );
}
