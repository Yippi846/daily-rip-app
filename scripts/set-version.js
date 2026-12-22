// Copies the version from app/version.json into the native Android and iOS
// projects, and adds the release signing config to a fresh Android project.
// Run it after `npx cap add/sync` (setup-platforms.sh and build-android.sh
// call it for you).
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
  let text = readFileSync(gradlePath, 'utf8');
  const before = text;
  text = text
    .replace(/versionCode \d+/, `versionCode ${versionCode}`)
    .replace(/versionName "[^"]*"/, `versionName "${version}"`);

  // A fresh `npx cap add android` project has no signing config. Add it from
  // android/keystore.properties when the release key is there. Without a key
  // the release build stays unsigned and build-android.sh stops with an error.
  const propsPath = path.join(root, 'android', 'keystore.properties');
  const keyPath = path.join(root, 'android', 'keystore', 'daily-rip-release.jks');
  if (existsSync(propsPath) && existsSync(keyPath) && !text.includes('signingConfigs')) {
    const props = {};
    for (const line of readFileSync(propsPath, 'utf8').split(/\r?\n/)) {
      const at = line.indexOf('=');
      if (at > 0) props[line.slice(0, at).trim()] = line.slice(at + 1).trim();
    }
    const quote = (value) => String(value ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const signed = `    signingConfigs {
        release {
            storeFile file('${quote(props.storeFile)}')
            storePassword '${quote(props.storePassword)}'
            keyAlias '${quote(props.keyAlias)}'
            keyPassword '${quote(props.keyPassword)}'
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.release`;
    const pattern = /    buildTypes \{\r?\n        release \{/;
    if (pattern.test(text)) {
      text = text.replace(pattern, signed);
      console.log('Android: release signing config added from android/keystore.properties');
    }
  }

  if (text !== before) writeFileSync(gradlePath, text);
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
