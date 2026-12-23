// Freebuff Site worker for Daily Rip.
// - /api/* is the small online service (rooms in D1, permanent usernames in D1).
// - Everything else is the static web app (PWA) in app/.
import { handleOnline } from './js/online-core.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      return handleOnline(request, env.DB);
    }
    return env.ASSETS.fetch(request);
  },
};
