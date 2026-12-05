'use strict';

const { app, BrowserWindow, dialog, ipcMain, shell, screen, Notification } = require('electron');
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;

const PRODUCT_AR = 'ميزان';
const PRODUCT = 'Mizan';
const WINDOW_TITLE = 'ميزان | MIZAN';
// مسار ثابت ومتوقع على Linux: ~/.config/mizan
const HOME_DIR = app.getPath('home');
const LEGACY_USER_DATA_DIRS = [
  path.join(HOME_DIR, '.config', 'MOOPX Finance'),
  path.join(HOME_DIR, '.config', 'moopx-finance')
];
const USER_DATA = path.join(HOME_DIR, '.config', 'mizan');
app.setPath('userData', USER_DATA);

/* ترحيل آمن من مجلد قديم محتمل إلى المسار الجديد دون حذف أي شيء */
function migrateLegacyUserData() {
  try {
    if (fs.existsSync(USER_DATA)) return;
    const legacy = LEGACY_USER_DATA_DIRS.find(d => fs.existsSync(d));
    if (!legacy) return;
    fs.mkdirSync(path.dirname(USER_DATA), { recursive: true });
    // نسخ كامل دون حذف المصدر؛ يُتحقق من وجود القاعدة في الواجهة لاحقًا
    fs.cpSync(legacy, USER_DATA, { recursive: true, errorOnExist: false, force: false });
    logError('migration', 'legacy userData copied from ' + legacy + ' to ' + USER_DATA);
  } catch (e) { logError('migration', e); }
}

const BACKUPS_DIR = path.join(USER_DATA, 'backups');
const LOGS_DIR = path.join(USER_DATA, 'logs');
const STATE_FILE = path.join(USER_DATA, 'window-state.json');
const ROOT_DIR = path.join(__dirname, '..');
const INDEX_FILE = path.join(ROOT_DIR, 'src', 'index.html');
const MAX_CONTENT = 50 * 1024 * 1024; // 50MB حد أقصى للملفات

let mainWindow = null;
let stateSaved = false;

/* ------------------------------- تسجيل الأخطاء ------------------------------- */
function logError(scope, err) {
  try {
    fsp.mkdir(LOGS_DIR, { recursive: true }).then(() => {
      const stamp = new Date().toISOString();
      const msg = (err && (err.stack || err.message)) || String(err);
      // لا تسجّل أي بيانات مالية؛ الرسائل التقنية فقط
      fsp.appendFile(path.join(LOGS_DIR, 'error.log'), `[${stamp}] [${scope}] ${msg}\n`, 'utf8').catch(() => {});
    }).catch(() => {});
  } catch (_) {}
}

process.on('uncaughtException', (err) => {
  logError('uncaughtException', err);
  dialog.showErrorBox(WINDOW_TITLE, 'حدث خطأ غير متوقع. سيحاول التطبيق المتابعة بأمان.');
});
process.on('unhandledRejection', (err) => logError('unhandledRejection', err));

/* ------------------------------- حالة النافذة ------------------------------- */
function defaultState() {
  return { width: 1440, height: 900, x: null, y: null, maximized: false, fullScreen: false };
}
function readState() {
  try {
    const raw = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    const d = defaultState();
    return {
      width: Number.isFinite(raw.width) ? Math.max(900, raw.width) : d.width,
      height: Number.isFinite(raw.height) ? Math.max(600, raw.height) : d.height,
      x: Number.isFinite(raw.x) ? raw.x : null,
      y: Number.isFinite(raw.y) ? raw.y : null,
      maximized: !!raw.maximized,
      fullScreen: !!raw.fullScreen
    };
  } catch (e) { return defaultState(); }
}
function clampToDisplay(state) {
  const area = screen.getDisplayMatching({
    x: state.x || 0, y: state.y || 0, width: state.width, height: state.height
  }).workArea;
  const x = state.x == null ? area.x + Math.max(0, Math.floor((area.width - state.width) / 2))
    : Math.min(Math.max(state.x, area.x), area.x + area.width - 160);
  const y = state.y == null ? area.y + Math.max(0, Math.floor((area.height - state.height) / 2))
    : Math.min(Math.max(state.y, area.y), area.y + area.height - 80);
  return { ...state, x, y };
}
function saveState() {
  if (stateSaved || !mainWindow || mainWindow.isDestroyed()) return;
  try {
    const bounds = mainWindow.getBounds();
    const st = {
      width: Math.max(900, bounds.width), height: Math.max(600, bounds.height),
      x: bounds.x, y: bounds.y,
      maximized: mainWindow.isMaximized(), fullScreen: mainWindow.isFullScreen()
    };
    fsp.mkdir(USER_DATA, { recursive: true }).then(() => fsp.writeFile(STATE_FILE, JSON.stringify(st), 'utf8')).catch(e => logError('saveState', e));
    stateSaved = true;
  } catch (e) { logError('saveState', e); }
}
function scheduleSaveState() {
  stateSaved = false;
  clearTimeout(scheduleSaveState._t);
  scheduleSaveState._t = setTimeout(saveState, 350);
}

