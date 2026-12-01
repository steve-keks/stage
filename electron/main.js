import { app, BrowserWindow, Menu, dialog, shell, screen } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { startServer } from '../server.js';

const APP_NAME = 'Notenapp';
const PREFERRED_PORT = 47813; // fixed port keeps per-origin settings (localStorage) stable between launches

app.setName(APP_NAME);
if (process.platform === 'win32') app.setAppUserModelId('de.notenapp.desktop');

// Only one instance: a second launch just focuses the existing window.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let win = null;
  let baseUrl = null;
  const dataDir = path.join(app.getPath('userData'), 'library');
  const stateFile = path.join(app.getPath('userData'), 'window-state.json');

  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });

  // ---------- window state ----------
  function loadWindowState() {
    try {
      const s = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
      const visible = screen.getAllDisplays().some((d) => {
        const a = d.workArea;
        return s.x < a.x + a.width && s.x + s.width > a.x && s.y < a.y + a.height && s.y + s.height > a.y;
      });
      return visible ? s : { width: s.width, height: s.height, maximized: s.maximized };
    } catch {
      return { width: 1280, height: 860 };
    }
  }
  function saveWindowState() {
    if (!win || win.isDestroyed()) return;
    const b = win.getNormalBounds();
    try {
      fs.writeFileSync(stateFile, JSON.stringify({ ...b, maximized: win.isMaximized() }));
    } catch { /* ignore */ }
  }

  // ---------- server ----------
  async function boot() {
    try {
      ({ url: baseUrl } = await startServer({ port: PREFERRED_PORT, dataDir }));
    } catch (err) {
      if (err.code !== 'EADDRINUSE') throw err;
      ({ url: baseUrl } = await startServer({ port: 0, dataDir }));
    }
  }

  // ---------- menu actions ----------
  async function importPdfs() {
    const res = await dialog.showOpenDialog(win, {
      title: 'Import sheet music',
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
      properties: ['openFile', 'multiSelections'],
    });
    if (res.canceled || !res.filePaths.length) return;
    const fd = new FormData();
    for (const p of res.filePaths) {
      fd.append('files', new Blob([fs.readFileSync(p)], { type: 'application/pdf' }), path.basename(p));
    }
    const r = await fetch(`${baseUrl}/api/pieces`, { method: 'POST', body: fd });
    if (!r.ok) {
      dialog.showErrorBox('Import failed', `The server answered: ${r.status} ${r.statusText}`);
      return;
    }
    await win.loadURL(`${baseUrl}/#/library`);
  }

  async function backupLibrary() {
    const stamp = new Date().toISOString().slice(0, 10);
    const res = await dialog.showSaveDialog(win, {
      title: 'Back up library',
      defaultPath: path.join(app.getPath('documents'), `Notenapp-Backup-${stamp}`),
      buttonLabel: 'Create backup folder',
    });
    if (res.canceled || !res.filePath) return;
    if (fs.existsSync(res.filePath)) {
      dialog.showErrorBox('Backup', 'That folder already exists. Please choose a new name.');
      return;
    }
    fs.cpSync(dataDir, res.filePath, { recursive: true });
    const open = await dialog.showMessageBox(win, {
      type: 'info',
      message: 'Backup created',
      detail: res.filePath,
      buttons: ['OK', 'Show folder'],
    });
    if (open.response === 1) shell.openPath(res.filePath);
  }

  async function restoreLibrary() {
    const res = await dialog.showOpenDialog(win, {
      title: 'Choose a Notenapp backup folder',
      properties: ['openDirectory'],
    });
    if (res.canceled || !res.filePaths.length) return;
    const src = res.filePaths[0];
    if (!fs.existsSync(path.join(src, 'library.json'))) {
      dialog.showErrorBox('Restore', 'This folder is not a Notenapp backup (library.json is missing).');
      return;
    }
    const ok = await dialog.showMessageBox(win, {
      type: 'warning',
      message: 'Replace the current library with this backup?',
      detail: 'All sheets and concerts currently in the app will be replaced. Notenapp restarts afterwards.',
      buttons: ['Cancel', 'Replace and restart'],
      defaultId: 0,
      cancelId: 0,
    });
    if (ok.response !== 1) return;
    fs.rmSync(dataDir, { recursive: true, force: true });
    fs.cpSync(src, dataDir, { recursive: true });
    app.relaunch();
    app.exit(0);
  }

  function buildMenu() {
    const template = [
      {
        label: 'File',
        submenu: [
          { label: 'Import PDFs…', accelerator: 'CmdOrCtrl+O', click: importPdfs },
          { type: 'separator' },
          { label: 'Back up library…', click: backupLibrary },
          { label: 'Restore from backup…', click: restoreLibrary },
          { label: 'Open library folder', click: () => shell.openPath(dataDir) },
          { type: 'separator' },
          { role: 'quit', label: 'Exit' },
        ],
      },
      {
        label: 'Go',
        submenu: [
          { label: 'Library', accelerator: 'CmdOrCtrl+1', click: () => win.loadURL(`${baseUrl}/#/library`) },
          { label: 'Concerts', accelerator: 'CmdOrCtrl+2', click: () => win.loadURL(`${baseUrl}/#/concerts`) },
        ],
      },
      {
        label: 'View',
        submenu: [
          { role: 'togglefullscreen', label: 'Full screen', accelerator: 'F11' },
          { type: 'separator' },
          { role: 'zoomIn', label: 'Zoom in' },
          { role: 'zoomOut', label: 'Zoom out' },
          { role: 'resetZoom', label: 'Actual size' },
          { type: 'separator' },
          { role: 'reload', label: 'Reload' },
          ...(app.isPackaged ? [] : [{ role: 'toggleDevTools' }]),
        ],
      },
      {
        label: 'Help',
        submenu: [
          {
            label: 'Keyboard shortcuts',
            click: () => dialog.showMessageBox(win, {
              type: 'info',
              message: 'Viewer shortcuts',
              detail: [
                '→ ↓ PageDown Space Enter — next page / next piece',
                '← ↑ PageUp Backspace — previous page',
                'Home — first page of current piece',
                'T — one page / two pages / auto',
                'F — full screen viewer',
                'Esc — leave viewer',
                '',
                'Bluetooth page-turner pedals that send arrow or PageUp/PageDown keys work too.',
              ].join('\n'),
            }),
          },
          {
            label: `About ${APP_NAME}`,
            click: () => dialog.showMessageBox(win, {
              type: 'info',
              message: `${APP_NAME} ${app.getVersion()}`,
              detail: `Sheet music library and concert viewer.\n\nLibrary folder:\n${dataDir}`,
            }),
          },
        ],
      },
    ];
    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
  }

  // ---------- window ----------
  function createWindow() {
    const state = loadWindowState();
    win = new BrowserWindow({
      ...state,
      minWidth: 640,
      minHeight: 480,
      backgroundColor: '#f6f4ef',
      title: APP_NAME,
      icon: path.join(import.meta.dirname, '..', 'build', 'icon.png'),
      show: false,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false,
      },
    });
    if (state.maximized) win.maximize();
    win.once('ready-to-show', () => win.show());

    // Keep navigation inside the app; open anything else in the default browser.
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:/.test(url) && !url.startsWith(baseUrl)) shell.openExternal(url);
      return { action: 'deny' };
    });
    win.webContents.on('will-navigate', (e, url) => {
      if (!url.startsWith(baseUrl)) e.preventDefault();
    });

    win.on('close', saveWindowState);
    win.on('closed', () => { win = null; });
    win.loadURL(`${baseUrl}/#/library`);
  }

  app.whenReady().then(async () => {
    try {
      await boot();
    } catch (err) {
      dialog.showErrorBox(`${APP_NAME} could not start`, String(err?.stack || err));
      app.exit(1);
      return;
    }
    buildMenu();
    createWindow();
  });

  app.on('window-all-closed', () => app.quit());
}
