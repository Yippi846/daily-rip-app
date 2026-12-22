// Builds dist/version.json (the small file apps read to find a new version)
// and dist/release-notes.md from the version in app/version.json and the
// built packages in dist/. Run it after build-windows.sh and build-android.sh.
//
// Usage: node scripts/make-manifest.js

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = 'Yippi846/daily-rip-app';
const versionFile = JSON.parse(readFileSync(path.join(root, 'app', 'version.json'), 'utf8'));
const version = versionFile.version;
const tag = `v${version}`;
const base = `https://github.com/${repo}/releases/download/${tag}`;

function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

function asset(fileName) {
  const file = path.join(root, 'dist', fileName);
  if (!existsSync(file)) {
    console.error(`Missing dist/${fileName}. Build it first (see README).`);
    process.exit(1);
  }
  return { url: `${base}/${fileName}`, sha256: sha256(file), size: statSync(file).size };
}

const notesFile = path.join(root, 'release-notes', `${version}.md`);
let notes = [`Daily Rip ${version} is ready.`];
if (existsSync(notesFile)) {
  notes = readFileSync(notesFile, 'utf8')
    .split('\n')
    .map((line) => line.replace(/^[-*]\s*/, '').trim())
    .filter((line) => line && !line.startsWith('#'));
}

const manifest = {
  version,
  released: new Date().toISOString().slice(0, 10),
  notes,
  platforms: {
    windows: asset('DailyRip-Windows-x64.zip'),
    android: asset('DailyRip-Android.apk'),
    ios: {
      url: `https://github.com/${repo}/releases/latest`,
      note: 'On iPhone and iPad, updates come from the App Store or TestFlight.',
    },
  },
};

mkdirSync(path.join(root, 'dist'), { recursive: true });
writeFileSync(path.join(root, 'dist', 'version.json'), JSON.stringify(manifest, null, 2) + '\n');
writeFileSync(
  path.join(root, 'dist', 'release-notes.md'),
  `# Daily Rip ${version}\n\n` + notes.map((line) => `- ${line}`).join('\n') + '\n',
);

console.log(`Wrote dist/version.json for version ${version}`);
console.log(`  Windows: ${manifest.platforms.windows.url}`);
console.log(`  Android: ${manifest.platforms.android.url}`);
