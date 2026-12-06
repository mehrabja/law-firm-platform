import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

function resolveSiteUrl() {
  const raw = process.env.PUBLIC_SITE_URL?.trim();
  if (raw) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return `${parsed.protocol}//${parsed.host}`;
      }
    } catch {
      // Fallback to default canonical placeholder until Phase 11 launch
    }
  }
  return 'https://example-lawfirm.ir';
}

export default defineConfig({
  site: resolveSiteUrl(),
  output: 'static',
  integrations: [
    react(),
    sitemap({
      filter: (page) => {
        try {
          const { pathname } = new URL(page);
          if (pathname === '/admin' || pathname.startsWith('/admin/')) return false;
          if (pathname === '/404' || pathname === '/404/') return false;
          return true;
        } catch {
          return !page.includes('/admin') && !page.endsWith('/404');
        }
      },
      i18n: {
        defaultLocale: 'fa',
        locales: {
          fa: 'fa-IR',
        },
      },
    }),
  ],
  devToolbar: {
    enabled: false,
  },
  server: {
    port: 3000,
    host: true,
  },
  vite: {
    plugins: [tailwindcss()],
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  },
});
