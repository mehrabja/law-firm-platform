import { handleMuxCreateUpload } from '../src/lib/mux/createUploadHandler.js';

/**
 * Vercel Serverless Function entrypoint (`/api/mux-create-upload`).
 * Delegates directly to the shared Web Standard Mux direct-upload handler so
 * behavior is 100% identical between Vercel and Netlify deployments.
 */
export async function POST(request: Request): Promise<Response> {
  return handleMuxCreateUpload(request);
}

export async function OPTIONS(request: Request): Promise<Response> {
  return handleMuxCreateUpload(request);
}
