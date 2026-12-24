// Cloudflare Worker entry for Daily Rip on Ani's own Cloudflare account.
// - Static files (the web app, cards and pictures) come from the Worker's static
//   assets in app/ (wrangler.jsonc, binding ASSETS). Cloudflare serves them
//   without running this code.
// - /api/* is the small online service (accounts, saved progress, rooms,
//   friends, lobbies) in the D1 database (binding DB).
// - /api/export dumps the player tables for a move to another account. It needs
//   the secret EXPORT_TOKEN.
import { handleExportRequest, handleOnline } from '../app/js/online-core.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/export') {
      return handleExportRequest(request, env.DB, env.EXPORT_TOKEN);
    }
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      return handleOnline(request, env.DB);
    }
    return env.ASSETS.fetch(request);
  },
};
