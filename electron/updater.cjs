// Windows updater (Electron main process).
// Safe replace, the same way as the Boot Manager app:
//   1. download the new zip to a temp folder and check its SHA-256
//   2. unpack it to a staging folder
//   3. quit the app, rename the running exe to DailyRip.exe.old, copy the new
//      files into the app folder and start the new DailyRip.exe
// The save file lives in %APPDATA%\Daily Rip\save.json, outside the app folder,
// so an update never touches it.

const { app, net } = require('electron');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const AdmZip = require('adm-zip');
const { verifyFileSha256 } = require('./update-util.cjs');

const APP_EXE = 'DailyRip.exe';
const state = { ready: null };

function appDir() {
  return path.dirname(process.execPath);
}

function workRoot() {
  return path.join(os.tmpdir(), 'daily-rip-update');
}

function isWritable(dir) {
  try {
    const probe = path.join(dir, `.daily-rip-write-test-${process.pid}`);
    fs.writeFileSync(probe, 'x');
    fs.unlinkSync(probe);
    return true;
  } catch {
    return false;
  }
}

/** Download the small version file. Returns { ok, text } or { ok: false, error }. */
async function fetchManifest(url) {
  if (!/^https:\/\//i.test(String(url))) return { ok: false, error: 'The update address is not valid.' };
  try {
    const response = await net.fetch(url, { cache: 'no-store' });
    if (!response.ok) {
      return { ok: false, error: `The version file could not be loaded (HTTP ${response.status}).` };
    }
    return { ok: true, text: await response.text() };
  } catch (error) {
    return { ok: false, error: `Could not reach the update server. ${error && error.message ? error.message : ''}`.trim() };
  }
}

/**
 * Download the update zip, check its SHA-256 and unpack it to a staging folder.
 * Returns { ok: true, ready: true, version } or { ok: false, error }.
 */
async function downloadAndStage(entry, version, onProgress) {
  if (!app.isPackaged) return { ok: false, error: 'Updates only work in the installed Windows app.' };
  if (!entry || !entry.url || !entry.sha256) {
    return { ok: false, error: 'The version file has no Windows download for this release.' };
  }
  const dir = appDir();
  if (!isWritable(dir)) {
    return { ok: false, error: 'The app folder is read-only. Download the new version from the releases page instead.' };
  }

  const safeVersion = String(version || 'new').replace(/[^0-9A-Za-z._-]/g, '_');
  const workDir = path.join(workRoot(), safeVersion);
  const zipPath = path.join(workDir, 'update.zip');
  await fsp.rm(workDir, { recursive: true, force: true }).catch(() => {});
  await fsp.mkdir(workDir, { recursive: true });

  try {
    const response = await net.fetch(entry.url, { cache: 'no-store' });
    if (!response.ok || !response.body) {
      throw new Error(`Download failed (HTTP ${response.status}).`);
    }
    const headerSize = Number(response.headers.get('content-length')) || 0;
    const total = headerSize || entry.size || 0;
    const file = fs.createWriteStream(zipPath);
    const reader = response.body.getReader();
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (!file.write(Buffer.from(value))) {
        await new Promise((resolve) => file.once('drain', resolve));
      }
      if (onProgress) {
        onProgress({
          received,
          total,
          percent: total ? Math.min(100, Math.round((received / total) * 100)) : null,
        });
      }
    }
    await new Promise((resolve, reject) => file.end((error) => (error ? reject(error) : resolve())));
  } catch (error) {
    await fsp.rm(workDir, { recursive: true, force: true }).catch(() => {});
    return { ok: false, error: `Download failed. ${error && error.message ? error.message : ''}`.trim() };
  }

  const check = await verifyFileSha256(zipPath, entry.sha256);
  if (!check.ok) {
    await fsp.rm(workDir, { recursive: true, force: true }).catch(() => {});
    return {
      ok: false,
      error: 'The downloaded file failed the security check (SHA-256 mismatch). Nothing was installed.',
    };
  }

  const stageDir = path.join(workDir, 'app');
  try {
    const zip = new AdmZip(zipPath);
    const entries = zip.getEntries();
    for (const item of entries) {
      const name = item.entryName.replace(/\\/g, '/');
      if (name.startsWith('/') || name.split('/').includes('..')) {
        throw new Error('The update file has an unsafe path.');
      }
    }
    if (!entries.some((item) => item.entryName.replace(/\\/g, '/') === APP_EXE)) {
      throw new Error('The update file is not a Daily Rip app.');
    }
    zip.extractAllTo(stageDir, true);
  } catch (error) {
    await fsp.rm(workDir, { recursive: true, force: true }).catch(() => {});
    return { ok: false, error: `The update file could not be opened. ${error && error.message ? error.message : ''}`.trim() };
  }

  await fsp.rm(zipPath, { force: true }).catch(() => {});
  state.ready = { stageDir, workDir, version, appDir: dir, exePath: process.execPath };
  return { ok: true, ready: true, version };
}

/**
 * Write the small replace script and start it. The script waits for this app
 * to exit, renames the old exe to .old, copies the staged files into place,
 * removes the .old exe and starts the new DailyRip.exe.
 */
async function applyAndRestart() {
  const ready = state.ready;
  if (!ready) return { ok: false, error: 'There is no prepared update.' };

  const exeName = path.basename(ready.exePath);
  const scriptPath = path.join(ready.workDir, 'apply-update.cmd');
  const logPath = path.join(ready.workDir, 'apply-update.log');
  const lines = [
    '@echo off',
    'setlocal',
    `set "APP=${ready.appDir}"`,
    `set "STAGE=${ready.stageDir}"`,
    `set "EXE=${exeName}"`,
    `set "LOG=${logPath}"`,
    ':wait',
    `tasklist /FI "PID eq ${process.pid}" 2>nul | find "${process.pid}" >nul`,
    'if not errorlevel 1 (',
    '  ping -n 2 127.0.0.1 >nul',
    '  goto wait',
    ')',
    'if exist "%APP%\\%EXE%" move /Y "%APP%\\%EXE%" "%APP%\\%EXE%.old" >>"%LOG%" 2>&1',
    'robocopy "%STAGE%" "%APP%" /E /IS /IT /NFL /NDL /NJH /NJS /NP >>"%LOG%" 2>&1',
    'if exist "%APP%\\%EXE%.old" del /F /Q "%APP%\\%EXE%.old" >>"%LOG%" 2>&1',
    'start "" "%APP%\\%EXE%"',
    'endlocal',
    'exit /b 0',
  ];
  try {
    await fsp.writeFile(scriptPath, lines.join('\r\n') + '\r\n', 'utf8');
  } catch (error) {
    return { ok: false, error: 'The update script could not be written.' };
  }

  const child = spawn('cmd.exe', ['/d', '/c', scriptPath], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();
  setTimeout(() => app.quit(), 400);
  return { ok: true, restarting: true };
}

/** Remove leftovers from a previous update (old exe, staging folder). Safe to call at startup. */
function cleanupAfterUpdate() {
  if (!app.isPackaged) return;
  const oldExe = path.join(appDir(), `${path.basename(process.execPath)}.old`);
  fs.promises.rm(oldExe, { force: true }).catch(() => {});
  fs.promises.rm(workRoot(), { recursive: true, force: true }).catch(() => {});
}

module.exports = { fetchManifest, downloadAndStage, applyAndRestart, cleanupAfterUpdate };
