import type { APIRoute } from 'astro';
import { buildRobotsTxt } from '@/lib/config';

export const prerender = true;

export const GET: APIRoute = () => {
  return new Response(buildRobotsTxt(), {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
    },
  });
};
