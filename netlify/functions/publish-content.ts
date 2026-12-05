import { handlePublishRequest } from '../../src/lib/publish/publishHandler';

/**
 * Netlify Functions v2 entrypoint (`/.netlify/functions/publish-content`).
 * Delegates directly to the shared Web Standard publishing handler so behavior
 * is 100% identical between Netlify and Vercel deployments.
 */
export default async function handler(request: Request): Promise<Response> {
  return handlePublishRequest(request);
}
