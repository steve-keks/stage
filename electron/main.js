import { app, BrowserWindow, Menu, dialog, ipcMain, powerSaveBlocker, protocol, screen, session } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

const APP_NAME = 'Stage';
const DEV = process.argv.includes('--dev');
const DEV_URL = 'http://localhost:5173/';
const ROOT = path.join(import.meta.dirname, '..');
const DIST = path.join(ROOT, 'dist');
const APP_URL = 'app://stage/';

app.setName(APP_NAME);
// isolated profile for automated tests
if (process.env.STAGE_USER_DATA) app.setPath('userData', process.env.STAGE_USER_DATA);
if (process.platform === 'win32') app.setAppUserModelId('de.notenapp.desktop');

// A privileged custom scheme gives the app a stable, secure origin, so the
// IndexedDB library survives restarts (a localhost port could change).
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
]);

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.wasm': 'application/wasm', '.bcmap': 'application/octet-stream', '.pfb': 'application/octet-stream',
  '.ttf': 'font/ttf', '.task': 'application/octet-stream', '.map': 'application/json',
};

function serveApp(request) {
  const url = new URL(request.url);
  let rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
  let file = path.normalize(path.join(DIST, rel || 'index.html'));
  if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
  const body = fs.readFileSync(file);
  return new Response(body, { headers: { 'content-type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream' } });
}

// ---------------- old Notenapp library (one-time migration) ----------------
const legacyDir = () => process.env.STAGE_LEGACY_DIR || path.join(app.getPath('appData'), 'Notenapp', 'library');
const legacyMarker = () => path.join(app.getPath('userData'), 'legacy-migrated.json');

