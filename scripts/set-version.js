// Copies the version from app/version.json into the native Android and iOS
// projects. Run it after `npx cap add/sync` (setup-platforms.sh and
// build-android.sh call it for you).
//
//   versionName  = "1.2.3"
//   versionCode  = 10203  (major * 10000 + minor * 100 + patch; grows with every release)
//
// Usage: node scripts/set-version.js

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const version = JSON.parse(readFileSync(path.join(root, 'app', 'version.json'), 'utf8')).version;
const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(version).trim());
if (!match) {
  console.error(`app/version.json has a bad version: ${version}`);
  process.exit(1);
}
const versionCode = Number(match[1]) * 10000 + Number(match[2]) * 100 + Number(match[3]);

const gradlePath = path.join(root, 'android', 'app', 'build.gradle');
if (existsSync(gradlePath)) {
  const before = readFileSync(gradlePath, 'utf8');
  const after = before
    .replace(/versionCode \d+/, `versionCode ${versionCode}`)
    .replace(/versionName "[^"]*"/, `versionName "${version}"`);
  if (after !== before) writeFileSync(gradlePath, after);
  console.log(`Android: versionName ${version}, versionCode ${versionCode}`);
} else {
  console.log('Android: android/app/build.gradle not found, skipped.');
}

const pbxPath = path.join(root, 'ios', 'App', 'App.xcodeproj', 'project.pbxproj');
if (existsSync(pbxPath)) {
  const before = readFileSync(pbxPath, 'utf8');
  const after = before
    .replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${version};`)
    .replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${versionCode};`);
  if (after !== before) writeFileSync(pbxPath, after);
  console.log(`iOS: MARKETING_VERSION ${version}, CURRENT_PROJECT_VERSION ${versionCode}`);
} else {
  console.log('iOS: ios/App/App.xcodeproj/project.pbxproj not found, skipped.');
}
