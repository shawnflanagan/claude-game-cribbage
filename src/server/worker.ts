import { endpoint, randomKey } from '../shared/online';
import type { Database } from './database';
import { handleTable } from './table';

type Asset = { type: string; body: string; binary: boolean };
declare const __ASSETS__: Record<string, Asset>;

export const worker = {
  async fetch(request: Request, env: { DB: Database }): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path === endpoint) return handleTable(request, env.DB);
    const name = path === '/' ? '/index.html' : path;
    const file = __ASSETS__[name];
    if (!file || (request.method !== 'GET' && request.method !== 'HEAD'))
      return new Response('Not found', { status: 404 });
    // The hosting edge adds a script to HTML. A per-response nonce lets it
    // participate in the page policy without enabling arbitrary inline scripts.
    const nonce = name === '/index.html' ? randomKey() : null;
    const scriptPolicy = nonce
      ? "script-src 'self' 'nonce-" + nonce + "'; "
      : '';
    return new Response(
      request.method === 'HEAD'
        ? null
        : file.binary
          ? Uint8Array.from(atob(file.body), (c) => c.charCodeAt(0))
          : nonce
            ? file.body.replace('<script ', '<script nonce="' + nonce + '" ')
            : file.body,
      {
        headers: {
          'Content-Type': file.type,
          'Cache-Control': name.startsWith('/assets/')
            ? 'public, max-age=31536000, immutable'
            : 'no-cache',
          'Referrer-Policy': 'no-referrer',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy':
            scriptPolicy +
            "default-src 'self'; img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'",
        },
      },
    );
  },
};