function readLegacy() {
  if (fs.existsSync(legacyMarker())) return null;
  const file = path.join(legacyDir(), 'library.json');
  if (!fs.existsSync(file)) return null;
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

ipcMain.handle('legacy-info', () => {
  const lib = readLegacy();
  return lib && lib.pieces?.length ? { pieces: lib.pieces.length, concerts: lib.concerts?.length ?? 0 } : null;
});
ipcMain.handle('legacy-load', () => {
  const lib = readLegacy();
  if (!lib) return null;
  const pieces = lib.pieces.map((p) => {
    try {
      const buf = fs.readFileSync(path.join(legacyDir(), 'pdfs', p.filename));
      return { id: p.id, title: p.title, composer: p.composer ?? '', originalName: p.originalName ?? '', pdf: buf };
    } catch { return null; }
  }).filter(Boolean);
  return { pieces, concerts: lib.concerts ?? [] };
});
ipcMain.handle('legacy-done', () => {
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  fs.writeFileSync(legacyMarker(), JSON.stringify({ at: new Date().toISOString() }));
});

// ---------------- keep awake ----------------
let blockerId = null;
ipcMain.on('keep-awake', (_e, on) => {
  if (on && blockerId === null) blockerId = powerSaveBlocker.start('prevent-display-sleep');
  if (!on && blockerId !== null) { powerSaveBlocker.stop(blockerId); blockerId = null; }
});

// ---------------- window ----------------
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let win = null;
  const stateFile = () => path.join(app.getPath('userData'), 'window-state.json');

  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });

  const loadState = () => {
    try {
      const s = JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
      const onScreen = screen.getAllDisplays().some(({ workArea: a }) =>
        s.x < a.x + a.width && s.x + s.width > a.x && s.y < a.y + a.height && s.y + s.height > a.y);
      return onScreen ? s : { width: s.width, height: s.height, maximized: s.maximized };
    } catch {
      return { width: 1280, height: 880 };
    }
  };
  const saveState = () => {
    if (!win || win.isDestroyed()) return;
    try { fs.writeFileSync(stateFile(), JSON.stringify({ ...win.getNormalBounds(), maximized: win.isMaximized() })); } catch { /* ignore */ }
  };

  const send = (action) => win?.webContents.send('menu', action);

  // menu texts; the renderer reports its language (setting or system) via 'set-language'
  const MENU = {
    en: {
      file: 'File', import: 'Import PDFs…', scan: 'Scan with camera…', exportBackup: 'Export backup…', importBackup: 'Import backup…', exit: 'Exit',
      go: 'Go', library: 'Library', setlists: 'Setlists', settings: 'Settings',
      view: 'View', fullscreen: 'Full screen', zoomIn: 'Zoom in', zoomOut: 'Zoom out', actual: 'Actual size', reload: 'Reload',
      help: 'Help', manual: 'User manual', about: `About ${APP_NAME}`,
      aboutText: 'Sheet music reader for practice and live performance.\nYour library is stored locally on this computer.',
    },
    de: {
      file: 'Datei', import: 'PDFs importieren …', scan: 'Mit Kamera scannen …', exportBackup: 'Sicherung exportieren …', importBackup: 'Sicherung importieren …', exit: 'Beenden',
      go: 'Gehe zu', library: 'Bibliothek', setlists: 'Setlisten', settings: 'Einstellungen',
      view: 'Ansicht', fullscreen: 'Vollbild', zoomIn: 'Vergrößern', zoomOut: 'Verkleinern', actual: 'Originalgröße', reload: 'Neu laden',
      help: 'Hilfe', manual: 'Benutzerhandbuch', about: `Über ${APP_NAME}`,
      aboutText: 'Notenleser für Probe und Auftritt.\nDeine Bibliothek wird lokal auf diesem Computer gespeichert.',
    },
  };
  let menuLang = 'de'; // default language; the renderer reports changes via 'set-language'

  function buildMenu() {
    const m = MENU[menuLang];
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      {
        label: m.file,
        submenu: [
          { label: m.import, accelerator: 'CmdOrCtrl+O', click: () => send('import') },
          { label: m.scan, click: () => send('scan') },
          { type: 'separator' },
          { label: m.exportBackup, accelerator: 'CmdOrCtrl+S', click: () => send('backup-export') },
          { label: m.importBackup, click: () => send('backup-import') },
          { type: 'separator' },
          { role: 'quit', label: m.exit },
        ],
      },
      {
        label: m.go,
        submenu: [
          { label: m.library, accelerator: 'CmdOrCtrl+1', click: () => send('go:/library') },
          { label: m.setlists, accelerator: 'CmdOrCtrl+2', click: () => send('go:/setlists') },
          { label: m.settings, accelerator: 'CmdOrCtrl+,', click: () => send('go:/settings') },
        ],
      },
      {
        label: m.view,
        submenu: [
          { role: 'togglefullscreen', label: m.fullscreen, accelerator: 'F11' },
          { type: 'separator' },
          { role: 'zoomIn', label: m.zoomIn },
          { role: 'zoomOut', label: m.zoomOut },
          { role: 'resetZoom', label: m.actual },
          { type: 'separator' },
          { role: 'reload', label: m.reload },
          ...(app.isPackaged ? [] : [{ role: 'toggleDevTools' }]),
        ],
      },
      {
        label: m.help,
        submenu: [{
          label: m.manual,
          accelerator: 'F1',
          click: () => send('go:/help'),
        }, { type: 'separator' }, {
          label: m.about,
          click: () => dialog.showMessageBox(win, {
            type: 'info',
            message: `${APP_NAME} ${app.getVersion()}`,
            detail: m.aboutText,
          }),
        }],
      },
    ]));
  }

  ipcMain.on('set-language', (_e, lang) => {
    const next = lang === 'de' ? 'de' : 'en';
    if (next === menuLang) return;
    menuLang = next;
    buildMenu();
  });

  function createWindow() {
    const state = loadState();
    win = new BrowserWindow({
      ...state,
      minWidth: 640,
      minHeight: 480,
      backgroundColor: '#16130f',
      title: APP_NAME,
      icon: path.join(ROOT, 'build', 'icon.png'),
      show: false,
      webPreferences: {
        preload: path.join(import.meta.dirname, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false,
      },
    });
    if (state.maximized) win.maximize();
    win.once('ready-to-show', () => win.show());

    const origin = DEV ? DEV_URL : APP_URL;
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(origin)) e.preventDefault(); });
    win.on('close', saveState);
    win.on('closed', () => { win = null; });
    win.loadURL(origin);
  }

  app.whenReady().then(() => {
    protocol.handle('app', serveApp);
    // camera (scan + face gestures), full screen, wake lock: only ever our own pages are loaded
    const ours = (url) => url.startsWith(APP_URL) || (DEV && url.startsWith(DEV_URL));
    session.defaultSession.setPermissionRequestHandler((wc, _perm, cb) => cb(ours(wc.getURL())));
    session.defaultSession.setPermissionCheckHandler((wc) => !!wc && ours(wc.getURL()));
    if (!DEV && !fs.existsSync(path.join(DIST, 'index.html'))) {
      dialog.showErrorBox(APP_NAME, 'The app has not been built yet. Run "npm start" (it builds first).');
      app.exit(1);
      return;
    }
    buildMenu();
    createWindow();
  });

  app.on('window-all-closed', () => app.quit());
}
