import { handleSubmitComment } from '../src/lib/consultation/submitCommentHandler.js';

/**
 * Vercel Serverless Function entrypoint (`/api/submit-comment`).
 * Optional moderated comment endpoint — disabled by default unless enabled in site_settings.
 */
export async function POST(request: Request): Promise<Response> {
  return handleSubmitComment(request);
}

export async function OPTIONS(request: Request): Promise<Response> {
  return handleSubmitComment(request);
}
