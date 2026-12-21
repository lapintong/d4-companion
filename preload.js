const { contextBridge, ipcRenderer } = require('electron');

const on = (channel) => (cb) => {
  const handler = (_e, payload) => cb(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
};

contextBridge.exposeInMainWorld('d4', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  testNotification: () => ipcRenderer.invoke('notify:test'),
  calibrateStart: () => ipcRenderer.invoke('pit:calibrate:start'),
  calibrateSave: (rect) => ipcRenderer.invoke('pit:calibrate:save', rect),
  calibrateClear: () => ipcRenderer.invoke('pit:calibrate:clear'),
  updateInfo: () => ipcRenderer.invoke('update:info'),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  openReleasePage: () => ipcRenderer.invoke('update:openPage'),
  vendorWait: () => ipcRenderer.invoke('vendor:wait'),
  vendorCancel: () => ipcRenderer.invoke('vendor:cancel'),
  vendorCapture: () => ipcRenderer.invoke('vendor:capture'),
  onVendorCapturing: on('vendor:capturing'),
  onVendorResult: on('vendor:result'),
  uniqueStats: (id, lang) => ipcRenderer.invoke('unique:stats', id, lang),
  onUpdateStatus: on('update:status'),
  onUpdateProgress: on('update:progress'),
  onAlert: on('alert'),
  onChronoCommand: on('chrono:cmd'),
  onPitScore: on('pit:score'),
  onSettings: on('settings:changed'),
});
