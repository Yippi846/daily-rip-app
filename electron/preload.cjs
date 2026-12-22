// Preload: gives the game a small synchronous key/value store saved as JSON
// in the app's user-data folder. This keeps progress after app updates and
// after the Windows app is closed.

const { contextBridge, ipcRenderer } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const savePath = ipcRenderer.sendSync('daily-rip:save-path');
let cache = null;

function readAll() {
  if (cache) return cache;
  try {
    const parsed = JSON.parse(fs.readFileSync(savePath, 'utf8'));
    cache = parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    cache = {};
  }
  return cache;
}

function writeAll() {
  try {
    fs.mkdirSync(path.dirname(savePath), { recursive: true });
    fs.writeFileSync(savePath, JSON.stringify(readAll()));
  } catch {
    // Disk errors must never crash the game.
  }
}

contextBridge.exposeInMainWorld('dailyRipStore', {
  getItem(key) {
    const all = readAll();
    return Object.prototype.hasOwnProperty.call(all, key) ? String(all[key]) : null;
  },
  setItem(key, value) {
    readAll()[key] = String(value);
    writeAll();
  },
  removeItem(key) {
    delete readAll()[key];
    writeAll();
  },
});
