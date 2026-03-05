'use strict'

/**
 * Preload script — runs in the renderer process before web content loads.
 * Exposes a minimal, safe API to the renderer via contextBridge.
 *
 * The renderer can call:
 *   window.electron.getBackendUrl()  → Promise<string>  e.g. "http://127.0.0.1:52341"
 */

const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electron', {
  /**
   * Ask the main process what URL the backend is running on.
   * Cached in utils.ts after the first call.
   */
  getBackendUrl: () => ipcRenderer.invoke('get-backend-url'),
})
