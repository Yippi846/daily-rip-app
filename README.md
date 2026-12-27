# Daily Rip 🎴

The Daily Rip card game as a standalone app for **Windows**, **iPhone/iPad** and **Android**.
No Discord account and no bot token. Players sign in with a username and a password before
playing. Single-player play runs on the device and works offline once signed in.
Online battles against a friend use one small online service (see "Online service" below).

Open one free pack of 3 creature cards every day (resets at 00:00 UTC), collect all 3080 creature cards,
then battle computer opponents (Easy / Normal / Hard) or a friend on the same device.
The four extra cards, **Freddie Mercury, Brian May, Roger Taylor and John Deacon** (the band
Queen, rarity Untouchable), belong only to the username `Freddie_Mercury` (see "The Untouchable
band cards" below).
Win a battle against the computer to get **25 coins** and **1 extra rip**.

This project is a port of the rules and the original 19 cards from the Discord bot
[Yippi846/daily-rip](https://github.com/Yippi846/daily-rip). The bot itself is not changed.

---

## What is in the app

- **Sign in** – the game opens on a sign-in screen. Nobody can play anything (rip, Rip all,
  collection, battles, online rooms) until they are signed in. Use a username (3–16 letters,
  numbers or `_`, no spaces) and a password (at least 6 characters).
  - **Create account** makes the account and signs in. **Sign in** uses the same username and
    password on any device. There is no email.
  - Each username belongs to one player for good, the same rule as before.
  - Passwords are stored on the online service only as salted PBKDF2-SHA256 hashes, never as
    plain text. The device keeps only the username and a session token, so the player stays
    signed in after reopening the app.
  - **Profile → Account → Sign out** signs out and returns to the sign-in screen. Sign out
    saves the newest progress to the account first.
  - **Progress is saved to the account:** every card owned (with duplicate counts and the four
    band cards), coins, extra rips, the daily rip count and reset day (`lastRipDay`), and the
    win/loss record and streaks. Signing in on another device or after a reinstall loads the
    account save. The Profile screen shows "Progress is saved to your account." or an offline
    note when a save is still waiting to sync.
  - **Offline play:** the device save is always written first. When the device is back online
    (or the app comes back to the screen), the save is merged into the account. Merging keeps
    every card from both sides (higher count per card), the later daily reset day, and the
    higher wins, losses and best streak. Coins and extra rips are tracked as earned and spent
    counters (`coinsEarned`, `coinsSpent`, `ripsEarned`, `ripsSpent`): for each wallet the
    higher earned total and the higher spent total win, and the balance is earned minus spent.
    So opening a rip, Rip all or spending coins is never undone by a save from before the
    spend, and earning on either side is kept. Old saves without counters count their balance
    as earned. Syncing the same save twice changes nothing.
  - **Old local saves:** when a player with an old saved username (or an old local save)
    signs in or creates an account, the local progress on that device is merged into the
    account instead of starting fresh.
  - **If a session ends or the player signs out offline:** unsynced progress stays on the
    device under that username and is uploaded at the next sign in with that name.
  - Signing in or creating an account needs internet. After that, the signed-in player can
    play offline.
  - **Existing players:** a username saved by an older version (for example from the Online
    tab) had no password. A name with no password cannot be signed in to or claimed by typing
    a new password, so nobody can take over an old name. The game shows the old name on the
    sign-in screen; create an account with a new name to keep the local progress.
  - The `Freddie_Mercury` account still gets the four Untouchable band cards when Ani creates
    it with a password (or signs in to it).
- **Story mode** – the **Battle** tab has a 20-chapter story campaign in four acts, climbing all eight Conclave tiers from Common to Divine. The world: the Rip is a tear in the world; Rips come through it and bind to a Ripper as cards; duplicate cards are echoes of the same life; the eight tiers are the eight broken ranks of the Conclave. Each chapter has 3 to 6 short dialogue scenes with a speaker name and small portrait card image, Next and Skip buttons, a boss fight and a line of lore at the finish. The player's best card is the hero; each boss uses one fixed normal card of its tier, and the four Queen band cards are never opponents. Rival Kestrel Dune fights three times and becomes an ally. Brann betrays the player. At Chapter 10 the mentor Seren Vail reveals she opened the Rip to bring her sister back and every pulled card was a life taken from somewhere else. The player chooses to keep the binder or let the lives go; the choice is saved on the account and changes the ending. A **Lore** tab holds the Codex: 24 entries about the Rip, the Conclave, the ranks, Kestrel, Seren, Brann and the bosses, unlocked as chapters are cleared. First-clear coins stay fair (10 to 100 coins). Chapters unlock in order and cleared chapters can be replayed for fun. After the last chapter a short ending opens free play: random computer battles with the usual 25 coins + 1 extra rip reward. Story progress and the binder choice are saved in the account `progress` row and merge across devices. Story and Codex screens use a flat black background and yellow `#FFD84D` buttons and fit a 320px phone with no sideways scroll. Checks are in `test/story.test.js`.
- **Daily rip** – one free pack of 3 cards per day. The first two cards use normal odds
  (Common 62%, Rare 25%, Epic 10%, Legendary 3%). The third card is never Common
  (Rare 55%, Epic 35%, Legendary 10%). Free daily rips never give the four new tiers.
  Duplicates add to the count (×2, ×3, …).
- **Daily quests** – the **Quests** tab shows three small quests each day for your account
  (rip 3 cards, win 1 battle against the computer, upgrade a card once, play 1 online battle,
  trade a card). The three quests turn around each day and are the same for every account.
  Each quest shows its progress and coin reward; a finished quest has a **Claim** button.
  Quests reset at 00:00 UTC, the same time as the free rip. A quest reward can be claimed
  once only. The server checks the target is reached and marks the quest claimed with one
  atomic update before it adds the coins.
- **Login streak** – the home screen shows a small **Day 4 streak** chip with a link to your
  quests. The streak counts the days in a row that you opened the game, saved on your
  account. You get 5 coins each day, 25 coins on day 7 (and every 7 days after), and 100
  coins on day 30 (and every 30 days after). Miss a day and the streak starts again at 1.
  Opening the app on a new UTC day claims the day once; two opens at once cannot both give
  the bonus.
- **Coin shop** – the **Shop** tab spends coins on card packs, card variants and extra rips.
  Packs give one normal card of that rarity or better: Common pack 40 coins (Common 70%,
  Rare 22%, Epic 7%, Legendary 1%), Rare pack 100 coins (Rare 75%, Epic 20%, Legendary 5%),
  Epic pack 220 coins (Epic 85%, Legendary 15%). The four new tiers come only from the
  new tier packs: **Mythic pack 500 coins** (Mythic 80%, Ancient 14%, Celestial 5%, Divine 1%),
  **Ancient pack 900 coins** (Ancient 82%, Celestial 14%, Divine 4%), **Celestial pack 1400
  coins** (Celestial 88%, Divine 12%), **Divine pack 2200 coins** (Divine 100%). The odds show under each pack. Duplicates
  add a copy. Special cards never come out of a pack. A **Gold border** costs 80 coins and a
  **Holo border** costs 150 coins for a normal card you own; a variant is only a border, so
  it never changes attack, health, level or stage, and it is not a tradable card. One extra
  rip costs 50 coins. All shop items are saved on the account in D1 (`shop_purchases`).
  The server checks the coins, refuses a replayed purchase id, needs an owned normal card
  for a variant, ignores variants sent by a device save, and uses a compare-and-set update
  so two buys cannot spend the same coins twice.
  Since 1.31.0 every pack also sells in bulk with buttons for 1, 5 and 10 packs in one row.
  1 pack costs the normal price, 5 packs cost 5% less and 10 packs cost 10% less. The total
  coin costs are Common 190 / 360, Rare 475 / 900, Epic 1045 / 1980, Mythic 2375 / 4500,
  Ancient 4275 / 8100, Celestial 6650 / 12600 and Divine 10450 / 19800. One purchase id
  covers the whole bulk buy. The server opens all packs once, charges the bulk total once,
  refuses a replay or double tap, and checks coins before saving. One summary screen shows
  coins spent, cards added, the best pull in a bigger card with the shiny effect, and the
  other cards grouped by rarity. Coin packs count as pulls for Sushi's 10-pull daily limit
  and use the same lock.
- **Leaderboard** – the **Ranks** tab shows three all-time boards: **Wins** (most battle wins, with W-L), **Cards** (unique normal cards out of 3080) and **Power** (attack + health of each card you own, with upgrades and evolutions). Each board shows the top 20 with rank, username and number. Your own row is highlighted, also when you are outside the top 20. Special cards (Sushi the Loser and the four band cards) never count in cards or power. Only signed-in players can read it, and the reply has no passwords, sessions, emails or saves. The server builds the numbers from the saved `progress` rows in D1 and caches them in memory for 30 seconds; it stores no second copy. Works on web, Windows and Android with the same account data.
- **Card binder** – the **Cards** tab is a binder of all 3080 normal cards. It shows a count at the top like `142 of 3080 owned`, a search box for card names, and filters for rarity, owned / not owned, stage (Base, Evolved 1, Evolved 2, Ascended) and Evolved / Not evolved. Each tile shows the card number (`#001` to `#3080`), name, rarity colour, copies (`×3`) and highest stage reached. Tapping a tile opens the usual card detail window. Special cards (Sushi the Loser and the four Queen cards) appear in the binder only when this player owns them, and never add to the 3080 ready count. The binder works from the saved state on the device: no new server calls and no save format change. Checks are in `test/binder.test.js`.
- **Achievements** – the **Profile** tab has 26 badges to earn and keep. Each badge shows an icon, a short name, a one-line description, locked or earned state, the date earned, and progress like `37 / 100 wins`. They cover wins (10, 50, 100, 500), 50 battles played, first rip, Rip all used, 7-day and 30-day streaks, first evolved card, stage 3 card, level 5 card, 2,500 coins earned, cards owned (50, 150, 300, all 3080), first trade, first online battle win, all 3 daily quests in one day, a Legendary pull, Mythic pull, Celestial pull, Divine pull, the first Ascended card, and a funny one for 100 losses. The server checks them on each account save and stores earned rows in the D1 `achievements` table, so each badge is granted once and a device save cannot mark it earned. Old saves still load; the save gains two small fields (`ripAllUsed` and `onlineWins`). Checks are in `test/achievements.test.js`.
- **Rip all** – when you have more than one rip (free rip plus extra rips), a **Rip all**
  button opens every rip you have right now. It uses the free rip first, then your extra
  rips, and never gives rips. One summary shows every card pulled (NEW or DUPLICATE, with
  ×count), and coins and extra rips before and after. The single rip flow is unchanged.
- **3080 normal creature cards** (830 Common, 800 Rare, 660 Epic, 370 Legendary, 140 Mythic,
  105 Ancient, 90 Celestial, 85 Divine). Cards #581 to #1080 are the 250 strongest Common and 250 strongest Rare cards: Common power 27-28 and Rare power 31-33, still below Epic (34-35). Cards #1081 to #1580 are the higher-tier cards added in 1.26.0 (250 Epic, 150 Legendary, 40 Mythic, 25 Ancient, 20 Celestial, 15 Divine), each inside its tier's power band. Cards #1581 to #3080 are the 1,500 cards added in 1.36.0 (400 Common, 400 Rare, 300 Epic, 160 Legendary, 80 Mythic, 60 Ancient, 50 Celestial, 50 Divine), each inside its tier's power band, with picture art,
  attack, health and one ability: heal, boost, shield, stun or drain. Since 1.6.0 every picture
  is painted card-style art (ink lines, soft watercolour shading, a small natural scene behind
  the creature).
- **The Untouchable band cards (Queen)** – four special cards with real photographs and the
  same holographic diamond border (a rainbow ring with a slow moving shine): **Freddie
  Mercury** (🎤), **Brian May** (🎸), **Roger Taylor** (🥁) and **John Deacon** (🎹). Each one
  has rarity **Untouchable** in gold, attack **3939**, health **3939** (shown as 3939
  everywhere, never rounded), and the ability **Untouchable**: takes no damage, and no attack
  or ability can stun, drain or stop them. Each one has two named moves, picked on every turn:
  - Freddie Mercury: **Death on Two Legs** (deals 3939 damage) and **Mr. Bad Guy** (next attack
    +500 damage, heals 500 HP).
  - Brian May: **All Dead, All Dead** (deals 4439 damage) and **Too Much Love Will Kill You**
    (next attack +400 damage, heals 700 HP).
  - Roger Taylor: **I'm in Love with My Car** (deals 4839 damage) and **We Will Rock You**
    (next attack +900 damage, heals 200 HP).
  - John Deacon: **You're My Best Friend** (next attack +300 damage, heals 1000 HP) and
    **I Want to Break Free** (deals 4239 damage).

  The band cards are unchanged. Since 1.12.2 the normal cards have higher health and
  attack, in clear rarity bands (attack + health): Common 22-24 (attack 4-6, health 16-20),
  Rare 29-30 (7-8, 21-23), Epic 34-35 (9-11, 24-26), Legendary 40-42 (11-13, 28-30).
  Since 1.22.0 the new tiers add a capped +6 power each: Mythic 46-48 (12-14 attack, 34-36
  health), Ancient 52-54 (13-15, 39-41), Celestial 58-60 (13-15, 44-46), Divine 64-66
  (14-15, 49-52). Attack is capped at 15 base (23 at stage 3), so every stage 3 card has at
  least 24 health, more than the highest stage 3 attack. A normal battle cannot end in one hit. Most normal battles last about 5 moves. The
  band cards never come from a rip, **Rip all**, a
  reward or a computer pick, and they are not in the normal card list. Only the username
  `Freddie_Mercury` gets them: the online service gives all four to that account once, when the
  name is claimed (or the next time the Online tab opens with that saved name). Other players
  never get them and cannot pick them in an online battle. When `Freddie_Mercury` plays a
  friend online, the friend sees the photo cards in the battle. If two Untouchable cards fight
  each other, nobody takes damage; a battle that reaches the 60-move limit ends as a draw (no
  reward, and it does not count as a loss).
- **Upgrades and evolution (3 stages)** – every normal card can be levelled up to Lv 5 with
  coins (Lv 1→2 costs 15/20/30/40/60/90/130/180 coins by rarity
  Common/Rare/Epic/Legendary/Mythic/Ancient/Celestial/Divine, ×10 to level 5;
  each level adds +1 attack and +1 health). Since 1.14.0 every normal card also has a
  **3-stage evolution chain**: stage 1 is the base card, stage 2 and stage 3 are evolved forms.
  Each step needs **3 copies plus coins**: stage 1→2 costs **80 / 120 / 200 / 300 / 450 / 700 /
  1000 / 1500 coins** and stage 2→3 costs **160 / 240 / 400 / 600 / 900 / 1400 / 2000 / 3000
  coins** (Common/Rare/Epic/Legendary/Mythic/Ancient/Celestial/Divine; stage 3 is double). 3 copies
  become 1 evolved card; the card keeps its level, ability and moves. Each stage adds **+4
  attack and +4 health**, so stage 2 is +4/+4 over the base card and stage 3 is +8/+8. Every
  evolved stage has a **fresh creature name** (not the base name with a suffix) and its own
  picture: 3080 stage 2 pictures in `app/images/evolved/` and 3080 stage 3 pictures in
  `app/images/evolved3/` (6,160 evolved pictures in total). Evolved cards show **★ Evolved**
  and their stage number (Stage 2 or Stage 3) in the collection, card detail and battles.
  Since 1.23.0 every normal card can also **Ascend** above Stage 3. Combine **3 copies of the
  same Stage 3 card** and coins into **1 Ascended card** (Stage 4); the 3 copies are used up.
  Ascend costs **200 / 300 / 400 / 600 / 1500 / 2200 / 3000 / 4500 coins**
  (Common/Rare/Epic/Legendary/Mythic/Ancient/Celestial/Divine). Base Ascended stats
  (attack/health, before level bonus) are Common 70/90, Rare 76/100, Epic 82/112,
  Legendary 90/126, Mythic 99/142, Ancient 108/160, Celestial 118/180, Divine 130/205;
  levels still add +1/+1. Each Ascended card has its own name (`Stage 3 name, Ascended`),
  its own picture in `app/images/ascended/` (the Stage 3 art with a warm gold/white aura,
  bright ring and sparkles) and a **✦ ASCENDED** marker. Old saves with evolved cards load
  as stage 2. The Untouchable band cards and the Sushi card cannot be upgraded, evolved or
  ascended. Stage 3 battles still last 3 to 9 turns. Ascended cards win fast, usually in
  2 hits. A normal hit cannot knock out a full-health card: it leaves 1 HP instead, so no
  battle ends on the first move (the special band cards keep their one-hit moves).
- **Collection** – all 3080 normal cards, owned and locked, with a card detail screen. The
  Untouchable band cards are shown in the collection only when you own them.
- **Battles** – Attack / Use ability (once per battle) / Pass. First card at 0 HP loses.
  Normal cards have at least 16 health, so a normal battle lasts at least 3 turns (most last
  about 5 turns).
  - **Vs Computer** – three difficulties. A win gives 25 coins and 1 extra rip. The result
    screen has **Battle again**, which starts a new battle right away with the same difficulty
    and the same card (no Battle again for online battles). Small buttons go back to the battle
    screen or home. On the battle screen, Start battle sits in a sticky bar above the cards.
  - **Pass & Play** – two players on one device with a hand-over screen. No rewards.
- **Online battles (friends, 3 vs 3 team fight)** – the **Online** tab uses the signed-in
  account name; your friend sees this name in a battle. The name `Freddie_Mercury` gives the
  four Untouchable band cards to that account. One player taps **Create a code** and sends the
  6-character code; the other taps **Join with a code**. Friend invites and open lobbies use the
  same flow. 3 vs 3 is the only online battle mode; there is no 1 vs 1 online option.
  - **Pick a team**: each player picks 3 of their own cards, in order. The chosen team shows in
    fight order, with ↑ and ↓ to reorder it and ✕ to remove a card. Tap **Confirm team** to lock
    it in. Both players must confirm before the fight starts. The last team is saved on the
    account (`profile.onlineTeam`) and is ready for the next online battle.
  - **How the fight works**: card 1 of each side starts. When a card is knocked out, the next
    card on that side comes in at full health. A card that survives keeps its remaining health
    (and whether its ability was used), so a big first win carries into the next fight. The side
    with cards left when the other side runs out wins. Moves use the same rules and Normal
    computer logic as a normal battle.
  - **Result**: the result screen shows the team score, the usual reward (25 coins and 1 extra
    rip on a win, once; nothing on a loss) and a **Team fight log** of which card beat which.
  - **Too few cards**: players with fewer than 3 cards see "You need 3 cards to fight online.
    Open rips to get more cards." and cannot confirm a team.
  - **Reconnect**: the open room is saved on the device (`daily-rip-app-online-room-v1`). After a
    reload or a dropped connection the game rejoins the same room with its room token, shows
    the locked team again, and plays the fight result when it is ready. While both players pick,
    the room stays open for reconnects.
  - Rooms expire after 10 minutes. If the service cannot be reached, the Online tab shows
    "Online play needs internet." and the rest of the game still works.
- **Profile** – name, coins, extra rips, battle record (wins, losses, win rate, best streak)
  and a reset button.
- **Local save** – collection, coins, extra rips, last rip day and battle record are saved on
  the device. No internet is needed.
- **Look** – flat dark theme, big touch targets, bottom navigation on phones and a side
  navigation rail on wide windows.

## Downloads (public links)

Every release is on GitHub Releases. These links always point at the newest release:

| Platform | Link | How to use |
| --- | --- | --- |
| Windows (10/11, 64-bit) | <https://github.com/Yippi846/daily-rip-app/releases/latest/download/DailyRip-Windows-x64.zip> | Unzip the whole folder, then open `DailyRip.exe`. |
| Android (7.0 and newer) | <https://github.com/Yippi846/daily-rip-app/releases/latest/download/DailyRip-Android.apk> | Open the link on the phone, tap the file, allow "install unknown apps". |
| iPhone / iPad (web app) | <https://daily-rip.daily-rip-5e3e69.workers.dev> | Open in Safari, tap **Share → Add to Home Screen**. Full screen, works offline. |
| iPhone / iPad (native) | `ios/` project | Build it in Xcode on a Mac (or a cloud Mac). See below. |
| Version file | <https://github.com/Yippi846/daily-rip-app/releases/latest/download/version.json> | Read by the app updater. |
| All releases | <https://github.com/Yippi846/daily-rip-app/releases> | Release notes and older files. |

A link for one exact version has the tag in it, for example
`https://github.com/Yippi846/daily-rip-app/releases/download/v1.1.0/DailyRip-Android.apk`.

> The Windows app is not code-signed yet. On first start Windows SmartScreen may say
> "Windows protected your PC". Click **More info → Run anyway**.
> The Android APK is signed with the Daily Rip release key (see below), not a Play Store key.

The built files are also in the `dist/` folder of the project (`DailyRip-Windows-x64.zip`,
`DailyRip-Android.apk`, `version.json`). They are not stored in git because of their size.

## Web app (PWA) for iPhone and any phone

The same `app/` game is hosted on Ani's own Cloudflare account as a Worker with static
assets and D1 at <https://daily-rip.daily-rip-5e3e69.workers.dev> (`wrangler.jsonc`,
`site/cloudflare-worker.js`); see "Cloudflare Worker" below and `CLOUDFLARE.md`.
An older copy stays on Freebuff Sites at <https://daily-rip-ivlhbq.freebuff.site>
(backup, files from `app/` served by `site/worker.js`, manifest in `deploy.json`).

- **Add to Home Screen:** open the link in Safari on iPhone, tap **Share → Add to Home Screen**.
  The icon, name and full-screen mode come from `app/manifest.webmanifest` and the iOS meta tags
  in `app/index.html`.
- **Offline:** `app/sw.js` caches the files. It tries the network first on every load, so a
  reload or reopen gets a new version by itself. The cache is only used when offline.
- **Updates on the web:** the Profile screen says the web version updates by itself (reload or
  reopen the page) and has no download or install button. Windows and Android keep their own
  updater.
  - **Saves:** the working save and the sign-in session are stored in the browser's local
    storage for this site, so a reload keeps the player signed in and offline play works. A
    copy is synced to the player's account on the online service and loaded on any device.

## Online service

- **Where it runs:** in two places with the same code and the same D1 tables:
  - **Cloudflare Worker (own account, main):** `wrangler.jsonc` + `site/cloudflare-worker.js`
    with static assets from `app/` (binding `ASSETS`) and D1 database `daily-rip-online`
    (binding `DB`). Address: `https://daily-rip.daily-rip-5e3e69.workers.dev`.
    Cloudflare serves the static files without running the Worker, so pictures and pages are
    free of the daily Worker request limit. The free plan gives 100,000 Worker requests a day
    and 100,000 D1 row writes a day. No R2 storage is needed: all 12,356 files in `app/`
    (3,086 base card pictures, 3,080 Stage 2, 3,080 Stage 3 and 3,080 Ascended pictures) fit under the
    20,000-file static asset limit.
  - **Freebuff Site (backup):** <https://daily-rip-ivlhbq.freebuff.site/api/*>, code in
    `site/worker.js` (routing) and `app/js/online-core.js` (usernames, rooms, battle result,
    rewards), D1 database `DB` (preview and production each have their own database).
  The request handlers in `app/js/online-core.js` also run under Node with the in-memory store,
  which is how the tests check them.
- **What it stores:** `usernames` is the permanent list of every claimed username. Names are
  compared without capital letters and without spaces at the ends, so a taken name is refused
  every time. `rooms` holds short-lived battle rooms (code, player tokens, picks, battle result,
  rewarded flag). A room expires 10 minutes after it is made; old rows are cleaned up later.
  `credentials` holds each account's salted PBKDF2-SHA256 password hash (100,000 rounds, a new
  random salt per account; the plain password is never stored or sent back). `sessions` holds
  SHA-256 hashes of the sign-in session tokens. Session tokens are 32 random bytes (64 hex
  characters) and expire after 180 days or at sign out. `signin_attempts` holds the sign-in
  failure counters: 10 wrong passwords on one account, or 30 wrong passwords from one address,
  lock sign-in for 15 minutes (`too_many_attempts`, HTTP 429).
  `progress` holds each account's saved progress as JSON (`name_key`, `data`, `updated_at`):
  collection, coins and extra rips (with `coinsEarned`, `coinsSpent`, `ripsEarned` and
  `ripsSpent` counters), `lastRipDay`, and the battle record. The four band cards are
  added to the `Freddie_Mercury` save by the service and removed from every other account's
  save. `gifts` holds card gifts sent to friends: `id`, sender and receiver name keys,
  card id, stage, UTC day and time. Unique keys allow one gift per sender per day and one
  copy of the same card per receiver per day. `trade_offers` holds open card trade offers between friends: `id`, both players'
  name keys, the card given and the card wanted (with their evolved stage), `created_at`
  and `expires_at` (24 hours after the offer). Expired offers are deleted.
  `daily_quests` holds each account's quest progress for a UTC day (`name_key`, `day`,
  `quest_id`, `progress`, `claimed`); old days are kept but never shown again. `login_streaks`
  holds each account's streak (`name_key`, `streak`, `last_day`, `updated_at`).
