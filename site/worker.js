// Static site worker for the Daily Rip web app (PWA).
// All files live in app/ and are served as static assets.
export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request);
  },
};
