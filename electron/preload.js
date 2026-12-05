'use strict';

// جسر آمن بين الواجهة و Main Process — لا يتم كشف أي كائن Node.js للواجهة.
const { contextBridge, ipcRenderer } = require('electron');

const api = Object.freeze({
  isDesktop: true,
  saveFile(kind, name, content) {
    return ipcRenderer.invoke('mizan:save-file', { kind, name, content });
  },
  openBackupFile() {
    return ipcRenderer.invoke('mizan:open-backup');
  },
  openBackupsFolder() {
    return ipcRenderer.invoke('mizan:open-backups-folder');
  },
  getDataPath() {
    return ipcRenderer.invoke('mizan:get-data-path');
  },
  openExternal(url) {
    return ipcRenderer.invoke('mizan:open-external', url);
  },
  getAppInfo() {
    return ipcRenderer.invoke('mizan:get-app-info');
  },
  savePdf(html) {
    return ipcRenderer.invoke('mizan:save-pdf', html);
  },
  notify(title, body) {
    return ipcRenderer.invoke('mizan:notify', { title, body });
  }
});

contextBridge.exposeInMainWorld('mizanDesktop', api);
