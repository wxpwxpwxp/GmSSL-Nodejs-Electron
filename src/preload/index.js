import { contextBridge } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

if (process.contextIsolated) {
  // All of the Node.js APIs are available in the preload process.
  // It has the same sandbox as a Chrome extension.
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
  } catch (error) {
    console.error('Failed to expose electron API:', error)
  }
} else {
  window.electron = electronAPI
}
