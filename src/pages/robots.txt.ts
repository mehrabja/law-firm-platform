import type { APIRoute } from 'astro';
import { buildRobotsTxt, resolvePrelaunchMode } from '@/lib/config';
import { getSiteSettings } from '@/lib/repositories/publicContent';

export const prerender = true;

export const GET: APIRoute = async () => {
  const siteSettings = await getSiteSettings();
  const prelaunchMode = resolvePrelaunchMode() || siteSettings.prelaunchMode;
  return new Response(buildRobotsTxt({ prelaunchMode }), {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
    },
  });
};
