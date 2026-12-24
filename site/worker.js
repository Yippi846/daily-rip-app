// Freebuff Site worker for Daily Rip (backup host).
// - /api/* is the small online service (rooms in D1, permanent usernames in D1).
// - /api/export dumps the player tables (needs the secret EXPORT_TOKEN).
// - Everything else is the static web app (PWA) in app/.
import { handleExportRequest, handleOnline } from './js/online-core.js';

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
