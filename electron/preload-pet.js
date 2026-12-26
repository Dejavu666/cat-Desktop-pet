const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('petAPI', {
  onFastMessage: (cb) => ipcRenderer.on('pet-fast', (_e, str) => cb(str)),
  onConfig: (cb) => ipcRenderer.on('pet-config', (_e, payload) => cb(payload)),
  onAction: (cb) => ipcRenderer.on('pet-action', (_e, payload) => cb(payload)),
  sendReady: () => ipcRenderer.send('pet-ready'),
  updateYarnHitbox: (x, y, r) => ipcRenderer.send('pet-yarn-hitbox', x, y, r),
});
