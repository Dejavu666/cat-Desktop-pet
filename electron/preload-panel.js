const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('panelAPI', {
  getState: () => ipcRenderer.invoke('panel-get-state'),
  onState: (cb) => ipcRenderer.on('panel-state', (_e, st) => cb(st)),
  triggerDigit: (digit) => ipcRenderer.send('panel-digit', digit),
  updateConfig: (patch) => ipcRenderer.send('panel-update', patch),
  selectMonitor: (idx) => ipcRenderer.send('panel-monitor', idx),
  setAutoStart: (enabled) => ipcRenderer.send('panel-autostart', enabled),
  spawnExtra: () => ipcRenderer.send('panel-spawn-extra'),
  hidePanel: () => ipcRenderer.send('panel-hide'),
  quitApp: () => ipcRenderer.send('panel-quit'),
});
