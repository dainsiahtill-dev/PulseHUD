import { app, BrowserWindow, ipcMain, Menu, screen, Tray, nativeImage } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import si from 'systeminformation'
import type { DragPoint, SystemInfo } from '../src/shared/types'

const HUD_WIDTH = 480
const HUD_HEIGHT = 42
const UPDATE_MS = 500
const NET_SAMPLE_MS = 2500
const NET_AVG_SAMPLES = 3

let hudWindow: BrowserWindow | null = null
let pollTimer: NodeJS.Timeout | null = null
let netSampleTimer: NodeJS.Timeout | null = null
let tray: Tray | null = null
let isQuitting = false

type DragState = { startMouse: DragPoint; startBounds: Electron.Rectangle }
let dragState: DragState | null = null

let netIface: string | undefined
let lastNetIface: string | undefined
let lastNetSample: { rx: number; tx: number; ts: number } | null = null
let netSamplingInFlight = false
let netRateSamples: Array<{ netDown: number; netUp: number }> = []
let netRate: { netDown: number; netUp: number } = { netDown: 0, netUp: 0 }

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function getTopCenterPosition(width: number, height: number) {
  const { workArea } = screen.getPrimaryDisplay()
  const x = Math.round(workArea.x + (workArea.width - width) / 2)
  const y = Math.round(workArea.y + 8)
  return { x, y }
}

function showWindowInactive(win: BrowserWindow) {
  const showInactive = (win as unknown as { showInactive?: () => void }).showInactive
  if (typeof showInactive === 'function') showInactive.call(win)
  else win.show()
}

function ensureHudWindow() {
  if (hudWindow && !hudWindow.isDestroyed()) return hudWindow
  hudWindow = createHudWindow()
  return hudWindow
}

function isHudVisible() {
  return Boolean(hudWindow && !hudWindow.isDestroyed() && hudWindow.isVisible())
}

function showHudWindow() {
  const win = ensureHudWindow()
  if (win.isMinimized()) win.restore()
  showWindowInactive(win)
  win.setAlwaysOnTop(true, 'screen-saver')
  updateTrayMenu()
}

function hideHudWindow() {
  if (!hudWindow || hudWindow.isDestroyed()) return
  hudWindow.hide()
  updateTrayMenu()
}

function toggleHudWindow() {
  if (isHudVisible()) hideHudWindow()
  else showHudWindow()
}

function resolveTrayImage() {
  const candidates = [
    path.join(app.getAppPath(), 'build', 'icon.ico'),
    path.join(app.getAppPath(), 'build', 'icon.png'),
    path.join(process.cwd(), 'build', 'icon.ico'),
    path.join(process.cwd(), 'build', 'icon.png'),
  ]

  for (const candidate of candidates) {
    try {
      if (!fs.existsSync(candidate)) continue
      const img = nativeImage.createFromPath(candidate)
      if (!img.isEmpty()) return img
    } catch {
      // ignore
    }
  }

  return nativeImage.createEmpty()
}

function updateTrayMenu() {
  if (!tray) return
  const visible = isHudVisible()
  const menu = Menu.buildFromTemplate([
    {
      label: visible ? 'Hide PulseHUD' : 'Show PulseHUD',
      click: () => toggleHudWindow(),
    },
    {
      label: 'Reset Position',
      click: () => {
        const win = ensureHudWindow()
        const { x, y } = getTopCenterPosition(HUD_WIDTH, HUD_HEIGHT)
        win.setPosition(x, y, false)
        showWindowInactive(win)
      },
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        isQuitting = true
        app.quit()
      },
    },
  ])

  tray.setContextMenu(menu)
}

function createTray() {
  if (tray) return tray

  const img = resolveTrayImage()
  tray = new Tray(img)
  tray.setToolTip('PulseHUD')

  tray.on('click', () => toggleHudWindow())

  updateTrayMenu()
  return tray
}

