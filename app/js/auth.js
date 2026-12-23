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
