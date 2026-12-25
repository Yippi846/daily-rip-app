# Daily Rip on Ani's Cloudflare account (plain-English checklist)

The game and the online service can run on a free Cloudflare account. This moves the
web app off Freebuff Sites, which has a shared limit of 10,000 requests a day. The
free Cloudflare plan gives 100,000 Worker requests a day, 100,000 D1 row writes a day,
5 million D1 row reads a day, 5 GB of D1 storage, and free static file requests. No
credit card and no R2 file storage are needed.

## What is already done

- A Cloudflare Worker version of the site is written: `site/cloudflare-worker.js`
  + `wrangler.jsonc`. It serves the game files from static assets and runs the same
  online service (accounts, sessions, saved progress, rips, rooms, friends, lobbies,
  Sushi/Freddie grants) on a D1 database.
- All 1,526 files in `app/` fit the 20,000-file static asset limit: 505 base card
  pictures, 500 stage 2 pictures, 500 stage 3 pictures, and 21 app files.
- The site code uses its own address for online play on any web address, so the game
  works on the new Cloudflare address without a new app build.
- An export route (`GET /api/export`, protected by the `EXPORT_TOKEN` secret) and two
  scripts are ready: `scripts/d1-export.mjs` downloads the live player data, and
  `scripts/d1-import.mjs` loads it into the new D1 database.
- The Worker was tested locally with Wrangler and a local D1 database: home page,
  card pictures, stage 3 pictures, health check, sign up, sign in, saved progress with
  a stage 3 card, friends, invites, public lobbies, a full two-player room and battle,
  sign out, export, and the SQL import.
- The Freebuff Sites production deploy stays as a backup. It will be retried after
  the daily limit resets (about 11:00 Melbourne time on 25 December).
- The old QA and test accounts (`QA1131a`, `QA1131b`, `QA1132`, `QA1133`, `qa_150_check`,
  and other `qa_*` or `test_*` names) were removed from the Cloudflare database, the
  Freebuff backup database and the backup preview database. Do not reuse QA or test
  names for real accounts.

## What Ani must do (phone, with GitHub)

Ani needs a free Cloudflare account (signed in with Google as
theebookstore22@gmail.com) and the GitHub repo `Yippi846/daily-rip-app`.
The deploy runs on GitHub Actions. Nothing is pasted in chat.

1. **Make a Cloudflare API token** on the phone:
   - Open <https://dash.cloudflare.com> and sign in.
   - Tap the account/profile icon → **API Tokens** → **Create Token**.
   - Pick the **Edit Cloudflare Workers** template.
   - Add one more permission: **Account** → **D1** → **Edit**.
   - Continue, create the token, and copy it. Keep it private.
2. **Find the Account ID:** open the Cloudflare dashboard home, or the
   **Workers & Pages** page. The Account ID is on the right side (a long list of
   letters and numbers). Copy it.
3. **Save two GitHub repository secrets** (not Freebuff secrets):
   - Open <https://github.com/Yippi846/daily-rip-app> and sign in.
   - Tap **Settings** → **Secrets and variables** → **Actions**.
   - Tap **New repository secret**. Name: `CLOUDFLARE_API_TOKEN`. Value: the token from step 1. Save.
   - Tap **New repository secret** again. Name: `CLOUDFLARE_ACCOUNT_ID`. Value: the Account ID from step 2. Save.
4. **Run the deploy:** open the **Actions** tab, tap **Deploy Cloudflare Worker**,
   then **Run workflow** (main branch). A push to `main` also starts it.
5. **Keep the Freebuff site** until the move is checked. Do not delete it.

If a secret is missing or wrong, the run stops and writes a plain note at the top of
that run's summary page (which secret is missing, or that Cloudflare refused the
token), so Ani knows what to fix.

## What the workflow does (`.github/workflows/cloudflare.yml`)

1. Fails with a clear message when `CLOUDFLARE_API_TOKEN` or
   `CLOUDFLARE_ACCOUNT_ID` is not set.
2. Checks the token with `wrangler whoami`. A bad token stops the run with a
   plain note.
3. Runs `scripts/cf-create-db.mjs`: finds the D1 database `daily-rip-online` with
   `wrangler d1 list`, or creates it with `wrangler d1 create`, then writes its id
   into `wrangler.jsonc` for the deploy.
4. Applies `scripts/schema.sql` to that database (`wrangler d1 execute --remote`).
   The tables are `CREATE TABLE IF NOT EXISTS`, so running again is safe.
5. Makes sure the account has a workers.dev subdomain. A new account has none yet.
   The workflow creates `daily-rip-<first letters of the Account ID>` with the
   Cloudflare API. If the token is not allowed to do that, the run stops and asks
   Ani to open **Workers & Pages** once in the Cloudflare dashboard, then run again.
6. Deploys the Worker (`wrangler deploy`).
7. Reads the `https://daily-rip.<subdomain>.workers.dev` address from the deploy
   log, checks the home page, `/api/health`, a card picture and `/version.json`,
   and writes the address and results into the run summary.

The `Publish release` workflow (`.github/workflows/release.yml`) is not changed.

## How we know it worked

The token itself is a secret, so it cannot be checked from outside. We confirm the
deploy in three ways:

1. The **Deploy Cloudflare Worker** run in the GitHub **Actions** tab turns green.
2. The run summary shows the new address and HTTP 200 for the home page, the
   online service health check and a card picture, plus version 1.14.0.
3. Opening the address on the phone loads the game, and the online tab works
   (create account, sign in, saved progress).

The work build from the Cloudflare deploy is empty (no players yet). The old
accounts and saves arrive with the data move below.

## What remains after the Cloudflare deploy works

1. Retry the Freebuff Sites production deploy after the daily limit resets (about
   11:00 Melbourne time on 25 December). This adds `/api/export` and version 1.14.0
   to the live site.
2. Set `EXPORT_TOKEN` on the Freebuff site, download the live player data with
   `scripts/d1-export.mjs`, and load it into the new Cloudflare D1 database with
   `scripts/d1-import.mjs --run`. Compare row counts.
3. Check on the new address: sign-in, saved progress, rips, upgrades, 3-copy
   evolve, friends, lobbies, two-player room and battle, and the Sushi/Freddie cards.
4. Update `ONLINE_SERVER` in `app/js/online.js` to the new address and publish a new
   release so Windows and Android use it. Keep the Freebuff site as backup.
5. Report the new address and what was checked.

## Limits and costs

| Item | Free plan |
| --- | --- |
| Worker requests | 100,000 a day |
| Static file requests | free (not counted as Worker requests) |
| D1 row writes | 100,000 a day |
| D1 row reads | 5 million a day |
| D1 storage | 5 GB |
| Files per Worker | 20,000 (Daily Rip has 1,526) |

No paid features are used. R2 storage (which asks for a card) is not used.
