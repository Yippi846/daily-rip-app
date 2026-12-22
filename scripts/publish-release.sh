#!/usr/bin/env bash
# Build everything and publish a GitHub Release with the Windows zip, the
# Android APK and version.json. Apps read version.json from the latest release.
#
# Before you run this:
#   1. Bump the version in app/version.json, app/js/version.js, package.json,
#      android/app/build.gradle (versionName + versionCode + 1) and
#      ios/App/App.xcodeproj (MARKETING_VERSION + CURRENT_PROJECT_VERSION + 1).
#   2. Write release-notes/<version>.md (one line per change).
#   3. Put the release key at android/keystore/daily-rip-release.jks and
#      android/keystore.properties (see README).
#   4. Log in once with: gh auth login
#
# Usage: bash scripts/publish-release.sh
set -euo pipefail

cd "$(dirname "$0")/.."

VERSION=$(node -p "require('./app/version.json').version")
TAG="v$VERSION"

if ! command -v gh >/dev/null 2>&1; then
  echo "The GitHub CLI (gh) is needed. Install it from https://cli.github.com and run: gh auth login"
  exit 1
fi

npm test
bash scripts/build-windows.sh
bash scripts/build-android.sh
node scripts/make-manifest.js

if gh release view "$TAG" >/dev/null 2>&1; then
  echo "Release $TAG already exists. Uploading the new files over it."
  gh release upload "$TAG" dist/DailyRip-Windows-x64.zip dist/DailyRip-Android.apk dist/version.json --clobber
else
  gh release create "$TAG" \
    dist/DailyRip-Windows-x64.zip \
    dist/DailyRip-Android.apk \
    dist/version.json \
    --title "Daily Rip $TAG" \
    --notes-file dist/release-notes.md \
    --latest
fi

echo "Published $TAG."
echo "Version file: https://github.com/Yippi846/daily-rip-app/releases/latest/download/version.json"
