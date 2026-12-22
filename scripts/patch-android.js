// Adds the Daily Rip Android updater files to the Android project.
// The android/ folder is not stored in git; `npx cap add android` makes a stock
// Capacitor project without the updater. Run this after `npx cap add/sync
// android` (setup-platforms.sh and build-android.sh call it for you).
//
// It writes:
//   android/app/src/main/java/<appId>/UpdaterPlugin.java   (from native/android)
//   android/app/src/main/java/<appId>/MainActivity.java    (from native/android)
//   <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" /> in the manifest
//   the "updates" folder entry in res/xml/file_paths.xml (for the FileProvider)
//
// Usage: node scripts/patch-android.js

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const gradlePath = path.join(root, 'android', 'app', 'build.gradle');
if (!existsSync(gradlePath)) {
  console.log('Android: android/ project not found, skipped.');
  process.exit(0);
}

const config = JSON.parse(readFileSync(path.join(root, 'capacitor.config.json'), 'utf8'));
const appId = config.appId || 'com.dailyrip.app';
const mainDir = path.join(root, 'android', 'app', 'src', 'main');
const javaDir = path.join(mainDir, 'java', ...appId.split('.'));
const nativeDir = path.join(root, 'native', 'android');
mkdirSync(javaDir, { recursive: true });

for (const name of ['UpdaterPlugin.java', 'MainActivity.java']) {
  const source = readFileSync(path.join(nativeDir, name), 'utf8').replace(/^package .*;/m, `package ${appId};`);
  const target = path.join(javaDir, name);
  if (!existsSync(target) || readFileSync(target, 'utf8') !== source) {
    writeFileSync(target, source);
    console.log(`Android: wrote ${path.relative(root, target)}`);
  }
}

const manifestPath = path.join(mainDir, 'AndroidManifest.xml');
let manifest = readFileSync(manifestPath, 'utf8');
if (!manifest.includes('REQUEST_INSTALL_PACKAGES')) {
  manifest = manifest.replace(
    '</manifest>',
    '    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n</manifest>',
  );
  writeFileSync(manifestPath, manifest);
  console.log('Android: AndroidManifest.xml: added REQUEST_INSTALL_PACKAGES');
}

const pathsPath = path.join(mainDir, 'res', 'xml', 'file_paths.xml');
if (existsSync(pathsPath)) {
  let xml = readFileSync(pathsPath, 'utf8');
  if (!xml.includes('external-files-path')) {
    xml = xml.replace('</paths>', '    <external-files-path name="updates" path="updates/" />\n</paths>');
    writeFileSync(pathsPath, xml);
    console.log('Android: res/xml/file_paths.xml: added the updates folder');
  }
}

console.log('Android: updater files are in place.');
