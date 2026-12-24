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

## What Ani must do

1. **Make a free Cloudflare account** at <https://dash.cloudflare.com/sign-up>
   (email and password, then click the link in the email). No card is needed.
2. **Tell me in chat when the account is ready.** I then need the Cloudflare sign-in
   to use the account from here.
   - If the sign-in card in the thread offers Cloudflare, use it.
   - If it does not, make an API token in the Cloudflare dashboard (My Profile → API
     Tokens → Create Token → "Edit Cloudflare Workers" template, then add Account →
     D1 → Edit) and save it in Freebuff under Settings → Project settings → Secrets
     as `CLOUDFLARE_API_TOKEN`. Also save the Account ID (on the dashboard home or
     Workers page) as `CLOUDFLARE_ACCOUNT_ID`. Do not paste the token in chat.
3. **Optional:** if Ani has a domain name in Cloudflare, say which one. Otherwise the
   new address is `https://daily-rip.<account-name>.workers.dev`.
4. **Keep the Freebuff site** until the move is checked. Do not delete it.

## What I do after the account is connected

1. Create the D1 database `daily-rip-online` and save its id in `wrangler.jsonc`.
2. Deploy the Worker and set the `EXPORT_TOKEN` secret.
3. Retry the Freebuff Sites production deploy (this adds `/api/export` to the live
   site), download the live player data, load it into the new D1 database, and compare
   row counts.
4. Check on the new address: the game opens, sign-in, saved progress, rips, upgrades,
   evolve, friends, lobbies, two-player room and battle, and the Sushi/Freddie cards.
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
