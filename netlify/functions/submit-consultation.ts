import { handleSubmitConsultation } from '../../src/lib/consultation/submitConsultationHandler';

/**
 * Netlify Functions v2 entrypoint (`/.netlify/functions/submit-consultation`).
 * Delegates directly to the shared Web Standard consultation handler so behavior
 * is 100% identical between Netlify and Vercel deployments.
 */
export default async function handler(request: Request): Promise<Response> {
  return handleSubmitConsultation(request);
}
