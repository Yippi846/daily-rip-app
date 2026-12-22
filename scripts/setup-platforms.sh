#!/usr/bin/env bash
# Recreates the native Android and iOS platform projects and app icons from
# the shared app/ folder. Run this after a fresh clone that has no android/
# or ios/ folder yet. Safe to run again: existing folders are only synced.
set -euo pipefail

cd "$(dirname "$0")/.."

npm install
if [ ! -d android ]; then
  npx cap add android
else
  npx cap sync android
fi
if [ ! -d ios ]; then
  npx cap add ios
else
  npx cap sync ios
fi
# Add the Android updater files (UpdaterPlugin, permission, FileProvider folder).
node scripts/patch-android.js
# Copy versionName / versionCode / iOS version from app/version.json.
node scripts/set-version.js
# Build the app icon from assets/icon.svg when the PNG files are missing.
node scripts/make-icon.js
npx capacitor-assets generate --android --ios
echo "Platforms ready. Next: npm run build:android, or npx cap open ios on a Mac."