/* -------------------------------- النافذة -------------------------------- */
function createWindow() {
  const st = clampToDisplay(readState());
  mainWindow = new BrowserWindow({
    x: st.x, y: st.y, width: st.width, height: st.height,
    minWidth: 900, minHeight: 600,
    title: WINDOW_TITLE,
    icon: path.join(ROOT_DIR, 'assets', 'icons', 'icon.png'),
    show: false,
    backgroundColor: '#111614',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      javascript: true,
      spellcheck: false
    }
  });

  mainWindow.once('ready-to-show', () => {
    if (st.maximized) mainWindow.maximize();
    if (st.fullScreen) mainWindow.setFullScreen(true);
    mainWindow.show();
    mainWindow.focus();
  });

  mainWindow.on('resize', scheduleSaveState);
  mainWindow.on('move', scheduleSaveState);
  mainWindow.on('maximize', scheduleSaveState);
  mainWindow.on('unmaximize', scheduleSaveState);
  mainWindow.on('enter-full-screen', scheduleSaveState);
  mainWindow.on('leave-full-screen', scheduleSaveState);
  mainWindow.on('close', () => { clearTimeout(scheduleSaveState._t); saveState(); });
  mainWindow.on('closed', () => { mainWindow = null; });

  // منع أي تنقل أو نافذة خارجية غير مصرّح بها
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url !== INDEX_FILE && !url.startsWith('file://')) {
      event.preventDefault();
      if (isSafeExternal(url)) shell.openExternal(url).catch(e => logError('openExternal', e));
    }
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternal(url)) shell.openExternal(url).catch(e => logError('openExternal', e));
    return { action: 'deny' };
  });

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    logError('render-process-gone', JSON.stringify(details));
    if (mainWindow && !mainWindow.isDestroyed()) {
      dialog.showMessageBox(mainWindow, {
        type: 'error', title: WINDOW_TITLE,
        message: 'توقف محتوى التطبيق بشكل غير متوقع.',
        detail: 'بياناتك محفوظة محليًا ولن تُحذف. هل تريد إعادة تحميل التطبيق؟',
        buttons: ['إعادة التحميل', 'إغلاق']
      }).then(r => {
        if (r.response === 0 && mainWindow && !mainWindow.isDestroyed()) mainWindow.reload();
        else app.quit();
      });
    }
  });

  mainWindow.loadFile(INDEX_FILE).catch(e => {
    logError('loadFile', e);
    dialog.showErrorBox(WINDOW_TITLE, 'تعذّر تحميل واجهة التطبيق. أعد تشغيل التطبيق.');
  });
}

