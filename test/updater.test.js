// Tests for the update check: version comparison, version file parsing,
// SHA-256 checksum checks and version number sync.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

import {
  checksumMatches,
  compareVersions,
  evaluateUpdate,
  formatBytes,
  isNewerVersion,
  normalizeSha256,
  parseManifest,
  parseVersion,
} from '../app/js/updater.js';

const require = createRequire(import.meta.url);
const { sha256Buffer, sha256File, verifyFileSha256 } = require('../electron/update-util.cjs');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (rel) => JSON.parse(readFileSync(path.join(root, rel), 'utf8'));

// A real SHA-256 value to test with (sha256 of the text "abc").
const ABC_HASH = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';

test('parseVersion reads major.minor.patch and rejects other text', () => {
  assert.deepEqual(parseVersion('1.1.0'), { major: 1, minor: 1, patch: 0 });
  assert.deepEqual(parseVersion('v2.10.3'), { major: 2, minor: 10, patch: 3 });
  assert.deepEqual(parseVersion(' 1.2.3-beta.1 '), { major: 1, minor: 2, patch: 3 });
  for (const bad of ['', '1', '1.2', '1.2.x', '1.2.3.4', 'latest', null, undefined, '1..2']) {
    assert.equal(parseVersion(bad), null, `should reject ${JSON.stringify(bad)}`);
  }
});

test('compareVersions orders numbers, not strings', () => {
  assert.equal(compareVersions('1.1.0', '1.1.0'), 0);
  assert.equal(compareVersions('v1.1.0', '1.1.0'), 0);
  assert.equal(compareVersions('1.1.1', '1.1.0'), 1);
  assert.equal(compareVersions('1.1.0', '1.1.1'), -1);
  assert.equal(compareVersions('1.10.0', '1.9.9'), 1, '10 is newer than 9');
  assert.equal(compareVersions('2.0.0', '1.99.99'), 1);
  assert.equal(compareVersions('1.0.0', '0.9.9'), 1);
  assert.equal(compareVersions('1.2.0', '1.10.0'), -1);
});

test('isNewerVersion is false for equal, older or broken versions', () => {
  assert.equal(isNewerVersion('1.1.1', '1.1.0'), true);
  assert.equal(isNewerVersion('1.10.0', '1.9.0'), true);
  assert.equal(isNewerVersion('1.1.0', '1.1.0'), false);
  assert.equal(isNewerVersion('1.0.9', '1.1.0'), false);
  assert.equal(isNewerVersion('', '1.1.0'), false);
  assert.equal(isNewerVersion('newest', '1.1.0'), false);
  assert.equal(isNewerVersion(null, '1.1.0'), false);
  assert.equal(isNewerVersion('1.2', '1.1.0'), false);
});

test('compareVersions throws on a broken version so it can never look like an update', () => {
  assert.throws(() => compareVersions('banana', '1.1.0'), /Invalid version/);
  assert.throws(() => compareVersions('1.1.0', '1.x.0'), /Invalid version/);
});

test('normalizeSha256 accepts only 64 hex digits', () => {
  assert.equal(normalizeSha256(ABC_HASH), ABC_HASH);
  assert.equal(normalizeSha256(ABC_HASH.toUpperCase()), ABC_HASH);
  assert.equal(normalizeSha256(`sha256:${ABC_HASH}`), ABC_HASH);
  for (const bad of ['', 'abc', ABC_HASH.slice(0, 63), `${ABC_HASH}0`, 'z'.repeat(64), null, undefined]) {
    assert.equal(normalizeSha256(bad), null, `should reject ${JSON.stringify(bad)}`);
  }
});

test('checksumMatches compares an expected checksum with an actual one', () => {
  assert.equal(checksumMatches(ABC_HASH, ABC_HASH), true);
  assert.equal(checksumMatches(ABC_HASH.toUpperCase(), ABC_HASH), true);
  assert.equal(checksumMatches(`sha256:${ABC_HASH}`, ABC_HASH), true);
  assert.equal(checksumMatches(ABC_HASH, '0'.repeat(64)), false);
  assert.equal(checksumMatches(ABC_HASH, `${ABC_HASH.slice(0, 63)}0`), false);
  assert.equal(checksumMatches('', ABC_HASH), false);
  assert.equal(checksumMatches(ABC_HASH, ''), false);
  assert.equal(checksumMatches(undefined, undefined), false);
  assert.equal(checksumMatches('not-a-hash', 'not-a-hash'), false);
});

test('sha256Buffer and sha256File match Node crypto', () => {
  const data = Buffer.from('abc');
  assert.equal(sha256Buffer(data), ABC_HASH);
  assert.equal(sha256Buffer(data), createHash('sha256').update(data).digest('hex'));
});

