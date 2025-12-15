import { contextBridge, ipcRenderer } from 'electron'
import type { DragPoint, HudApi, SystemInfo } from '../src/shared/types'

const hudApi: HudApi = {
  onSystemInfo(callback) {
    const listener = (_event: Electron.IpcRendererEvent, info: SystemInfo) => callback(info)
    ipcRenderer.on('hud:systemInfo', listener)
    return () => ipcRenderer.removeListener('hud:systemInfo', listener)
  },
  dragStart(point: DragPoint) {
    ipcRenderer.send('hud:drag-start', point)
  },
  dragMove(point: DragPoint) {
    ipcRenderer.send('hud:drag-move', point)
  },
  dragEnd() {
    ipcRenderer.send('hud:drag-end')
  },
  close() {
    ipcRenderer.send('hud:close')
  },
}

contextBridge.exposeInMainWorld('hudApi', hudApi)

