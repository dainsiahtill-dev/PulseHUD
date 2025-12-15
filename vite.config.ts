import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import si from 'systeminformation'
import type { SystemInfo } from './src/shared/types'

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function hudSystemInfoPlugin(): Plugin {
  const NET_SAMPLE_MS = 2500
  const NET_AVG_SAMPLES = 3

  let netIface: string | undefined
  let lastNetIface: string | undefined
  let lastNetSample: { rx: number; tx: number; ts: number } | null = null
  let netSamplingInFlight = false
  let netRateSamples: Array<{ netDown: number; netUp: number }> = []
  let netRate: { netDown: number; netUp: number } = { netDown: 0, netUp: 0 }
  let netSampleTimer: ReturnType<typeof setInterval> | undefined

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

  return {
    name: 'hud-system-info',
    apply: 'serve',
    configureServer(server) {
      if (!netSampleTimer) {
        void sampleNetworkRates()
        netSampleTimer = setInterval(() => void sampleNetworkRates(), NET_SAMPLE_MS)

        const cleanup = () => {
          if (netSampleTimer) clearInterval(netSampleTimer)
          netSampleTimer = undefined
        }

        server.httpServer?.once('close', cleanup)
        server.watcher?.once('close', cleanup)
      }

      server.middlewares.use('/__hud/systemInfo', async (req, res, next) => {
        if (!req.url) return next()
        if (req.method !== 'GET') {
          res.statusCode = 405
          res.end()
          return
        }

        try {
          const info = await sampleSystemInfo()
          res.statusCode = 200
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.setHeader('Cache-Control', 'no-store')
          res.end(JSON.stringify(info))
        } catch {
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.setHeader('Cache-Control', 'no-store')
          res.end(JSON.stringify({ error: 'failed_to_sample' }))
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [vue(), hudSystemInfoPlugin()],
  base: './',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  server: {
    port: 5172,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
})
