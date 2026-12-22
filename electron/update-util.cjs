// Checksum helpers for the Windows updater. Plain Node, so the tests can use them too.

const crypto = require('node:crypto');
const fs = require('node:fs');

function normalizeHex(value) {
  const hex = String(value ?? '').trim().toLowerCase().replace(/^sha256:/, '');
  return /^[a-f0-9]{64}$/.test(hex) ? hex : null;
}

function sha256Buffer(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

/** SHA-256 of a file as lower-case hex. Reads the file in chunks. */
function sha256File(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('error', reject);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

function checksumMatches(expected, actual) {
  const left = normalizeHex(expected);
  const right = normalizeHex(actual);
  return Boolean(left && right && left === right);
}

/** Check a downloaded file against the checksum from the version file. */
async function verifyFileSha256(filePath, expected) {
  const actual = await sha256File(filePath);
  return { ok: checksumMatches(expected, actual), expected: normalizeHex(expected), actual };
}

module.exports = { normalizeHex, sha256Buffer, sha256File, checksumMatches, verifyFileSha256 };
