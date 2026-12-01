// Minimal, explicit bridge between the web app and the Electron shell.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('stageDesktop', {
  isDesktop: true,
  setKeepAwake: (on) => ipcRenderer.send('keep-awake', !!on),
  onMenu: (handler) => {
    const listener = (_e, action) => handler(String(action));
    ipcRenderer.on('menu', listener);
    return () => ipcRenderer.removeListener('menu', listener);
  },
  legacyInfo: () => ipcRenderer.invoke('legacy-info'),
  legacyLoad: () => ipcRenderer.invoke('legacy-load'),
  legacyDone: () => ipcRenderer.invoke('legacy-done'),
});
