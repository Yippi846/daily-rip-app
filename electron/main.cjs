// Electron entry point for the Windows desktop app.
// Serves the game files from a private app:// scheme so ES modules and
// localStorage work, and keeps the window simple and flat.

const { app, BrowserWindow, Menu, ipcMain, protocol, net, shell } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const updater = require('./updater.cjs');

const APP_ROOT = path.join(__dirname, '..', 'app');
const SAVE_FILE = () => path.join(app.getPath('userData'), 'save.json');

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
  },
]);

function createWindow() {
  const win = new BrowserWindow({
    width: 1180,
    height: 860,
    minWidth: 420,
    minHeight: 620,
    backgroundColor: '#0b0c0f',
    title: 'Daily Rip',
    icon: path.join(__dirname, '..', 'app', 'icons', 'icon-512.png'),
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  win.once('ready-to-show', () => win.show());
  win.loadURL('app://dailyrip/index.html');

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
}

ipcMain.on('daily-rip:save-path', (event) => {
  event.returnValue = SAVE_FILE();
});

// Updater: the app only downloads or installs after the user says yes.
ipcMain.handle('updater:fetch', (_event, url) => updater.fetchManifest(url));

ipcMain.handle('updater:download', (event, payload) => {
  const { entry, version } = payload || {};
  return updater.downloadAndStage(entry, version, (progress) => {
    if (!event.sender.isDestroyed()) event.sender.send('updater:progress', progress);
  });
});

ipcMain.handle('updater:install', () => updater.applyAndRestart());

app.whenReady().then(() => {
  protocol.handle('app', (request) => {
    const url = new URL(request.url);
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
    const filePath = path.normalize(path.join(APP_ROOT, rel));
    if (!filePath.startsWith(APP_ROOT)) {
      return new Response('Not found', { status: 404 });
    }
    return net.fetch(pathToFileURL(filePath).toString());
  });

  Menu.setApplicationMenu(null);
  updater.cleanupAfterUpdate();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
