import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { createRateLimiter, handleJevRequest, type JevConfig } from './jev.ts';

const ROUTE = '/api/jev-intent';
const MAX_BODY = 4096;

function readBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error('too large'));
        req.destroy();
      } else chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : null);
      } catch {
        resolve(null);
      }
    });
    req.on('error', reject);
  });
}

/**
 * Serves /api/jev-intent from `vite dev` and `vite preview`, so the optional
 * Jev integration works locally with TYPESAFE_API_KEY in `.env.local`.
 * Production hosts use api/jev-intent.ts instead.
 */
export function jevApiPlugin(config: JevConfig): Plugin {
  const allow = createRateLimiter();
  const middleware = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!req.url?.startsWith(ROUTE)) return next();
    const send = (status: number, body: unknown) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify(body));
    };
    if (!allow(req.socket.remoteAddress ?? 'local')) return send(429, { error: 'Too many requests' });
    try {
      const body = req.method === 'POST' ? await readBody(req) : null;
      const result = await handleJevRequest(req.method ?? 'GET', body, config);
      send(result.status, result.body);
    } catch {
      send(400, { error: 'Bad request' });
    }
  };
  return {
    name: 'nutriverse-jev-api',
    configureServer: (server) => void server.middlewares.use(middleware),
    configurePreviewServer: (server) => void server.middlewares.use(middleware),
  };
}