test('verifyFileSha256 accepts a good file and rejects a changed file', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'daily-rip-sha-'));
  try {
    const file = path.join(dir, 'download.zip');
    writeFileSync(file, 'Daily Rip update file');
    const good = createHash('sha256').update('Daily Rip update file').digest('hex');
    assert.equal(await sha256File(file), good);

    const ok = await verifyFileSha256(file, good);
    assert.equal(ok.ok, true);
    assert.equal(ok.actual, good);

    const upper = await verifyFileSha256(file, good.toUpperCase());
    assert.equal(upper.ok, true, 'hex case does not matter');

    const wrong = await verifyFileSha256(file, 'a'.repeat(64));
    assert.equal(wrong.ok, false, 'a different checksum must fail');

    writeFileSync(file, 'Daily Rip update file, changed by 1 byte');
    const tampered = await verifyFileSha256(file, good);
    assert.equal(tampered.ok, false, 'a changed file must fail');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('parseManifest reads a good version file', () => {
  const manifest = parseManifest({
    version: '1.1.0',
    released: '2026-12-22',
    notes: ['First note', 'Second note'],
    platforms: {
      windows: { url: 'https://example.com/app.zip', sha256: ABC_HASH.toUpperCase(), size: 1234 },
      android: { url: 'https://example.com/app.apk', sha256: `sha256:${ABC_HASH}`, size: '4321' },
      ios: { url: 'https://example.com/releases', note: 'Use the App Store.' },
    },
  });
  assert.equal(manifest.version, '1.1.0');
  assert.deepEqual(manifest.notes, ['First note', 'Second note']);
  assert.equal(manifest.platforms.windows.url, 'https://example.com/app.zip');
  assert.equal(manifest.platforms.windows.sha256, ABC_HASH);
  assert.equal(manifest.platforms.windows.size, 1234);
  assert.equal(manifest.platforms.android.sha256, ABC_HASH);
  assert.equal(manifest.platforms.android.size, 4321);
  assert.equal(manifest.platforms.ios.note, 'Use the App Store.');
  assert.equal(manifest.platforms.ios.sha256, null);

  const fromText = parseManifest('{"version":"v2.0.0","notes":"- One\\n- Two"}');
  assert.equal(fromText.version, '2.0.0');
  assert.deepEqual(fromText.notes, ['One', 'Two']);
});

test('parseManifest refuses bad files and unsafe links', () => {
  assert.throws(() => parseManifest('not json'), /not valid JSON/);
  assert.throws(() => parseManifest(''), /not valid JSON/);
  assert.throws(() => parseManifest('[]'), /empty/);
  assert.throws(() => parseManifest(null), /empty/);
  assert.throws(() => parseManifest({ notes: [] }), /no valid version/);
  assert.throws(() => parseManifest({ version: 'banana' }), /no valid version/);

  const manifest = parseManifest({
    version: '1.2.0',
    platforms: {
      windows: { url: 'http://insecure.example/app.zip', sha256: 'nope', size: -5 },
      android: { url: 'javascript:alert(1)', sha256: ABC_HASH },
      bad: 'not an object',
    },
  });
  assert.equal(manifest.platforms.windows.url, null, 'only https links are accepted');
  assert.equal(manifest.platforms.windows.sha256, null, 'a bad sha256 becomes null');
  assert.equal(manifest.platforms.windows.size, null);
  assert.equal(manifest.platforms.android.url, null);
  assert.equal(manifest.platforms.bad, undefined);
  assert.equal(manifest.platforms.linux, undefined);
});

test('evaluateUpdate says current, available or invalid', () => {
  const manifest = {
    version: '1.1.1',
    notes: ['Update test'],
    platforms: {
      windows: { url: 'https://example.com/app.zip', sha256: ABC_HASH, size: 10 },
      android: { url: 'https://example.com/app.apk', sha256: ABC_HASH, size: 10 },
    },
  };
  const newer = evaluateUpdate(JSON.stringify(manifest), '1.1.0', 'windows');
  assert.equal(newer.state, 'available');
  assert.equal(newer.version, '1.1.1');
  assert.deepEqual(newer.notes, ['Update test']);
  assert.equal(newer.asset.url, 'https://example.com/app.zip');

  const same = evaluateUpdate(manifest, '1.1.1', 'android');
  assert.equal(same.state, 'current');
  assert.equal(same.asset.url, 'https://example.com/app.apk');

  const older = evaluateUpdate({ ...manifest, version: '1.0.9' }, '1.1.0', 'ios');
  assert.equal(older.state, 'current');
  assert.equal(older.asset, null, 'no asset for a platform is fine');

  const broken = evaluateUpdate('{oops', '1.1.0', 'windows');
  assert.equal(broken.state, 'invalid');
  assert.equal(broken.manifest, null);
  assert.match(broken.error, /not valid JSON/);
});

test('formatBytes prints short size text', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2 KB');
  assert.equal(formatBytes(5 * 1024 * 1024), '5.0 MB');
  assert.equal(formatBytes(0), '');
  assert.equal(formatBytes('abc'), '');
});

test('the app version is the same in version.js, version.json and package.json', () => {
  const source = readFileSync(path.join(root, 'app/js/version.js'), 'utf8');
  const match = source.match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/);
  assert.ok(match, 'APP_VERSION is missing in app/js/version.js');
  const fromJs = match[1];
  const fromJson = readJson('app/version.json').version;
  const fromPackage = readJson('package.json').version;
  assert.match(fromJs, /^\d+\.\d+\.\d+$/);
  assert.equal(fromJson, fromJs, 'app/version.json must match APP_VERSION');
  assert.equal(fromPackage, fromJs, 'package.json version must match APP_VERSION');
});

test('the app points the updater at the public GitHub releases', () => {
  const source = readFileSync(path.join(root, 'app/js/version.js'), 'utf8');
  assert.match(source, /releases\/latest\/download\/version\.json/);
  assert.match(source, /Yippi846\/daily-rip-app/);
});
