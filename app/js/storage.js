// Local save storage. Works on every platform:
// - Windows (Electron): a JSON file in the app's user-data folder (via preload bridge)
// - iPhone/iPad and Android (Capacitor WebView): the WebView's localStorage
// - Browser / tests: localStorage or an in-memory store

export const STORAGE_KEY = 'daily-rip-app-save-v1';

function hasLocalStorage() {
  try {
    return typeof localStorage !== 'undefined' && localStorage !== null;
  } catch {
    return false;
  }
}

/** In-memory storage, used by tests and as a last-resort fallback. */
export function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key, value) {
      data[key] = String(value);
    },
    removeItem(key) {
      delete data[key];
    },
  };
}

/** Pick the best storage for the current platform. */
export function detectStorage() {
  if (typeof window !== 'undefined' && window.dailyRipStore) {
    // Electron preload bridge: synchronous file storage in userData.
    return {
      getItem(key) {
        try {
          return window.dailyRipStore.getItem(key);
        } catch {
          return null;
        }
      },
      setItem(key, value) {
        try {
          window.dailyRipStore.setItem(key, String(value));
        } catch {
          // Ignore disk errors. The game keeps running, the save is just skipped.
        }
      },
      removeItem(key) {
        try {
          window.dailyRipStore.removeItem(key);
        } catch {
          // Ignore.
        }
      },
    };
  }
  if (hasLocalStorage()) return localStorage;
  return memoryStorage();
}
