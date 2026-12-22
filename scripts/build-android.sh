#!/usr/bin/env bash
# Build the Android debug APK (installable on any Android phone).
# Needs: Node.js 20+, Java 21, and the Android SDK (platform 35 + build-tools 35).
# Set JAVA_HOME and ANDROID_HOME first, or export them in your shell.
# Output: dist/DailyRip-Android.apk
set -euo pipefail

cd "$(dirname "$0")/.."

: "${JAVA_HOME:?Set JAVA_HOME to a JDK 21 install}"
: "${ANDROID_HOME:?Set ANDROID_HOME to your Android SDK folder}"
export PATH="$JAVA_HOME/bin:$PATH"

npx cap sync android
cd android
./gradlew assembleDebug --no-daemon
cd ..

mkdir -p dist
cp android/app/build/outputs/apk/debug/app-debug.apk dist/DailyRip-Android.apk
echo "Built dist/DailyRip-Android.apk"
ls -lh dist/DailyRip-Android.apk
