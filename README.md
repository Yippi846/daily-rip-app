# Daily Rip 🎴

The Daily Rip card game as a standalone app for **Windows**, **iPhone/iPad** and **Android**.
No Discord account, no bot token, no server. Everything runs on the device and works offline.

Open one free pack of 3 creature cards every day (resets at 00:00 UTC), collect all 19 cards,
then battle computer opponents (Easy / Normal / Hard) or a friend on the same device.
Win a battle against the computer to get **25 coins** and **1 extra rip**.

This project is a port of the rules and the 19 cards from the Discord bot
[Yippi846/daily-rip](https://github.com/Yippi846/daily-rip). The bot itself is not changed.

---

## What is in the app

- **Daily rip** – one free pack of 3 cards per day. The first two cards use normal odds
  (Common 62%, Rare 25%, Epic 10%, Legendary 3%). The third card is never Common
  (Rare 55%, Epic 35%, Legendary 10%). Duplicates add to the count (×2, ×3, …).
- **19 original creature cards** with emoji art, attack, health and one ability:
  heal, boost, shield, stun or drain.
- **Collection** – all 19 cards, owned and locked, with a card detail screen.
- **Battles** – Attack / Use ability (once per battle) / Pass. First card at 0 HP loses.
  - **Vs Computer** – three difficulties. A win gives 25 coins and 1 extra rip.
  - **Pass & Play** – two players on one device with a hand-over screen. No rewards.
- **Profile** – name, coins, extra rips, battle record (wins, losses, win rate, best streak)
  and a reset button.
- **Local save** – collection, coins, extra rips, last rip day and battle record are saved on
  the device. No internet is needed.
- **Look** – flat dark theme, big touch targets, bottom navigation on phones and a side
  navigation rail on wide windows.

## Prebuilt files

The built files are in the `dist/` folder of the project (they are not stored in git because
of their size). Build them again with the commands below.

| Platform | File | How to use |
| --- | --- | --- |
| Windows (10/11, 64-bit) | `dist/DailyRip-Windows-x64.zip` | Unzip the whole folder, then open `DailyRip.exe`. |
| Android (7.0 and newer) | `dist/DailyRip-Android.apk` | Copy the APK to the phone, tap it, allow "install unknown apps". |
| iPhone / iPad | `ios/` project | Build it in Xcode on a Mac (or a cloud Mac). See below. |

> The Windows app is not code-signed yet. On first start Windows SmartScreen may say
> "Windows protected your PC". Click **More info → Run anyway**.
> The Android APK is a debug build, signed with the standard Android debug key.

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
    cards.js          Card catalog (19 cards), rarity odds, pack rolling
    game.js           Pure rules: daily rip limit, battle turns, win condition
    ai.js             Computer opponent for Easy / Normal / Hard
    profile.js        Player profile: rip, collection, rewards, record
    storage.js        Save storage (Electron file / WebView localStorage)
    main.js           Screens, navigation, animations, input
electron/             Windows desktop shell (main + preload)
android/              Capacitor Android project (ready to build)
ios/                  Capacitor Xcode project (ready to build on a Mac)
assets/               App icon source images
scripts/              Build and preview scripts
test/                 Game logic tests (Node test runner)
dist/                 Built Windows zip and Android APK
```

The `android/` and `ios/` folders hold the generated native projects (including the app icon).
In a fresh clone where those folders are missing, run `bash scripts/setup-platforms.sh` to
recreate them from `app/` and `assets/icon-only.png`.

## Rules kept from the bot

- One free rip of 3 cards per day. The day changes at **00:00 UTC**.
- Extra rips are used after the free rip, also on the same day. A new day uses the free
  rip first and keeps extra rips.
- Battles: one card each at full health. **Attack** deals damage; **Use ability** works once
  per battle; **Pass** does nothing. Shield blocks damage first and is used up. Boost adds
  to the next attack only. Stun makes the other card skip its next turn and the user moves
  again. Drain deals damage and heals. Heal never goes over max HP. The first card at
  **0 HP** loses.
- Winner reward: **25 coins + 1 extra rip**.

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

`build:android` runs `npx cap sync android`, then `./gradlew assembleDebug`.
To install on a phone: send the APK to the phone, tap it and allow installation from that
app (Files/Chrome). Android may warn that the app is from an unknown developer, because the
APK is a debug build. For the Play Store you need a release build signed with your own
keystore (`./gradlew assembleRelease` in `android/`).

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

Bundle ID: `com.dailyrip.app`. Display name: `Daily Rip`. App icon is already included.

## Tests

```bash
npm test
```

60 tests with Node's built-in test runner:

- `test/cards.test.js` – 19 cards, ids, stats, rarity pools, odds, third card never Common,
  pack sorted by rarity.
- `test/game.test.js` – battle rules: turn order, attack, shield, boost, heal cap, stun,
  drain, pass, ability used once, 0 HP win, no moves after the end, log cap.
- `test/profile.test.js` – daily rip on a saved profile, 00:00 UTC reset, extra rips,
  duplicates, new-card flags, saving and loading, repairing broken saves, 25 coins + 1
  extra rip reward, loss resets streak, pass-and-play gives no reward.
- `test/ai.test.js` – difficulty card pools, smart moves for Hard, legal moves only,
  Normal is not perfect, Easy can pass.

## Adding or changing cards

Edit `CARDS` in `app/js/cards.js`, then run `npm test`. Each card needs `id`, `name`,
`emoji`, `rarity`, `attack`, `health` and `ability { name, type, value, text }`, where
`type` is `heal`, `boost`, `shield`, `stun` or `drain`. Then run `npx cap sync` before
rebuilding Android/iOS.

## License

MIT
