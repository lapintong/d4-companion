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
  onAlert: on('alert'),
  onChronoCommand: on('chrono:cmd'),
  onPitScore: on('pit:score'),
  onSettings: on('settings:changed'),
});