- **Progress routes:** `GET /api/progress?token=..` returns `{ ok, name, progress, updatedAt }`;
  `POST /api/progress` `{ token, progress }` cleans the save, merges it with the account save
  and returns the merged `{ ok, name, progress, updatedAt }`. `{ token, progress, reset: true }`
  replaces the account save (used by Reset all progress). A bad token gives `bad_session`
  (HTTP 401). Merging keeps every card from both sides, the higher earned and spent totals of
  each wallet (so a spend is never undone), the later reset day and the best battle record.
- **Trade routes:** `GET /api/trades?token=..` returns `{ ok, incoming, outgoing }`; each
  offer shows both usernames and both cards (`giveCard`, `giveStage`, `giveName`, `wantCard`,
  `wantStage`, `wantName`, `expiresAt`). `GET /api/trades/friend?token=..&name=..` returns a
  friend's owned cards (id, quantity, stage, tradable) for a friend only.
  `POST /api/trades` `{ token, name, giveCard, wantCard }` sends an offer. The server checks
  that the two players are friends, that the giver owns the card and the friend owns the
  wanted card, and that both cards are normal cards (Sushi the Loser and the four band
  cards give `card_not_tradable`). `POST /api/trades/accept` `{ token, id }` swaps one copy
  each way in both account saves (evolved stage and level move with the card, copies stay
  right, no coins move). Only the receiver can accept or decline (`decline` route); only the
  sender can cancel (`cancel` route). An offer is claimed with one atomic delete, so it can
  never be accepted twice. If a card is no longer there (traded away or the friend was
  removed), the offer cancels itself with `trade_unavailable` or `not_friends`. A trade
  time stamp per card keeps a stale save from another device from bringing a traded card
  back. Checks are in `test/trade.test.js`.
