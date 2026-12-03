// Cloudflare Worker for the map. Static files come from dist/; /api/* is answered by api.js from data the
// scheduled job stored in Workers KV (binding DATA), plus live tides and map layers. Any other path falls back
// to index.html (single-page-application mode in wrangler.jsonc).
// Only the default handler is exported: the Workers runtime treats other named exports as entrypoints.
import { handleApi } from './api.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) return handleApi(request, env);
    return env.ASSETS.fetch(request);
  },
};
