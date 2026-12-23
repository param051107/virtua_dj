const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('vdjDesktop', {
  isElectron: true,
  platform: process.platform,
  backendUrl: 'http://127.0.0.1:8000',
});
