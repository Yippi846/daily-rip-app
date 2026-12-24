#!/usr/bin/env bash
# Build the Windows desktop app (x64) and zip it.
# Works on Linux, macOS and Windows (Git Bash / WSL).
# Output: dist/DailyRip-Windows-x64.zip
set -euo pipefail

cd "$(dirname "$0")/.."

npx electron-packager . "DailyRip" \
  --platform=win32 \
  --arch=x64 \
  --out=dist/win-build \
  --overwrite \
  --asar \
  --prune=true \
  --app-copyright="Daily Rip" \
  --ignore='^/(android|ios|dist|test|scripts|assets|tools|_ref|serve\.log|win-build\.log|node_modules/\.cache)' \
  --ignore='\.log$' \
  --icon=assets/icon.ico \
  --win32metadata.CompanyName="Daily Rip" \
  --win32metadata.FileDescription="Daily Rip card game" \
  --win32metadata.ProductName="Daily Rip"

rm -f dist/DailyRip-Windows-x64.zip
cd dist/win-build/DailyRip-win32-x64
zip -qr ../../DailyRip-Windows-x64.zip .
cd ../..
echo "Built dist/DailyRip-Windows-x64.zip"
ls -lh DailyRip-Windows-x64.zip
