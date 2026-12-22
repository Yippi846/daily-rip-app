#!/usr/bin/env bash
# Build the Android APK and copy it to dist/DailyRip-Android.apk.
# When android/keystore.properties and the release key exist, the APK is signed
# with the fixed release key (needed for in-app updates). Otherwise a debug APK
# is built: it installs on a phone, but Android will not accept it as an update
# for a release install.
# Needs: Node.js 20+, Java 21, and the Android SDK (platform 35 + build-tools 35).
# Set JAVA_HOME and ANDROID_HOME first, or export them in your shell.
set -euo pipefail

cd "$(dirname "$0")/.."

: "${JAVA_HOME:?Set JAVA_HOME to a JDK 21 install}"
: "${ANDROID_HOME:?Set ANDROID_HOME to your Android SDK folder}"
export PATH="$JAVA_HOME/bin:$PATH"

npx cap sync android
node scripts/set-version.js
cd android
if [ -f keystore.properties ] && [ -f keystore/daily-rip-release.jks ]; then
  ./gradlew assembleRelease --no-daemon
  cd ..
  mkdir -p dist
  cp android/app/build/outputs/apk/release/app-release.apk dist/DailyRip-Android.apk
  echo "Built dist/DailyRip-Android.apk (signed with the release key)"
else
  echo "No android/keystore.properties or android/keystore/daily-rip-release.jks found."
  echo "Building a debug APK instead. It cannot update a release install."
  ./gradlew assembleDebug --no-daemon
  cd ..
  mkdir -p dist
  cp android/app/build/outputs/apk/debug/app-debug.apk dist/DailyRip-Android.apk
  echo "Built dist/DailyRip-Android.apk (debug key)"
fi
ls -lh dist/DailyRip-Android.apk