/* ------------------------------- مساعدات IPC ------------------------------- */
function isSafeExternal(raw) {
  try {
    const u = new URL(String(raw));
    return ['http:', 'https:', 'mailto:'].includes(u.protocol);
  } catch (_) { return false; }
}
function trustedSender(event) {
  try {
    const url = event.senderFrame ? event.senderFrame.url : '';
    return url.startsWith('file://') && path.resolve(decodeURIComponent(url.replace(/^file:\/\//, ''))) === INDEX_FILE;
  } catch (_) { return false; }
}
function safeName(name, fallback, ext) {
  let base = path.basename(String(name || fallback));
  base = base.replace(/[^a-zA-Z0-9\u0600-\u06FF._-]+/g, '-').replace(/^\.+/, '').slice(0, 120);
  if (!base) base = fallback;
  if (!base.toLowerCase().endsWith(ext)) base += ext;
  return base;
}

function registerIpc() {
  ipcMain.handle('mizan:save-file', async (event, payload) => {
    if (!trustedSender(event)) throw new Error('unauthorized sender');
    const p = payload || {};
    if (!['backup', 'csv'].includes(p.kind)) throw new Error('invalid kind');
    if (typeof p.content !== 'string' || Buffer.byteLength(p.content) > MAX_CONTENT) throw new Error('invalid content');
    const ext = p.kind === 'csv' ? '.csv' : '.json';
    const name = safeName(p.name, p.kind === 'csv' ? 'export' + ext : 'backup' + ext, ext);
    await fsp.mkdir(BACKUPS_DIR, { recursive: true });
    const res = await dialog.showSaveDialog(mainWindow, {
      title: p.kind === 'csv' ? 'حفظ ملف CSV' : 'حفظ نسخة احتياطية',
      defaultPath: path.join(BACKUPS_DIR, name),
      filters: p.kind === 'csv' ? [{ name: 'CSV', extensions: ['csv'] }] : [{ name: 'JSON', extensions: ['json'] }],
      properties: ['showOverwriteConfirmation']
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    let target = res.filePath;
    if (!target.toLowerCase().endsWith(ext)) target += ext;
    await fsp.writeFile(target, p.content, 'utf8');
    return { ok: true, path: target };
  });

  ipcMain.handle('mizan:open-backup', async (event) => {
    if (!trustedSender(event)) throw new Error('unauthorized sender');
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'استعادة نسخة احتياطية',
      defaultPath: fs.existsSync(BACKUPS_DIR) ? BACKUPS_DIR : app.getPath('home'),
      filters: [{ name: 'JSON', extensions: ['json'] }],
      properties: ['openFile']
    });
    if (res.canceled || !res.filePaths.length) return { ok: false, canceled: true };
    const file = res.filePaths[0];
    if (!/\.json$/i.test(file)) return { ok: false, error: 'invalid extension' };
    const stat = await fsp.stat(file);
    if (stat.size > MAX_CONTENT || stat.size === 0) return { ok: false, error: 'invalid size' };
    const content = await fsp.readFile(file, 'utf8');
    let parsed;
    try { parsed = JSON.parse(content); } catch (_) { return { ok: false, error: 'invalid json' }; }
    // فحص أولي فقط؛ التحقق الكامل يتم في الواجهة عبر validateBackup
    if (!parsed || typeof parsed !== 'object' || typeof parsed.schemaVersion !== 'number' || !parsed.data || typeof parsed.data !== 'object') {
      return { ok: false, error: 'invalid structure' };
    }
    return { ok: true, name: path.basename(file), content };
  });

  ipcMain.handle('mizan:open-backups-folder', async (event) => {
    if (!trustedSender(event)) throw new Error('unauthorized sender');
    await fsp.mkdir(BACKUPS_DIR, { recursive: true });
    const err = await shell.openPath(BACKUPS_DIR);
    return { ok: !err, path: BACKUPS_DIR, error: err || null };
  });

  ipcMain.handle('mizan:get-data-path', async (event) => {
    if (!trustedSender(event)) throw new Error('unauthorized sender');
    return { ok: true, path: USER_DATA, backups: BACKUPS_DIR };
  });

  ipcMain.handle('mizan:open-external', async (event, url) => {
    if (!trustedSender(event)) throw new Error('unauthorized sender');
    if (!isSafeExternal(url)) return { ok: false, error: 'blocked url' };
    try { await shell.openExternal(url); return { ok: true }; }
    catch (e) { logError('openExternal', e); return { ok: false, error: 'open failed' }; }
  });

  ipcMain.handle('mizan:save-pdf', async (event, html) => {
    if (!trustedSender(event)) throw new Error('unauthorized sender');
    if (typeof html !== 'string' || !html.trim() || Buffer.byteLength(html) > MAX_CONTENT) throw new Error('invalid report');
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'حفظ التقرير كملف PDF',
      defaultPath: path.join(app.getPath('documents') || app.getPath('home'), 'mizan_report-' + new Date().toISOString().slice(0, 10) + '.pdf'),
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
      properties: ['showOverwriteConfirmation']
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    let target = res.filePath;
    if (!/\.pdf$/i.test(target)) target += '.pdf';
    // نُظهر التقرير داخل مستند مؤقت ثم نطبع PDF بنفس التنسيق
    const win = new BrowserWindow({ show: false, width: 900, height: 1200, webPreferences: { offscreen: true, nodeIntegration: false, contextIsolation: true } });
    try {
      await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
      const pdf = await win.webContents.printToPDF({ printBackground: true, pageSize: 'A4', marginsType: 1 });
      await fsp.writeFile(target, pdf);
      return { ok: true, path: target };
    } catch (e) { logError('savePdf', e); return { ok: false, error: e.message }; }
    finally { try { win.destroy(); } catch (_) {} }
  });

  ipcMain.handle('mizan:notify', async (event, payload) => {
    if (!trustedSender(event)) throw new Error('unauthorized sender');
    const p = payload || {};
    const title = String(p.title || PRODUCT).slice(0, 120);
    const body = String(p.body || '').slice(0, 300);
    if (!Notification.isSupported()) return { ok: false };
    try { new Notification({ title, body, icon: path.join(ROOT_DIR, 'assets', 'icons', 'icon.png') }).show(); return { ok: true }; }
    catch (e) { logError('notify', e); return { ok: false }; }
  });

  ipcMain.handle('mizan:get-app-info', async (event) => {
    if (!trustedSender(event)) throw new Error('unauthorized sender');
    return { ok: true, name: PRODUCT, version: app.getVersion(), electron: process.versions.electron, schemaVersion: 1 };
  });
}

/* -------------------------------- دورة الحياة -------------------------------- */
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    migrateLegacyUserData();
    fsp.mkdir(BACKUPS_DIR, { recursive: true }).catch(e => logError('mkdir backups', e));
    registerIpc();
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });

  app.on('window-all-closed', () => { saveState(); app.quit(); });
  app.on('before-quit', () => saveState());
}