function createHudWindow() {
  const win = new BrowserWindow({
    width: HUD_WIDTH,
    height: HUD_HEIGHT,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    hasShadow: false,
    show: false,
    fullscreenable: false,
    maximizable: false,
    minimizable: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  win.setMenuBarVisibility(false)
  win.setAlwaysOnTop(true, 'screen-saver')

  try {
    const setBackgroundMaterial = (win as unknown as { setBackgroundMaterial?: (m: string) => void })
      .setBackgroundMaterial
    setBackgroundMaterial?.('acrylic')
  } catch {
    // ignore
  }

  const { x, y } = getTopCenterPosition(HUD_WIDTH, HUD_HEIGHT)
  win.setPosition(x, y, false)

  const devUrl = process.env.VITE_DEV_SERVER_URL
  if (devUrl) win.loadURL(devUrl).catch(() => undefined)
  else win.loadFile(path.join(__dirname, '../dist/index.html')).catch(() => undefined)

  win.once('ready-to-show', () => {
    showWindowInactive(win)
  })

  win.on('close', (event) => {
    if (isQuitting) return
    event.preventDefault()
    win.hide()
    updateTrayMenu()
  })

  win.on('show', () => updateTrayMenu())
  win.on('hide', () => updateTrayMenu())

  win.on('closed', () => {
    hudWindow = null
    updateTrayMenu()
  })

  return win
}

async function resolveNetworkInterface() {
  if (netIface) return netIface
  try {
    const ifaces = (await si.networkInterfaces()) as unknown as any[]
    const candidate =
      ifaces.find((i) => i?.operstate === 'up' && i?.internal === false) ??
      ifaces.find((i) => i?.internal === false) ??
      ifaces[0]
    netIface = candidate?.iface
  } catch {
    netIface = undefined
  }
  return netIface
}

async function sampleNetworkRates() {
  if (netSamplingInFlight) return
  netSamplingInFlight = true

  try {
    const iface = await resolveNetworkInterface()
    if (iface !== lastNetIface) {
      lastNetIface = iface
      lastNetSample = null
      netRateSamples = []
      netRate = { netDown: 0, netUp: 0 }
    }

    const net = await si.networkStats(iface)
    const net0 = Array.isArray(net) ? net[0] : net
    if (!net0) return
    const rx = Number(net0?.rx_bytes ?? 0) || 0
    const tx = Number(net0?.tx_bytes ?? 0) || 0

    const now = Date.now()
    if (!lastNetSample) {
      lastNetSample = { rx, tx, ts: now }
      return
    }

    const dt = Math.max(0.2, (now - lastNetSample.ts) / 1000)
    const netDownInstant = Math.max(0, (rx - lastNetSample.rx) / dt)
    const netUpInstant = Math.max(0, (tx - lastNetSample.tx) / dt)
    lastNetSample = { rx, tx, ts: now }

    if (!Number.isFinite(netDownInstant) || !Number.isFinite(netUpInstant)) return

    netRateSamples.push({ netDown: netDownInstant, netUp: netUpInstant })
    if (netRateSamples.length > NET_AVG_SAMPLES) netRateSamples.shift()

    const count = netRateSamples.length
    if (!count) return

    const sumDown = netRateSamples.reduce((acc, s) => acc + s.netDown, 0)
    const sumUp = netRateSamples.reduce((acc, s) => acc + s.netUp, 0)
    netRate = { netDown: sumDown / count, netUp: sumUp / count }
  } catch {
    netIface = undefined
    lastNetIface = undefined
    lastNetSample = null
    netRateSamples = []
  } finally {
    netSamplingInFlight = false
  }
}

async function sampleSystemInfo(): Promise<SystemInfo> {
  const cpuLoadPromise = si.currentLoad().catch(() => null)
  const memPromise = si.mem().catch(() => null)

  const [load, mem] = await Promise.all([cpuLoadPromise, memPromise])

  const cpuRaw = (load as any)?.currentLoad ?? (load as any)?.currentload ?? 0
  const cpu = clamp(Number(cpuRaw) || 0, 0, 100)

  const memUsed = Number((mem as any)?.used ?? 0) || 0
  const memTotal = Number((mem as any)?.total ?? 1) || 1

  const netDown = Number.isFinite(netRate.netDown) ? netRate.netDown : 0
  const netUp = Number.isFinite(netRate.netUp) ? netRate.netUp : 0

  return { cpu, memUsed, memTotal, netUp, netDown }
}

function startPolling() {
  if (pollTimer) clearInterval(pollTimer)
  if (netSampleTimer) clearInterval(netSampleTimer)

  void sampleNetworkRates()
  netSampleTimer = setInterval(() => {
    void sampleNetworkRates()
  }, NET_SAMPLE_MS)

  pollTimer = setInterval(async () => {
    if (!hudWindow || hudWindow.isDestroyed()) return
    try {
      const info = await sampleSystemInfo()
      hudWindow.webContents.send('hud:systemInfo', info)
    } catch {
      // ignore
    }
  }, UPDATE_MS)
}

function registerIpc() {
  ipcMain.on('hud:close', () => {
    if (!hudWindow || hudWindow.isDestroyed()) return
    if (isQuitting) hudWindow.close()
    else hudWindow.hide()
    updateTrayMenu()
  })

  ipcMain.on('hud:drag-start', (_event, point: DragPoint) => {
    if (!hudWindow) return
    dragState = { startMouse: point, startBounds: hudWindow.getBounds() }
  })

  ipcMain.on('hud:drag-move', (_event, point: DragPoint) => {
    if (!hudWindow || !dragState) return

    const dx = Math.round(point.x - dragState.startMouse.x)
    const dy = Math.round(point.y - dragState.startMouse.y)
    const nextX = dragState.startBounds.x + dx
    const nextY = dragState.startBounds.y + dy

    const display = screen.getDisplayNearestPoint({ x: point.x, y: point.y })
    const { workArea } = display

    const clampedX = clamp(nextX, workArea.x, workArea.x + workArea.width - dragState.startBounds.width)
    const clampedY = clamp(nextY, workArea.y, workArea.y + workArea.height - dragState.startBounds.height)

    hudWindow.setBounds({ ...dragState.startBounds, x: clampedX, y: clampedY }, false)
  })

  ipcMain.on('hud:drag-end', () => {
    dragState = null
  })
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null)
  createTray()
  hudWindow = createHudWindow()
  registerIpc()
  startPolling()
})

app.on('before-quit', () => {
  isQuitting = true
  if (pollTimer) clearInterval(pollTimer)
  if (netSampleTimer) clearInterval(netSampleTimer)
  tray?.destroy()
})

app.on('window-all-closed', () => {
  if (isQuitting) app.quit()
})
