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
  charsList: () => ipcRenderer.invoke('chars:list'),
  charsPictures: (id) => ipcRenderer.invoke('chars:pictures', id),
  charsSave: (patch) => ipcRenderer.invoke('chars:save', patch),
  charsSetItem: (id, slot, item, image, kind) => ipcRenderer.invoke('chars:setItem', id, slot, item, image, kind),
  charsSavePart: (id, part, value) => ipcRenderer.invoke('chars:savePart', id, part, value),
  charsRemove: (id) => ipcRenderer.invoke('chars:remove', id),
  charsWait: (kind, backToGame, note, rest, which) => ipcRenderer.invoke('chars:wait', kind, backToGame, note, rest, which),
  charsCancel: () => ipcRenderer.invoke('chars:cancel'),
  charsCapture: (kind, rest, which) => ipcRenderer.invoke('chars:capture', kind, rest, which),
  charsSites: () => ipcRenderer.invoke('chars:sites'),
  charsExport: (id, site) => ipcRenderer.invoke('chars:export', id, site),
  charsShowExport: () => ipcRenderer.invoke('chars:showExport'),
  onCharsCapturing: on('chars:capturing'),
  onCharsResult: on('chars:result'),
  uniqueStats: (id, lang) => ipcRenderer.invoke('unique:stats', id, lang),
  onUpdateStatus: on('update:status'),
  onUpdateProgress: on('update:progress'),
  onAlert: on('alert'),
  onChronoCommand: on('chrono:cmd'),
  onPitScore: on('pit:score'),
  onSettings: on('settings:changed'),
});
