import { handleMuxWebhook } from '../src/lib/mux/webhookHandler.js';

/**
 * Vercel Serverless Function entrypoint (`/api/mux-webhook`).
 * Passes the unmodified Web Standard `Request` directly to `handleMuxWebhook`
 * so `Mux-Signature` is cryptographically verified against the exact raw body.
 */
export async function POST(request: Request): Promise<Response> {
  return handleMuxWebhook(request);
}
