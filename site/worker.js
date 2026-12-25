// Freebuff Site worker for Daily Rip (backup host).
// - /api/* is the small online service (accounts, saved progress, rooms,
//   friends, presence) in the D1 database.
// - There is no export or admin route here. Player data cannot be downloaded
//   from this Worker.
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
