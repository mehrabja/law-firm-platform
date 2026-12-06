import { handleMuxCreateUpload } from '../../src/lib/mux/createUploadHandler';

/**
 * Netlify Functions v2 entrypoint (`/.netlify/functions/mux-create-upload`).
 * Delegates directly to the shared Web Standard Mux direct-upload handler so
 * behavior is 100% identical between Netlify and Vercel deployments.
 */
export default async function handler(request: Request): Promise<Response> {
  return handleMuxCreateUpload(request);
}
