// The installed app version and the public update addresses.
// Keep APP_VERSION in sync with app/version.json and package.json (a test checks this).

export const APP_VERSION = '1.31.0';
export const APP_ID = 'com.dailyrip.app';
export const REPO = 'Yippi846/daily-rip-app';

// Always points at the newest GitHub Release on Yippi846/daily-rip-app.
export const UPDATE_MANIFEST_URL = `https://github.com/${REPO}/releases/latest/download/version.json`;
export const RELEASES_URL = `https://github.com/${REPO}/releases/latest`;
export const ANDROID_DOWNLOAD_URL = `https://github.com/${REPO}/releases/latest/download/DailyRip-Android.apk`;
export const WINDOWS_DOWNLOAD_URL = `https://github.com/${REPO}/releases/latest/download/DailyRip-Windows-x64.zip`;
