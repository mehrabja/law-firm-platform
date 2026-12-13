import { handlePublishRequest } from '../src/lib/publish/publishHandler.js';

/**
 * Vercel Serverless Function entrypoint (`/api/publish-content`).
 * Delegates directly to the shared Web Standard publishing handler so behavior
 * is 100% identical between Vercel and Netlify deployments.
 */
export async function POST(request: Request): Promise<Response> {
  return handlePublishRequest(request);
}

export async function OPTIONS(request: Request): Promise<Response> {
  return handlePublishRequest(request);
}