- **Gift routes:** `GET /api/gifts?token=..` returns `{ ok, received, sent }` gift history with names, cards and times. `POST /api/gifts` `{ token, name, cardId, giftId }` sends one card to a friend right away: one copy leaves the sender, one copy joins the receiver, and evolved stage and level move with the card. Only friends can get gifts; Sushi the Loser and the four band cards give `card_not_giftable`; a second gift from the same sender on the same UTC day gives `gift_limit`; the same card to the same receiver on the same day gives `gift_card_today`; a repeated `giftId` gives `gift_used`. The `gifts` row is claimed first with its id and two unique keys, so a repeated request never sends twice. A gift time stamp per card stops a stale save from undoing a gift. Checks are in `test/gifts.test.js`.
- **Leaderboard route:** `GET /api/leaderboard?token=..` needs a valid signed-in session (a missing or bad token gives `bad_session`, HTTP 401). It returns `{ ok, totalCards: 3080, size: 20, boards: [{ id, top, me }] }`. Each board row has only `rank`, `name`, `wins`, `losses`, `cards`, `power` and `me`; private fields and internal name keys are never sent. Numbers are computed from the saved `progress` data in D1 (`usernames` joined with `progress`), never from a second copy. The result is cached in memory for 30 seconds per Worker isolate. Checks are in `test/leaderboard.test.js`.
- **Daily routes:** `GET /api/daily?token=..` returns `{ ok, day, quests, streak }` (today's
  three quests with progress, done and claimed flags, and the streak count).
  `POST /api/daily/visit` `{ token }` moves the login streak on once per UTC day, gives the
  day's coin bonus (5 coins, 25 on day 7, 100 on day 30) and returns the daily state with
  `bonus` and the updated `progress`. `POST /api/daily/event` `{ token, event, count }` adds
  progress to today's quest for that event (capped at the target). `POST /api/daily/claim`
  `{ token, questId }` refuses a quest that is not done (`quest_not_done`) or already claimed
  (`quest_already_claimed`), claims it with one atomic update and adds the reward coins once.
  Accepting a trade also adds trade quest progress for both players. Checks are in
  `test/daily.test.js`.
- **Account routes:** `POST /api/account/signup` `{ name, password }` creates the account and
  returns `{ ok, name, token, granted? }`; `POST /api/account/signin` `{ name, password }` signs
  in on any device; `GET /api/account?token=..` checks a saved session; `POST /api/account/signout`
  `{ token }` ends that session. A wrong password and an unknown or passwordless name all give
  the same `bad_credentials` reply (HTTP 401), so sign-in does not show if a username exists.
  A name that already has a username row gives `account_exists` on sign up (HTTP 409).
- **Old usernames without a password:** a name claimed before accounts existed (a `usernames` row
  with no `credentials` row) cannot be signed in to or claimed. Nobody can set a password on it
  by signing in or signing up. `POST /api/username` stays for older app versions; the 1.12.0
  app does not call it.
- **Test names removed:** the old QA and test accounts (`QA1131a`, `QA1131b`, `QA1132`,
  `QA1133`, `qa_150_check`, and other `qa_*` or `test_*` names) were removed from the Cloudflare
  database, the Freebuff backup database and the backup preview database. Do not use QA or
  test names for real accounts, and do not create test accounts on the live or backup
  database. Use only a separate test database (the preview environment), and remove the test
  accounts after a check.
- **No export route on either site:** both the Cloudflare Worker (`site/cloudflare-worker.js`)
  and the Freebuff backup Worker (`site/worker.js`) have no `/api/export` or admin route.
  `/api/export` answers 404 on both sites.
- **Freddie_Mercury card rule:** claiming the username `Freddie_Mercury` returns
  `granted: ["freddie-mercury", "brian-may", "roger-taylor", "john-deacon"]` once.
  `GET /api/grant?name=..` returns these four cards only for that username (an empty list for
  every other name), and creating or signing in to the `Freddie_Mercury` account with a password
  returns `granted` with the four cards. A device that saved the name before 1.10.0 still gets
  all four cards.
  `POST /api/rooms/pick` with `{ code, token, cardIds: [a, b, c] }` confirms a 3-card team and
  refuses any of the four band cards for any other username (`bad_card`); it also refuses a
  team that is not 3 different owned cards (`bad_team` / `bad_card`) and players with fewer
  than 3 cards (`need_three_cards`).
  Usernames are unique and permanent, so only one account can ever have the cards.
