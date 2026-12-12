import { handleSubmitConsultation } from '../src/lib/consultation/submitConsultationHandler.js';

/**
 * Vercel Serverless Function entrypoint (/api/submit-consultation).
 * Delegates to the shared handler so behavior is identical across hosts.
 *
 * GET is intentionally exposed as a safe diagnostic: it returns a JSON 405
 * from the shared handler, allowing operators to distinguish a deployed API
 * function from a static-site 404 without submitting or persisting any data.
 */
export async function GET(request: Request): Promise<Response> {
  return handleSubmitConsultation(request);
}

export async function POST(request: Request): Promise<Response> {
  return handleSubmitConsultation(request);
}

export async function OPTIONS(request: Request): Promise<Response> {
  return handleSubmitConsultation(request);
}
