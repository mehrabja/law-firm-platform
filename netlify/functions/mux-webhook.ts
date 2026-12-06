import { handleMuxWebhook } from '../../src/lib/mux/webhookHandler';

/**
 * Netlify Functions v2 entrypoint (`/.netlify/functions/mux-webhook`).
 * Passes the unmodified Web Standard `Request` directly to `handleMuxWebhook`
 * so `Mux-Signature` is cryptographically verified against the exact raw body.
 */
export default async function handler(request: Request): Promise<Response> {
  return handleMuxWebhook(request);
}
