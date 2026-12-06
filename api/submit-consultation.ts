import { handleSubmitConsultation } from '../src/lib/consultation/submitConsultationHandler';

/**
 * Vercel Serverless Function entrypoint (`/api/submit-consultation`).
 * Delegates directly to the shared Web Standard consultation handler so behavior
 * is 100% identical between Vercel and Netlify deployments.
 */
export async function POST(request: Request): Promise<Response> {
  return handleSubmitConsultation(request);
}

export async function OPTIONS(request: Request): Promise<Response> {
  return handleSubmitConsultation(request);
}
