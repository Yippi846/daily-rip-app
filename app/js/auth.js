// Account helpers for the device. The account itself lives on the online
// service (username, hashed password, session token). The device keeps only
// the signed-in username and the session token, never the password, so the
// player stays signed in after reopening the app and can play offline.

import { ONLINE_MESSAGES, validateUsername } from './online.js';

export const AUTH_STORAGE_KEY = 'daily-rip-app-auth-v1';
export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 128;

export const AUTH_OFFLINE_MESSAGE = 'Sign in needs internet. Connect and try again.';

export function validatePassword(raw) {
  const password = String(raw ?? '');
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
    return { ok: false, error: 'password_invalid', message: ONLINE_MESSAGES.password_invalid };
  }
  return { ok: true, password };
}

/** Read the saved session for this device. Returns { username, token } or null. */
export function loadAuth(storage) {
  try {
    const raw = JSON.parse(storage.getItem(AUTH_STORAGE_KEY));
    if (
      raw &&
      typeof raw.username === 'string' &&
      typeof raw.token === 'string' &&
      raw.token.length > 0 &&
      validateUsername(raw.username).ok
    ) {
      return { username: raw.username, token: raw.token };
    }
  } catch {
    // Not saved yet.
  }
  return null;
}

/** Save the session for this device (only after the service accepts it). */
export function saveAuth(storage, { username, token }) {
  const checked = validateUsername(username);
  if (!checked.ok || typeof token !== 'string' || !token) return null;
  const auth = { username: checked.name, token };
  storage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth));
  return auth;
}

/** Forget the saved session on this device. */
export function clearAuth(storage) {
  storage.removeItem(AUTH_STORAGE_KEY);
}

// Progress that was made on this device but is not on the account yet (for
// example offline play before sign out, or an expired session). It waits under
// the player's name and is merged into the account at the next sign in.
export const PENDING_PROGRESS_KEY = 'daily-rip-app-pending-sync-v1';

function normalizeName(name) {
  return String(name ?? '').trim().toLowerCase();
}

function readPending(storage) {
  try {
    const raw = JSON.parse(storage.getItem(PENDING_PROGRESS_KEY));
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

/** Progress waiting to be uploaded for this username, or null. */
export function loadPendingProgress(storage, username) {
  const key = normalizeName(username);
  const map = readPending(storage);
  return map[key] && typeof map[key] === 'object' ? map[key] : null;
}

/** Keep a copy of unsynced progress on this device for this username. */
export function savePendingProgress(storage, username, profile) {
  const key = normalizeName(username);
  if (!key || !profile || typeof profile !== 'object') return false;
  const map = readPending(storage);
  map[key] = profile;
  storage.setItem(PENDING_PROGRESS_KEY, JSON.stringify(map));
  return true;
}

/** Remove the waiting copy after it uploaded to the account. */
export function clearPendingProgress(storage, username) {
  const key = normalizeName(username);
  const map = readPending(storage);
  if (!Object.prototype.hasOwnProperty.call(map, key)) return false;
  delete map[key];
  if (Object.keys(map).length === 0) storage.removeItem(PENDING_PROGRESS_KEY);
  else storage.setItem(PENDING_PROGRESS_KEY, JSON.stringify(map));
  return true;
}