- **Address in the apps:** `ONLINE_SERVER` in `app/js/online.js`
  (`https://daily-rip.daily-rip-5e3e69.workers.dev`). The web app calls its own origin on any site
  host (Cloudflare Worker, Freebuff site or a custom domain, see `onlineBase()`); the
  installed Windows, Android and iPhone apps use the full `ONLINE_SERVER` address (CORS is
  open on /api/*). 1.14.2 and newer builds use the Cloudflare address, the same database as
  the web app. Older builds use the Freebuff address, which stays up as the backup.
- **If it is down or the device has no internet:** the game still opens and single-player play,
  **Rip all**, collection, battles and offline play keep working. The Online tab shows
  "Online play needs internet." and a **Try again** button.
- **Restart / redeploy (Freebuff backup):** deploy this project's site again with `deploy.json` (Freebuff site ID
  `6ed08dbc-7105-403d-922f-4cabb9b35a66`). `deploy.json` lists the worker modules:
  `site/worker.js`, `app/js/online-core.js`, `app/js/game.js`, `app/js/cards.js`, `app/js/ai.js`,
  plus the static assets in `app/`. Keep the D1 binding `DB` attached (Freebuff Sites storage
  "d1", name `DB`; it was added on 2026-12-23). Deploy the preview first, then production. No
  separate server process or install step is needed. Usernames live in D1, so a redeploy does
  not lose them. Run `npm test` to check the online logic without a server.
- **Move to the Cloudflare account:** see "Cloudflare Worker" below and `CLOUDFLARE.md`.

## Cloudflare Worker (Ani's own Cloudflare account)

- **Config:** `wrangler.jsonc` at the repo root. Worker `daily-rip`, entry
  `site/cloudflare-worker.js`, static assets folder `app/` (binding `ASSETS`), D1 database
  `daily-rip-online` (binding `DB`), `compatibility_date` 2026-12-22.
- **Commands:** `npm run cf:dev` (local Wrangler dev with a local D1, port 8787),
  `npm run cf:create-db` (creates the D1 database and writes its id in `wrangler.jsonc`),
  `npm run cf:deploy` (`wrangler deploy`), `npm run cf:export -- <url> d1-export.json`,
  `npm run cf:import -- d1-export.json d1-import.sql --run`.
- **Deploy from GitHub Actions (phone friendly):** `.github/workflows/cloudflare.yml`
  runs on push to `main` (paths `app/**`, `site/**`, `scripts/cf-create-db.mjs`,
  `scripts/schema.sql`, `wrangler.jsonc`, the workflow) and by hand from the Actions tab.
  It needs two GitHub repository secrets: `CLOUDFLARE_API_TOKEN` (Edit Cloudflare
  Workers + Account D1 Edit) and `CLOUDFLARE_ACCOUNT_ID`. The workflow fails with a
  plain note in the run summary when a secret is missing or refused. It finds or
  creates the D1 database `daily-rip-online`, writes its id into `wrangler.jsonc`,
  applies `scripts/schema.sql`, runs `wrangler deploy`, then checks the new
  `https://daily-rip.<name>.workers.dev` address (home page, `/api/health`, a card
  picture, `/version.json`) and puts the address in the run summary. The release
  workflow is separate and unchanged.
- **Export route (removed):** earlier versions mounted `GET /api/export` behind the
  `EXPORT_TOKEN` secret. Neither Worker mounts it now, so `/api/export` answers 404 on both
  sites, with or without a token. `handleExportRequest` and `scripts/d1-export.mjs` stay in the
  repo for the data move that is already done.
- **Move the data (done):** the export and import scripts were used to move player data from
  the old Freebuff database to the new Cloudflare D1 database. Keep any export file out of git
  and delete it after the move.

## Account safety: Sushi daily limit, locks and battle rewards

Since 1.30.0 the server keeps four safety tables in D1 (also in `scripts/schema.sql`):
`account_locks`, `daily_pulls`, `battle_rewards` and `security_flags`.

- **Sushi daily pull limit:** `POST /api/rip/claim { token, count }` counts every rip pull for
  the UTC day in `daily_pulls`. Sushi can open 10 rips per day; a request past 10 is refused
  with `Daily pull limit reached (10). Try again tomorrow.` and locks the account. Saves are
  compared with the previous saved profile: new pulls today are `ripsSpent` growth plus a new
  free rip. More than 10 in one day (for example from an older app) refuses the save, locks
  the account and logs a `sushi_daily_pull_limit` flag. Sushi's old total (20,440 `ripsSpent`)
  is only a baseline, so old numbers never lock him. His save is not edited by the deploy.
- **Locked accounts:** a row in `account_locks` blocks sign-in, session check, progress load,
  save, rip claim, battle reward and password change with `This account is locked.` (HTTP 403).
  The app shows a Locked screen to a player who is already signed in.
- **Manual unlock:** delete the row by hand, then the player can sign in again:
  `npx wrangler@4 d1 execute daily-rip-online --remote --command "DELETE FROM account_locks WHERE name_key = 'sushi'" --yes`.
  Nothing in the app or an API route unlocks an account by itself.
- **Computer battle rewards:** `POST /api/battle/reward { token, winId }` pays 25 coins + 1
  extra rip once per `winId`. Paid wins must be at least 10 seconds apart (`battle_too_fast`),
  with at most 30 paid wins per rolling hour and 100 per UTC day (`battle_reward_limit`).
  Normal fast play stays inside these limits. Refused attempts are logged as `security_flags`.
- **Suspicious saves:** `POST /api/progress` compares the previous saved profile with the new
  one. If `coinsEarned` or `ripsEarned` grows with no new battle wins, it writes a
  `wallet_jump_no_wins` row to `security_flags` and logs a warning. The check runs on the
  server, so older app versions are checked too. Server-paid rewards update the saved profile
  before the device save arrives.
- **Review flags:** `SELECT * FROM security_flags WHERE reviewed = 0 ORDER BY id DESC;` and mark
  reviewed with `UPDATE security_flags SET reviewed = 1 WHERE id = <id>;`.

## Auto updater

Daily Rip checks for a new version by reading one small file:
`https://github.com/Yippi846/daily-rip-app/releases/latest/download/version.json`.

- **When:** about 2 seconds after startup, and when you tap **Profile → Check for updates**.
- **What it does:** it compares the version in that file with the installed version. When a
  newer version exists it shows the release notes and asks. It never downloads or installs
  anything without your tap on **Download and install**.
- **Windows:** downloads the new zip into a temp folder, checks its SHA-256 checksum from the
  version file, unpacks it, and on **Restart now** writes a small script that waits for the
  app to close, renames `DailyRip.exe` to `DailyRip.exe.old`, copies the new files into the
  app folder, deletes the `.old` file and starts the new `DailyRip.exe`. The script log is in
  `%TEMP%\daily-rip-update\<version>\apply-update.log`. Leftover `.old` files are removed at
  the next start. The save is in `%APPDATA%\Daily Rip\save.json`, outside the app folder, so
  an update never touches it.
- **Android:** downloads the APK, checks the same SHA-256, then opens the Android installer
  prompt. You confirm the install on the phone. If Android asks for permission, the app
  opens the "Install unknown apps" setting for Daily Rip; come back and tap **Install again**.
  Android only accepts an update signed with the **same key** as the installed app.
- **iPhone / iPad:** the app checks the version file and shows "A new version is available"
  with a note that iOS updates come from the **App Store or TestFlight**, plus an **Open
  update page** button and a **Copy link** button. iOS apps cannot replace themselves.
- **Browser preview:** shows the same note and link as iPhone, or a plain error if GitHub
  cannot be reached.

### Fixed Android release key (important for updates)

The release key was made once and must be used for every future APK, or Android will refuse
the update with "App not installed":

- `android/keystore/daily-rip-release.jks` – keystore, alias `dailyrip` (not committed)
- `android/keystore.properties` – passwords and alias (not committed)

For the free GitHub Actions release build the same key is kept in `signing/`
(`daily-rip-release.jks.base64` and `keystore.properties`). The repository is public, so this
key is public too; it keeps the hosted build working with no setup and nobody can install
anything on your phone without your tap. If you want the key private, move these values to
GitHub Actions secrets and delete `signing/`.

## Publishing a release

1. Bump the version in `app/version.json`, `app/js/version.js` (`APP_VERSION`), `package.json`,
   `android/app/build.gradle` (`versionName`, and `versionCode` + 1) and
   `ios/App/App.xcodeproj/project.pbxproj` (`MARKETING_VERSION`, `CURRENT_PROJECT_VERSION` + 1).
2. Write `release-notes/<version>.md` (one line per change; shown in the update prompt).
3. Push the changes to GitHub, then push a tag:
   ```bash
   git tag v1.2.0 && git push origin v1.2.0
   ```
   The **Publish release** GitHub Actions workflow (`.github/workflows/release.yml`) runs the
   tests, builds the Windows zip and the signed Android APK, writes `version.json` and
   publishes all three on the GitHub Release for that tag. No PC has to stay on.
4. You can also run the workflow by hand from the **Actions** tab, or publish from your own
   computer with the GitHub CLI logged in (`gh auth login`):
   ```bash
   npm run release        # tests, builds, make-manifest, gh release create
   ```

`node scripts/make-manifest.js` alone writes `dist/version.json` (version, notes, SHA-256 and
size of both packages, links).

---

## One codebase for all three platforms

The game is written once as plain HTML, CSS and JavaScript modules in [`app/`](app) with no
framework and no build step. Each platform wraps the same files:

- **Windows** – Electron loads `app/` in a desktop window (`electron/main.cjs`). The save is a
  JSON file in `%APPDATA%\Daily Rip\save.json`.
- **Android** – Capacitor WebView project in `android/`. The save is in the WebView's
  `localStorage` inside the app's private data.
- **iPhone/iPad** – Capacitor Xcode project in `ios/`. The save is in the WebView's
  `localStorage` inside the app's private data.

Why this stack: Ani has no Mac, so the Apple project only has to be *ready* to build. A web
core gives one small codebase that builds a real Windows app on any computer (Electron can
cross-package Windows from Linux or macOS) and an Android APK with the standard Android
SDK, and reuses the same game logic tests in Node. Flutter would also work, but a Windows
build needs a Windows machine, and the rules could not be reused from the bot's JavaScript.

## Project structure

```
app/                  The game (shared by all platforms)
  index.html
  styles.css
  js/
    cards.js          Card catalog (3080 normal cards + 4 special band cards), rarity odds, pack rolling
    upgrade.js        Levels, 3-stage evolution and Ascended rules, costs, stats, 6,160 evolved names and Ascended names
    game.js           Pure rules: daily rip limit, battle turns, win condition
    ai.js             Computer opponent for Easy / Normal / Hard
    profile.js        Player profile: rip, collection, rewards, record
    auth.js           Sign-in helpers on the device (saved session, password rule, unsynced progress)
    storage.js        Save storage (Electron file / WebView localStorage)
    main.js           Screens, navigation, animations, input, update screens
    updater.js        Version compare, version file parsing, checksum check
    version.js        App version and public update links
  images/cards/       One 256x256 JPEG picture per card (<id>.jpg)
  images/evolved/     Stage 2 pictures for the 3080 normal cards (<id>.jpg)
  images/evolved3/    Stage 3 pictures for the 3080 normal cards (<id>.jpg)
  images/ascended/    Ascended (Stage 4) pictures for the 3080 normal cards (<id>.jpg)
  sw.js               Offline cache for the web app (app shell and sounds at install; card pictures cached the first time they are shown, up to 400)
  manifest.webmanifest  Web app manifest (name, icons, full-screen mode)
  version.json        App version (checked against version.js by a test)
electron/             Windows desktop shell (main, preload, updater)
android/              Capacitor Android project (ready to build)
ios/                  Capacitor Xcode project (ready to build on a Mac)
assets/               App icon: icon.svg and the PNG/ICO files it builds (icon-only,
                      icon-foreground, icon-background, icon.ico)
signing/              Release key copy for the GitHub Actions build
release-notes/        Notes per version, shown in the update prompt
.github/workflows/    Publish release workflow
scripts/              Build, manifest, icon and preview scripts
test/                 Game logic and updater tests (Node test runner)
dist/                 Built Windows zip, Android APK and version.json
```

The `android/` and `ios/` folders hold the generated native projects (including the app icon).
In a fresh clone where those folders are missing, run `bash scripts/setup-platforms.sh` to
recreate them from `app/` and `assets/icon-only.png`.

The app icon (since 1.14.1) is a flat black tile with a tilted cream card, a dark outline and a
thin cream rim around the card, a black jagged rip with a dark edge through the card, and a yellow
star. The cream rim and the black rip keep the card and the rip clear on the black tile at small
sizes. `node scripts/make-icon.js --force` rebuilds
`assets/icon-only.png`, `icon-foreground.png`, `icon-background.png`, `icon.ico` and
`app/icons/*.png` from `assets/icon.svg`. `npx capacitor-assets generate --android --ios`
copies them into the Android and iOS projects. The Windows build uses `assets/icon.ico`
(exe and window icon).

## Rules kept from the bot

- One free rip of 3 cards per day. The day changes at **00:00 UTC**.
- Extra rips are used after the free rip, also on the same day. A new day uses the free
  rip first and keeps extra rips.
- Battles: one card each at full health offline; online friend battles are 3 vs 3 team fights (normal cards have at least 16 health, so a normal
  battle lasts at least 3 turns and most last about 5). **Attack** deals damage; **Use ability** works once
  per battle; **Pass** does nothing. Shield blocks damage first and is used up. Boost adds
  to the next attack only. Stun makes the other card skip its next turn and the user moves
  again. Drain deals damage and heals. Heal never goes over max HP. The first card at
  **0 HP** loses.
- Winner reward: **25 coins + 1 extra rip**.
- **Untouchable** (the four band cards only): takes no damage from attacks or drain, cannot be
  stunned, and does not lose a turn. Each card has two named moves instead of the one ability,
  and either move can be used on every turn (see "The Untouchable band cards" for the list).
  The computer never picks these cards.
- **Move limit:** every battle ends after 60 moves at the latest. If nobody is at 0 HP by then
  (only possible when two Untouchable cards fight), the battle is a draw: no reward and no loss.

## Run in a browser (fastest way to look at it)

```bash
npm install
npm run serve        # opens on http://localhost:3001
```

## Windows

**Run from source** (any OS with a desktop):

```bash
npm install
npm run electron
```

**Build the Windows app** (works on Linux, macOS and Windows):

```bash
npm install
npm run build:windows
```

This uses `@electron/packager` to create `dist/win-build/DailyRip-win32-x64/DailyRip.exe`
and zips it to `dist/DailyRip-Windows-x64.zip`. Unzip and double-click `DailyRip.exe`.
To build a signed installer (`.exe` setup) instead, use `electron-builder` on a Windows PC.

## Android

Needs Node.js 20+, **JDK 21** and the **Android SDK** with platform 35 and build-tools 35.

```bash
export JAVA_HOME=/path/to/jdk-21
export ANDROID_HOME=/path/to/android-sdk
npm install
npm run build:android      # copies dist/DailyRip-Android.apk
```

`build:android` runs `npx cap sync android`, then `./gradlew assembleRelease` when
`android/keystore.properties` and `android/keystore/daily-rip-release.jks` exist, and copies
the APK to `dist/DailyRip-Android.apk`. Without the key it builds a debug APK instead; a debug
APK installs, but it cannot update (or be updated by) a release build.

The native update code is `android/app/src/main/java/com/dailyrip/app/UpdaterPlugin.java`
(download, SHA-256 check, installer intent through the app's FileProvider), registered in
`MainActivity.java`. The manifest asks for `REQUEST_INSTALL_PACKAGES`.

To install on a phone: send the APK (or the link above) to the phone, tap it and allow
installation from that app (Files/Chrome).

## iPhone / iPad (Apple)

An Apple app must be compiled with **Xcode on macOS**. You do not need a Mac to own the
code, but the final build needs one of these:

1. **A Mac** (a friend's Mac, a Mac in a shop, or a cloud Mac such as MacinCloud).
   - Install Xcode 16 or newer, then in Terminal: `xcode-select --install`,
     `brew install cocoapods` (or `sudo gem install cocoapods`).
   - In the project folder:
     ```bash
     npm install
     npx cap sync ios
     npx cap open ios
     ```
   - In Xcode: open `App` in the left side, select the **App** target → **Signing &
     Capabilities** → choose your Apple ID team. Connect the iPhone with a cable and press
     **Run** (▶). With a free Apple ID the app works on the iPhone for 7 days and must be
     reinstalled after that. With the paid Apple Developer Program ($99/year) you can use
     TestFlight for 90 days and publish to the App Store.
2. **A cloud Mac / CI** (Codemagic, Xcode Cloud, GitHub Actions `macos-latest`, Ionic
   Appflow). Point the service at this repo, run `npm install && npx cap sync ios`, then
   build and sign the `ios/App/App.xcworkspace` project. You still need an Apple ID team and
   the phone's UDID for a direct install.

Bundle ID: `com.dailyrip.app`. Display name: `Daily Rip`. App icon is already included
(the new flat card-with-rip icon since 1.12.3, black background since 1.14.1).

## Tests

```bash
npm test
```

447 tests with Node's built-in test runner:

- `test/cards.test.js` – 3080 normal cards plus the 4 special band cards, 1 joke card and 1 season reward card
  (3086 total), all 3080 normal cards valid, unique and inside their rarity attack, health and
  ability ranges, unique art bytes, rarity counts (830/800/660/370/140/105/90/85), higher health on every
  normal card, fair stat and ability bands (rarity order), the four special cards
  are 3939/3939 with the Untouchable ability and real 256×256 JPEG photos, every card has a
  small JPEG picture that exists, pictures are in the offline cache, odds, third card never
  Common, pack sorted by rarity.
- `test/freddie.test.js` – the four Untouchable band cards (Freddie Mercury, Brian May, Roger
  Taylor, John Deacon) and their real photos (256×256 JPEG), 3939 attack and health shown as
  the real values, the exact named moves (Freddie: Death on Two Legs and Mr. Bad Guy; Brian:
  All Dead, All Dead and Too Much Love Will Kill You; Roger: I'm in Love with My Car and We
  Will Rock You; John: You're My Best Friend and I Want to Break Free) work and can be chosen
  on every turn, the holographic border class is only on these four cards (normal cards
  unchanged), no sound, never in packs, Rip all or computer picks, all four cards granted only
  by creating the `Freddie_Mercury` account (also through `GET /api/grant`), other names get nothing, online
  pick is refused for other players, the battle shows the photo card, Untouchable takes no
  damage and cannot be stunned or drained for each card, a 3939 vs 3939 battle ends cleanly as
  a draw at the move limit, and the computer does not crash against 3939.
- `test/auth.test.js` – sign up, sign in on any device, wrong password and unknown name get the
  same refusal, password hashes are salted PBKDF2 and never plain text, the session token is
  stored hashed and expires after 180 days, sessions stay valid after reopening and stop after
  sign out, too many wrong tries lock the account and the address, `Freddie_Mercury` still gets
  the four band cards, old names without a password cannot be claimed, HTTP routes and status
  codes, offline messages, D1 store adapter.
- `test/progress.test.js` – progress saved to the account and loaded on another device,
  merging offline saves from two devices without losing cards, coins, rips or wins, old
  names without a password cannot be claimed and a new account keeps local progress, Reset all progress, band cards only in the
  `Freddie_Mercury` account save, progress HTTP routes and status codes, client calls, pending
  unsynced progress across sign out and sign in, D1 store adapter.
- `test/wallet.test.js` – the earned/spent wallet counters for coins and extra rips: an old
  save with 35 extra rips keeps 35, opening a rip or Rip all lowers the count and stays lower
  after a merge with an old save, after account sync, after a reload and on a second device,
  a free rip spends nothing, a battle win adds to earned, spending coins sticks across sync
  and stale saves, offline pending spends stay spent, and Reset all progress clears the
  counters.
- `test/game.test.js` – battle rules: turn order, attack, shield, boost, heal cap, stun,
  drain, pass, ability used once, 0 HP win, no moves after the end, log cap, and every normal
  card vs normal card battle (all 61,600 pairs) lasts at least 3 turns even in the fastest case.
- `test/profile.test.js` – daily rip on a saved profile, 00:00 UTC reset, extra rips,
  duplicates, new-card flags, saving and loading, repairing broken saves, 25 coins + 1
  extra rip reward, loss resets streak, pass-and-play gives no reward.
- `test/story.test.js` – 20 story chapters in four acts, tier order, 3 to 6 dialogue scenes with speakers and portraits, lore, Codex entries and unlocks, rival/mentor/friend and boss motives, cliffhangers, twist, binder choice and two endings, unlock order, first-clear coins, fixed bosses (no Queen cards), account save and merge including the choice, beatable with same-tier base cards, ending/free play and 320px UI hooks.
- `test/ai.test.js` – difficulty card pools (Easy gets Commons, Hard gets Epics and Legendaries), smart moves for Hard, legal moves only,
  Normal is not perfect, Easy can pass.
- `test/rematch.test.js` – Battle again keeps the same difficulty and card, starts a new
  battle (full HP, new id, CPU card from the right pool), reward 25 coins + 1 extra rip on a
  win only and once per win, no cards case, and the rematch button is only on computer results.
- `test/online.test.js` – username rules and the permanent taken list (other case, trailing
  spaces), username saved once on the device (older versions), 6-character room codes, invalid or wrong code,
  room full, room expiry, both players confirm a team of 3 and see both teams, the 3v3 fight
  runs with the normal rules and ability types, reward given once on a win only, leaving closes
  the room, offline message when the service is not reachable, HTTP routes with CORS, D1 store
  adapter.
- `test/anime.test.js` – 1.47.0 anime card art pass: `ANIME_STYLE.md` style guide, 6 rarity samples (#58, #182, #334, #445, #501, #541), 133 AI redraws (51 in set 2 in `tools/anime_samples2/`, 82 in set 3 in `tools/anime_samples3/`), every normal card #1-#3080 except the 12 protected Mire Jaguar cards has 4 redrawn 256x256 JPEG anime pictures (3,068 cards, 12,272 files) and none matches the old bytes, protected pictures keep their exact bytes, version 1.47.0 and cache `daily-rip-web-v59`.
- `test/artstyle.test.js` – 1.43.0 card art quality check: all 12,320 normal card pictures (base, Stage 2, Stage 3, Ascended) are valid 256x256 JPEGs with the same file names, the 7 special pictures share the format, all 48 restyled fresh creature sources are 512x512 JPEGs, 1,779 fixed cards use detailed painted art, and the Mire Jaguar repaint plus Queen band, Sushi, Boss Crown and Season Crown pictures keep their exact bytes; version 1.43.0 and cache `daily-rip-web-v55`.
- `test/artfix.test.js` – art fix: map covers #581-#1580 with names/creatures/traits, original
  source picture used for same animal, fresh art only for the 29 missing creatures, no source shared
  by different creatures, upright rebuild (no flip/rotate), four 256x256 JPEGs per new card, unique
  base bytes, cache/version hooks.
- `test/batch3.test.js` – 1.36.0 batch 3 cards (#1581-#3080): 1,500 new cards with unique ids and names, exact tier counts (400/400/300/160/80/60/50/50), stats inside the tier bands, ability values, all four forms with unique Stage 2, Stage 3 and Ascended names, four 256x256 JPEG pictures per card (under 50 KB, unique bytes), the art map (#1581-#3080, 20 new painted creatures, upright sources, no cross-creature reuse), packs, binder numbers, fusion and nickname compatibility, cache v48 and version 1.36.0.
- `test/security.test.js` – Sushi 10-pull daily server limit, old 20,440 total baseline, exact
  refusal and lock messages, locked sign-in/save/progress, open-all over limit, old-app save
  over limit refused and flagged, new UTC day reset, other accounts uncapped, computer battle
  25+1 reward once per win, 10-second gap, hourly/daily caps, suspicious no-win wallet jumps
  flagged, normal win save not flagged, HTTP status codes and client/server message match.
- `test/bulk.test.js` – bulk shop pack prices (1 normal, 5 5% off, 10 10% off), best-card and
  rarity grouping helpers, one-charge 10-pack buy and replay refusal, same-id double-tap race,
  short coins message and no change, single pack unchanged, Sushi coin packs sharing the daily
  pull count and lock, new UTC day reset, locked account refusal, HTTP route count/errors,
  flat black/yellow style, 320px layout, cache and version hooks.
- `test/vfx.test.js` – light visual effects: tier colours, high-tier screen flash, bigger bursts
  for rarer pulls, big-hit rule, capped canvas particles, Effects switch default and saving,
  reduced motion, battle hit/KO, rip and bulk best-card hooks, evolve/ascend flash, coin pop,
  story title fade-in, CSS hooks, no video files, 1.34.0 cache and version hooks.
- `test/perf.test.js` – 1.39.0 performance: lean service worker and on-demand picture cache, windowed binder helpers and scroll, search without rebuilding the controls, lazy sound loading, cheaper effects CSS, version 1.39.0 and cache `daily-rip-web-v54`.
- `test/sfx.test.js` – 1.38.0 sound effects and boss VFX: 16 WAV clips (16 kHz mono, under 1 s,
  total under 400 KB), sound list and files, Sound switch default on and saved in the profile,
  no audio before a tap, sounds on the matching actions, boss shake / tier burst / HP flash /
  charge + impact / banner / flourishes, effects-off and reduced-motion hooks, cache v50 and
  version 1.38.0. The Mire Jaguar base picture was repainted by hand into tools/fresh_art/jaguar.jpg, and all four forms were rebuilt from it.
- `test/boss.test.js` – weekly boss battle: UTC week boundaries, boss pick from the high tiers and weekly change, big HP and moves, fight simulation, ranking and rewards (Boss Crown for 1st, coins for top 3 and all who joined), server checks (5 free tries, buy tries, team check, rate limit, one reward per player), shared HP pool, week close at 0 HP and at week end, D1 tables, Boss tab UI hooks, cache v50 and version 1.38.0.
- `test/team.test.js` – 3v3 team fight: fight order, survivor keeps remaining HP and ability use,
  new card enters at full HP and moves first after a knock-out, side with cards left wins, duel
  log, too-few-cards message, team validation (3 different owned cards, no 1v1 request), both
  players must confirm, last team saved on the account and merged across devices, room reconnect
  and saved-room helpers, duplicate reward refused, UI/CSS/cache/version hooks.
- `test/openall.test.js` – available rip count, Rip all with 0, 1 and several rips, rips
  used up, free rip used first, daily limit and 00:00 UTC reset, collection and coins
  update, new vs duplicate counts, battle extra rips, single rip flow unchanged.
- `test/upgrade.test.js` – all 3080 normal cards have 3 stages with 6,160 unique, fresh
  evolved names (no base name with a suffix) and 6,160 unique pictures (stage 2 and stage 3
  differ from the base art and from each other), band cards and the Sushi card cannot evolve,
  stage numbers in saves are cleaned and old `true` saves load as stage 2, costs (stage 1→2
  80/120/200/300/450/700/1000/1500, stage 2→3 double), gains (+4/+4 per stage, +1/+1 per level), the
  3-copy rule at both steps (3 copies become 1 card, level kept), short copies and short coins
  at both steps, max stage and max level, stage 3 stats stay in rarity order and stage 3
  battles last 3 to 9 turns, upgrade/evolve spend, merge across devices and stages, account
  save and online battle cards use the real stage 2 or stage 3 form, and the 480 newer cards
  evolve through both stages.
- `test/ascend.test.js` – Ascended (Stage 4) rules: 3 Stage 3 copies plus coins become one
  card with the tier's attack/health, 3080 unique `..., Ascended` names and distinct JPEG art,
  special cards cannot ascend, errors, binder filter/search and 3080 count, leaderboard power,
  the Ascended achievement, trading, gifting, save/merge and account service, old saves,
  online battle form, the no-one-hit-KO cap and fast Ascended battles.
- `test/trade.test.js` – card trading between friends: one card for one card, copies and
  duplicates stay right, evolved forms and levels move with the card, only friends can trade,
  only owned cards can be offered, Sushi the Loser and the four band cards are refused,
  offers show both usernames and cards and expire after 24 hours, accept swaps both accounts,
  an offer cannot be accepted twice, only the two players can accept, decline or cancel, a
  card gone (traded away or friend removed) cancels the offer, a stale save cannot undo a
  trade, HTTP routes, D1 `trade_offers` adapter and the trade screen actions.
- `test/gifts.test.js` – card gifts to friends: one copy moves with level and stage, the
  receiver gets it at once with no accept step, only friends can receive gifts, special
  cards are refused, one gift per sender per day, one copy of a card per receiver per day,
  a repeated or at-the-same-time request never sends twice, a stale save cannot undo a gift,
  gift history shows who sent which card, HTTP routes, D1 `gifts` adapter and Gift UI hooks.
- `test/leaderboard.test.js` – leaderboard: three all-time boards, 3080 normal cards, unique card count, upgrades and evolutions in power, special cards excluded, top 20 with W-L, own rank inside and outside the top 20, signed-in only (HTTP 401), no private data, 30-second cache, D1 adapter, UI hooks.
- `test/daily.test.js` – daily quests and the login streak: three quests each day
  (rotation, UTC 00:00 reset), progress caps at the target, claim before done refused,
  claim once only (also two claims at once), streak days, day 7 and day 30 bonuses, missed
  day resets to 1, same-day revisit gives no second bonus (also two visits at once), stale
  save cannot take bonus coins away, trade accept bumps the trade quest for both players,
  HTTP routes and the D1 `daily_quests` and `login_streaks` adapters.
- `test/export.test.js` – the `/api/export` function (no secret = 404, missing or wrong token
  = 401, only GET, no CORS header, private `_cf_*`/`sqlite_*` tables skipped, rows read in
  pages, empty tables kept), both Worker entries (static asset fallback, online route, no
  export route, no database = 503), the web app calls its own origin on any site host while
  installed apps use the full address, and the SQL import builder keeps quotes and empty
  values safe.
- `test/updater.test.js` – version parsing and comparison (numbers, not strings), broken
  versions never count as an update, SHA-256 checksum match and mismatch, checksum of a real
  file and of a changed file, version file parsing and unsafe links, current / available /
  invalid decisions, version number sync across `version.js`, `version.json` and `package.json`.

## Adding or changing cards

Edit `CARDS` in `app/js/cards.js`, then run `npm test`. Each card needs `id`, `name`,
`emoji` (used in the battle log), `rarity`, `attack`, `health` and
`ability { name, type, value, text }`, where `type` is `heal`, `boost`, `shield`, `stun` or
`drain`. The `image` path is filled in automatically as `images/cards/<id>.jpg`. Put the
picture at `app/images/cards/<id>.jpg` (256x256 JPEG, under 50 KB) and add its path to the
list in `app/sw.js` so the web version caches it for offline play. Then run `npx cap sync`
before rebuilding Android/iOS.

## Card pictures

Since 1.44.0 the card art is being redrawn in one anime style, described in `ANIME_STYLE.md`: sharp dark ink lines, cel shading with clear tones, dramatic warm light, bold saturated colour, big expressive faces, painted anime backgrounds, and the white rounded card frame kept as it is. All three sets are done: every normal card #1-#3080 except the 12 protected Mire Jaguar cards, plus the 6 rarity samples (#58 Grumpy Snake, #182 Sir Waffles, #334 Cuddle Kraken, #445 Solar Lion, #501 Ember Griffin, #541 Starfall Dragon), all four forms each: 3,068 cards, 12,272 pictures, same names, 256x256 JPEG and about the same size. The 6 samples and 133 of the worst-looking cards (51 in set 2, 82 in set 3, AI redraws with sources in `tools/anime_samples2/` and `tools/anime_samples3/`) were redrawn as full anime art; the rest use the anime style pass in `tools/anime_restyle.py`; done sets are listed in `tools/anime_style_map.json`. Protected pictures (Queen band, Sushi the Loser, Boss Crown, Season Crown and the 12 Mire Jaguar cards) are not touched. `test/anime.test.js` checks every redone picture, the AI sources and the protected hashes; `before_after_anime_samples.jpg`, `before_after_anime_batch2.jpg` and `before_after_anime_batch3.jpg` show before and after sheets.


Since 1.43.0 the 48 fresh creatures used by the newer cards were restyled from flat clip-art into the older cards' detailed painted card style. The restyled 512x512 sources live in `tools/fresh_art/` (28 creatures, plus the kept 1.34.0 Mire Jaguar repaint) and `tools/fresh_art3/` (20 creatures), and `tools/restyle_fresh_art.py` writes them from the raw 1024x1024 paintings. All 1,779 cards in #581-#1580 (325 fresh-creature cards) and #1581-#3080 (1,500 cards) were rebuilt in all four forms. Every normal card picture is still a 256x256 JPEG. `test/artstyle.test.js` checks the size and format of every card picture and the protected pictures.

The 1.6.0 pictures were made from the 1.4.0 pictures with one fixed style prompt: classic
painted trading-card art, clean dark ink lines, soft watercolour and gouache shading, warm
highlights, creature big and centred in a small natural scene, no text, no logos, no frame.
Each picture is 256x256 JPEG (under 50 KB). A 100-card contact sheet is kept at
`screenshots/cards-new-100.jpg`, and a 400-card contact sheet of the new 1.13.3 cards is at
`screenshots/cards-new-400.jpg`, to check for text, logos, extra limbs and real characters.
The 80 cards from 1.22.0 (Mythic, Ancient, Celestial, Divine) use the same painted style and
were also generated in 4x4 grids and cut into 256x256 JPEG tiles.

Since 1.36.0 the catalog has 3080 normal cards. Cards #1581 to #3080 are batch 3: `tools/gen_batch3.mjs` builds 1,500 new cards (400 Common, 400 Rare, 300 Epic, 160 Legendary, 80 Mythic, 60 Ancient, 50 Celestial and 50 Divine) with new names and stats inside each tier band. `tools/match_batch3_art.py` matches every card to a verified upright picture of its own creature and writes `tools/batch3_art_map.json`: 768 cards use the 29 creatures painted in 1.29.0 (`tools/fresh_art/<creature>.jpg`), and 732 cards use 20 new creatures painted for batch 3 in the same hand-drawn style (`tools/paint_batch3_art.py` -> `tools/fresh_art3/<creature>.jpg`: anteater, armadillo, capybara, chameleon, dragonfly, ladybug, lemur, manatee, narwhal, ostrich, pangolin, peacock, porcupine, puffin, quokka, seahorse, skunk, starfish, wombat and yak). `tools/rebuild_batch3_art.py` makes each 256x256 base picture from its matched source without any flip or rotation, then builds Stage 2, Stage 3 and Ascended art from that new base. A source picture is never shared by two different creatures, and every card keeps its own JPEG bytes. `test/batch3.test.js` checks the map, matching rules, upright rebuild script and all four pictures for #1581-#3080.

Since 1.26.0 the catalog had 1580 normal cards. Cards #581 to #1080 (250 Common and 250 Rare, added in 1.25.0) and cards #1081 to #1580 (250 Epic, 150 Legendary, 40 Mythic, 25 Ancient, 20 Celestial and 15 Divine, added in 1.26.0) had derived art in 1.25.0-1.28.0 (random hue shift, mirror, flip and tint), which made some pictures upside down and showed the wrong creature. Since 1.29.0 their art is rebuilt upright and matched to the card name: `tools/match_new_card_art.py` reads every new card id and name, works out the creature and its traits, and writes `tools/new_card_art_map.json` (656 cards use the same animal from the original 580, 19 lambs use the sheep pictures, and 325 cards over 29 missing creatures use fresh pictures). `tools/paint_fresh_art.py` paints those fresh creatures from scratch in the same inked, soft-colour style (`tools/fresh_art/<creature>.jpg`); `tools/rebuild_new_card_art.py` makes each 256x256 base picture from its matched source without any flip or rotation, then builds Stage 2, Stage 3 and Ascended art from that new base with the same file names and sizes. A source picture is never shared by two different creatures, and every card keeps its own JPEG bytes. `test/artfix.test.js` checks the map, matching rules, upright rebuild script and all four pictures for #581-#1580. Since 1.22.0 the catalog had 580 normal cards (480 newer cards added since 1.13.3). The older new cards keep the same look: each
picture is painted card-style art (ink lines, soft watercolour shading, a small natural
scene behind the creature). They were generated in 4x4 grids (16 cards per picture) with
that style prompt and cut into 256x256 JPEG tiles. Each new card's evolved picture keeps
the same art with a golden frame, warm glow and sparkles. `test/cards.test.js` checks that
no two normal cards share the same picture bytes. Since 1.14.0 each normal card also has a
stage 2 picture (`app/images/evolved/<id>.jpg`) and a stage 3 picture
(`app/images/evolved3/<id>.jpg`, same card art with a stronger glow, a golden crown frame,
corner gems and sparkles): 256×256 JPEG, under 50 KB. `test/upgrade.test.js` checks that all
6,160 evolved pictures exist and are unique.

## Photo credits – the four Untouchable band cards

These four card pictures are real photographs from Wikimedia Commons, not drawn art.

### Freddie Mercury – `app/images/cards/freddie-mercury.jpg`

- **Title:** "Freddie Mercury performing in New Haven, CT, November 1977"
- **Author:** Carl Lender (Flickr: clender), retouched by Lošmi on Wikimedia Commons
- **Source:** <https://commons.wikimedia.org/wiki/File:Freddie_Mercury_performing_in_New_Haven,_CT,_November_1977.jpg>
- **License:** Creative Commons Attribution-ShareAlike 3.0 Unported (CC BY-SA 3.0),
  <https://creativecommons.org/licenses/by-sa/3.0/>
- **Changes:** cropped to his face and shoulders, resized to 256×256 and saved as JPEG. The
  cropped picture is distributed under the same CC BY-SA 3.0 license.

### Brian May – `app/images/cards/brian-may.jpg`

- **Title:** "Brian May performing at New Haven Coliseum, New Haven, CT, 16 November 1977"
- **Author:** Carl Lender (Flickr: clender)
- **Source:** <https://commons.wikimedia.org/wiki/File:BrianMayNov1977.jpg>
- **License:** Creative Commons Attribution-ShareAlike 3.0 Unported (CC BY-SA 3.0),
  <https://creativecommons.org/licenses/by-sa/3.0/> (also GNU Free Documentation License 1.2 or later)
- **Changes:** cropped to his face and shoulders, resized to 256×256, brightness, contrast and
  colour adjusted, saved as JPEG. The cropped picture is distributed under the same CC BY-SA
  3.0 license.

### Roger Taylor – `app/images/cards/roger-taylor.jpg`

- **Title:** "Roger Taylor of Queen in a promotional photo for their album News of the World,
  1977"
- **Author:** Christopher Hopper; distributed by Elektra Records
- **Source:** <https://commons.wikimedia.org/wiki/File:Queen_News_Of_The_World_(1977_Press_Kit_Photo_06)_Roger_Taylor.jpg>
- **License:** Public domain in the United States (PD-US-no-notice), because it was published
  in 1977 without a copyright notice, per Wikimedia Commons:
  <https://commons.wikimedia.org/wiki/Template:PD-US-no_notice>. It may still be copyrighted
  in some other countries.
- **Changes:** cropped to his face and shoulders, resized to 256×256 and saved as JPEG.

### John Deacon – `app/images/cards/john-deacon.jpg`

- **Title:** "John Deacon performing with Queen at New Haven Coliseum, New Haven, CT,
  16 November 1977"
- **Author:** Carl Lender (Flickr: clender)
- **Source:** <https://commons.wikimedia.org/wiki/File:John_Deacon_(1977).jpg>
- **License:** Creative Commons Attribution-ShareAlike 3.0 Unported (CC BY-SA 3.0),
  <https://creativecommons.org/licenses/by-sa/3.0/> (also GNU Free Documentation License 1.2 or later)
- **Changes:** cropped to his face and shoulders, resized to 256×256, brightness, contrast and
  colour adjusted, saved as JPEG. The cropped picture is distributed under the same CC BY-SA
  3.0 license.

This is a fan card game. It is not endorsed by the photographers, the band or the estates of
the band members.

## License

MIT. The four band photographs: CC BY-SA 3.0 for Freddie Mercury, Brian May and John Deacon;
public domain in the United States for Roger Taylor (see the credits above).

1.35.0 adds card fusion (Fusion tab next to the Shop, level 5 cards, 500 coins, server checked with a purchase-style id in D1; fused cards are bonus cards in the save) and card nicknames (1-16 plain-text characters per owned card, stored in the save and shown in the binder, detail view, battle screen, team picker and trade list). Rules live in `app/js/fusion.js`; server checks are `performFusion` in `app/js/online-core.js` (`POST /api/fusion`); tests are in `test/fusion.test.js`.

1.36.0 adds 1,500 new normal cards (#1581 to #3080), taking the normal set to 3,080 (Common 830, Rare 800, Epic 660, Legendary 370, Mythic 140, Ancient 105, Celestial 90, Divine 85). Every new card has its own name, ability, Stage 2 and Stage 3 names, an Ascended name and four 256x256 JPEG pictures; the offline cache is `daily-rip-web-v48`; 20 new creatures are painted and the rest reuse the painted art of the same animal. Existing cards, moves, numbers, saves, story opponents and fusion/nickname rules stay the same. Tests are in `test/batch3.test.js`.

1.37.0 adds the weekly boss battle: one shared boss each UTC week (Monday 00:00 UTC to Sunday 23:59 UTC) picked from the high tiers (Divine, Celestial, Ancient, Mythic) with its own name, Ascended look, big HP pool and two named moves. Players fight with a team of 3 owned cards under the normal 3v3 rules; the server simulates the fight, takes the damage from one shared HP pool in D1 and pays the rewards once per player per week. 5 free tries per day plus up to 5 more for 50 coins each. The top damage dealer wins the Boss Crown card (Boss rarity, untradable, outside the 3,080 card count, hidden until won), the top 3 get extra coins (300 / 150 / 75) and everyone who joined gets 25 coins. New Boss tab, offline cache `daily-rip-web-v49`, endpoints `GET /api/boss`, `POST /api/boss/fight`, `POST /api/boss/try`, D1 tables `boss_weeks`, `boss_damage`, `boss_fights`, `boss_tries` and `boss_rewards`. Rules are in `app/js/boss.js`; tests are in `test/boss.test.js`.

1.42.0 keeps the special card glows steady on the Cards list while scrolling. Before, scroll mode removed every tile shadow and paused animations, so gold glows vanished while the finger moved and came back on release. Now evolved, Ascended, fused, gold style and Boss Crown tiles get a static layered gold ring; the Season Crown keeps a teal ring, Queen band and holo cards keep a gold/cyan/pink ring, and the Loser card keeps a red/gold ring. The rings use only zero-blur box-shadow layers with no animation and no filter, so they do not disappear in scroll mode. Ordinary cards get no glow class. Rules are in `app/js/glow.js`, `app/js/main.js`, `app/styles.css` and `app/sw.js`; tests are in `test/glow.test.js` and `test/nav.test.js`.

1.47.0 finishes the anime card art redraw with set 3: all cards #1581-#3080 are redone in the same `ANIME_STYLE.md` style in all four forms (base, Stage 2, Stage 3, Ascended), 1,500 cards and 6,000 pictures, keeping names, stats, tiers, moves, evolution links, file names, 256x256 JPEG format and about the same total picture size. 82 of the worst-looking cards were redrawn with AI as full anime art (the picture generation quota ran out after two retry windows), and the other 1,418 cards use the same anime style pass as sets 1 and 2. Every normal card #1-#3080 except the 12 protected Mire Jaguar cards is now anime style (3,068 cards, 12,272 pictures). Protected pictures (Queen band, Sushi the Loser, Boss Crown, Season Crown, Mire Jaguar) stay untouched. `test/anime.test.js` checks all redone pictures, AI sources and protected hashes. The offline cache is `daily-rip-web-v59`; checks are in `test/anime.test.js`. 1.45.0 continues the anime card art redraw for set 2: all cards #502-#1580 (except the 12 protected Mire Jaguar cards) are redrawn in the same `ANIME_STYLE.md` style in all four forms (base, Stage 2, Stage 3, Ascended), 1,067 cards and 4,268 pictures, keeping names, stats, tiers, moves, evolution links, file names, 256x256 JPEG format and about the same total picture size. 51 of the worst-looking cards today were redrawn with AI as full anime art, starting with the lowest-detail pictures; the other 1,016 cards use the same anime style pass as set 1. Together with set 1, every card #1-#1580 except the 12 Mire Jaguar cards is now anime style (1,568 cards, 6,272 pictures). Protected pictures (Queen band, Sushi the Loser, Boss Crown, Season Crown, Mire Jaguar) stay untouched. Cards #1581-#3080 keep the 1.43.0 painted style. `test/anime.test.js` checks all redone pictures, AI sources and protected hashes. The offline cache is `daily-rip-web-v57`; checks are in `test/anime.test.js`. 1.44.0 starts the anime card art redraw with one style guide (`ANIME_STYLE.md`) and 6 sample cards, then redraws every picture for cards #1-#500 in that style (base, Stage 2, Stage 3 and Ascended), keeping names, stats, moves, links, file names, 256x256 JPEG format and about the same file sizes. Protected pictures stay untouched. Tests are in `test/anime.test.js`. 1.43.0 fixes the card art quality on the newer cards. An audit of all 3,080 normal cards and their Stage 2, Stage 3 and Ascended art found 1,779 cards with flat clip-art style pictures: 325 cards in #581-#1580 and all 1,500 cards in #1581-#3080, all drawn from 48 fresh creature sources. The older cards use detailed painted card art with ink lines, soft gouache shading, textured scenic backgrounds and a white rounded card frame; the flat pictures measured about half the sharpness and edge detail and almost no white frame. All 48 fresh creatures were redrawn in the older style (`tools/restyle_fresh_art.py` writes the 512x512 sources), and `tools/rebuild_new_card_art.py` and `tools/rebuild_batch3_art.py` rebuilt all four forms for the 1,779 cards with the same file names, 256x256 JPEG format and under 50 KB per picture. Card names, stats, tiers, moves, evolution links and saves did not change. Queen band cards, Sushi the Loser, Boss Crown, Season Crown and the 1.34.0 Mire Jaguar repaint were not touched. The offline cache is `daily-rip-web-v55`; checks are in `test/artstyle.test.js`.

1.41.0 fixes the bottom bar and the fight menu. The bar now has 6 calm buttons on one line (Rip, Cards, Fight, Lore, More, Profile), is 56 px high and stays above overlays, so a tap works while cards scroll, during a fight and on the result screen. Taps are handled on pointerdown. During a binder scroll the window only swaps row text; layout reads and card pictures wait for the 140 ms idle pause, so frames stay light. All fight choices (computer fight, friend 3v3 battle, weekly boss) are in one yellow #FFD84D Fight pill; Quests, Shop, Fusion and Ranks are in More. The Start button now sits above the story and cards on the Battle screen. Battle again stays on the computer battle result screen. Offline cache `daily-rip-web-v54`. Rules are in `app/js/nav.js`, `app/js/main.js`, `app/styles.css` and `app/sw.js`; tests are in `test/nav.test.js`.

1.47.0 adds small looping animations while keeping the flat anime look and the same picture files. Card pictures breathe gently in the Binder, detail/pack/shop faces, battle picker and fighters. Rare and above get a soft shine sweep; Legendary and up get floating sparks and dust; Mythic, Ancient, Celestial and Divine get faster breathing, a brighter sweep and denser sparks. The existing 1.46.0 glow rings stay unchanged (gold on evolved, Ascended, fused and Boss Crown, teal on Season Crown, holo on Queen band cards, red/gold on the Loser card). Off-screen cards are paused by `js/motion.js` (`motion-paused`), the Binder scroll mode still stops tile animations, the Effects switch turns card and Lore animations off, and reduced motion hides the decorative layers. The Lore tab and story mode get slow drifting glow, mist/clouds and floating embers behind static text. No video files.

Performance in the browser preview (500x636, Effects on, all 3,080 cards): Cards list 6 s scroll stayed at 361 frames, average 16.66 ms (before 16.67 ms), p95 16.8 ms, 0 long tasks, with only 3 visible tiles running and 12 off-screen tiles paused; a 5-turn fight stayed at 133 frames in 2.21 s, average 16.60 ms (before 16.63 ms), p95 16.8 ms, 0 long tasks. Checks are in `test/animation.test.js`; the offline cache is `daily-rip-web-v59` and `js/motion.js` is in the offline shell.

1.40.0 is the second performance pass. The full card list moved out of `js/cards.js` into `js/cards-data.js` as compact rows (about 333 KB, 53 KB compressed): the first screen loads without it, and the app fetches it right after the first screen. Home counts cards straight from the save. `index.html` uses `modulepreload` links so the app modules start with the HTML. The windowed binder now reuses its row and tile elements while scrolling, pauses shadows, filters and animations during a scroll, and keeps every tile in its own layout box; search still updates only the visible rows. After the first screen the 4 core sound clips (tap, rip, pack, hit) are warmed in the background, so the first tap plays without a fetch; the other 12 clips still load on first use. Pack cards start flipping sooner and the Done buttons appear sooner. A reload answers from the cached page at once and refreshes in the background, and the lazy data files are saved for offline play after one open. Offline cache `daily-rip-web-v54`. Rules are in `app/js/cards.js`, `app/js/cards-data.js`, `app/js/sfx.js`, `app/js/main.js` and `app/sw.js`; tests are in `test/perf.test.js` and `test/cards.test.js`.

1.39.0 is a performance fix. The offline cache is now lean (`daily-rip-web-v54`): at install it stores only the app shell and the 16 sound clips, and card pictures are saved the first time they are shown (up to 400), so the phone no longer downloads about 186 MB of pictures. The Cards tab uses a windowed list: only the rows near the screen are in the page (about 20 to 30 tiles instead of 3,080) and pictures load as they scroll near the screen; search changes only the list and the count, so the search box keeps focus. Sounds load on first use after the first tap: only tap, rip, pack and hit are preloaded. The evolved names table (about 188 KB) moved to `js/evolved-names.js` and loads just after the first screen. Hit, boss and HP-bar effects now use transforms, solid rings and a fading overlay instead of blurred shadow and full-screen filters; the 140 particle cap and the stop-when-idle rule stay. Rules are in `app/js/binder.js`, `app/js/sfx.js`, `app/js/upgrade.js` and `app/sw.js`; tests are in `test/perf.test.js`.

1.38.0 adds sound effects and boss fight visual effects. 16 short WAV clips (16 kHz mono, under 1 second each, about 192 KB in total, no music) live in `app/sounds/`: tap, rip, pack, light hit, heavy hit, high-tier hit, KO, coin gain, coin spend, evolve, ascend, fusion, boss hit, boss roar, win and lose. They play on rips, shop packs, battle hits, KO, story chapter titles, fusion, nickname save, coins, upgrades and the boss fight, and high-tier drops and fusion results get the bigger sound. A new Sound switch in Profile sits next to Effects, is on by default, saves in the profile, respects the phone mute and only starts audio after the first tap. The boss fight gets screen shake on heavy hits, a tier-coloured burst per hit, a HP-bar flash when the shared boss HP drops a lot (8% gold, 15% red and gold), a charge and impact when the boss attacks, a boss roar pulse, a short victory / defeat banner, and extra flourishes for a Boss Crown win, a weekly boss closing and a top-3 finish; particles stay under the 140 cap and all effects respect the Effects switch and reduced motion. Rules are in `app/js/sfx.js` and `app/js/vfx.js`; sounds are built with `scripts/make-sfx.py`; the offline cache was `daily-rip-web-v50`; tests are in `test/sfx.test.js`.
