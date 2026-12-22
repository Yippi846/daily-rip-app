// Update check helpers. Pure functions, shared by the app and the tests.
// No network, no file access, no DOM.

/** Parse "1.2.3" (an optional "v" in front is fine). Returns null when invalid. */
export function parseVersion(value) {
  const text = String(value ?? '').trim().replace(/^v/i, '');
  const match = text.match(/^(\d+)\.(\d+)\.(\d+)(?:[-+][0-9A-Za-z.-]+)?$/);
  if (!match) return null;
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) };
}

/**
 * Compare two version numbers.
 * Returns 1 when a is newer, -1 when a is older, 0 when they are the same.
 * Throws when a version is not valid, so a broken version file can never
 * look like an update.
 */
export function compareVersions(a, b) {
  const left = parseVersion(a);
  const right = parseVersion(b);
  if (!left || !right) throw new Error(`Invalid version: "${!left ? a : b}"`);
  for (const key of ['major', 'minor', 'patch']) {
    if (left[key] !== right[key]) return left[key] > right[key] ? 1 : -1;
  }
  return 0;
}

/** True only when `candidate` is a valid version newer than `current`. */
export function isNewerVersion(candidate, current) {
  try {
    return compareVersions(candidate, current) > 0;
  } catch {
    return false;
  }
}

/** Lower-case SHA-256 hex, or null when the text is not a SHA-256 value. */
export function normalizeSha256(value) {
  const hex = String(value ?? '').trim().toLowerCase().replace(/^sha256:/, '');
  return /^[a-f0-9]{64}$/.test(hex) ? hex : null;
}

/** Compare an expected checksum with an actual one. Missing or bad values never match. */
export function checksumMatches(expected, actual) {
  const left = normalizeSha256(expected);
  const right = normalizeSha256(actual);
  return Boolean(left && right && left === right);
}

/** "1234567" -> "1.2 MB" (for download size text). */
export function formatBytes(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return '';
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(0)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Check that a version file (text or parsed object) has the shape the app needs.
 * Throws a readable error when it does not.
 */
export function parseManifest(raw) {
  let data = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error('The version file is not valid JSON.');
    }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('The version file is empty.');
  }
  if (!parseVersion(data.version)) throw new Error('The version file has no valid version number.');

  let notes = [];
  if (Array.isArray(data.notes)) notes = data.notes.map((line) => String(line).trim()).filter(Boolean);
  else if (typeof data.notes === 'string' && data.notes.trim()) {
    notes = data.notes.split('\n').map((line) => line.replace(/^[-*]\s*/, '').trim()).filter(Boolean);
  }

  const platforms = {};
  const source = data.platforms && typeof data.platforms === 'object' ? data.platforms : {};
  for (const key of Object.keys(source)) {
    const entry = source[key];
    if (!entry || typeof entry !== 'object') continue;
    const url = typeof entry.url === 'string' && /^https:\/\//i.test(entry.url) ? entry.url : null;
    const size = Number(entry.size);
    platforms[key] = {
      url,
      sha256: normalizeSha256(entry.sha256),
      size: Number.isFinite(size) && size > 0 ? size : null,
      note: typeof entry.note === 'string' ? entry.note : null,
    };
  }

  return {
    version: String(data.version).trim().replace(/^v/i, ''),
    released: typeof data.released === 'string' ? data.released : null,
    notes,
    platforms,
  };
}

/**
 * Decide what the app should offer for a manifest on a platform.
 * Returns { state: 'current' | 'available' | 'invalid', version, notes, asset }.
 */
export function evaluateUpdate(rawManifest, currentVersion, platform) {
  let manifest;
  try {
    manifest = parseManifest(rawManifest);
  } catch (error) {
    return { state: 'invalid', version: null, notes: [], asset: null, manifest: null, error: error.message };
  }
  const newer = isNewerVersion(manifest.version, currentVersion);
  return {
    state: newer ? 'available' : 'current',
    version: manifest.version,
    notes: manifest.notes,
    asset: manifest.platforms[platform] ?? null,
    manifest,
    error: null,
  };
}
