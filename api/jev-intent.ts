/**
 * Serverless entry for the optional Jev integration (Vercel / Netlify style
 * Web-standard handler). Deploy only if you set TYPESAFE_API_KEY; the static
 * site works fully without it.
 */
import { createRateLimiter, handleJevRequest } from '../server/jev.ts';

const allow = createRateLimiter();

async function handle(request: Request): Promise<Response> {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'anon';
  let status = 429;
  let body: unknown = { error: 'Too many requests' };
  if (allow(ip)) {
    const payload = request.method === 'POST' ? await request.json().catch(() => null) : null;
    ({ status, body } = await handleJevRequest(request.method, payload, {
      apiKey: process.env.TYPESAFE_API_KEY,
      model: process.env.TYPESAFE_MODEL,
    }));
  }
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

export const GET = handle;
export const POST = handle;
export default handle;
