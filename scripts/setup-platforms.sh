#!/usr/bin/env bash
# Recreates the native Android and iOS platform projects and app icons from
# the shared app/ folder. Run this after a fresh clone that has no android/
# or ios/ folder yet.
set -euo pipefail

cd "$(dirname "$0")/.."

npm install
npx cap add android
npx cap add ios
if [ -f assets/icon-only.png ]; then
  npx capacitor-assets generate --android --ios
fi
echo "Platforms ready. Next: npm run build:android, or npx cap open ios on a Mac."
