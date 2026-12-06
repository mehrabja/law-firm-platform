import { handleSubmitComment } from '../../src/lib/consultation/submitCommentHandler';

/**
 * Netlify Functions v2 entrypoint (`/.netlify/functions/submit-comment`).
 * Optional moderated comment endpoint — disabled by default unless enabled in site_settings.
 */
export default async function handler(request: Request): Promise<Response> {
  return handleSubmitComment(request);
}
