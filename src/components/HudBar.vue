<template>
  <div
    class="hud-root"
    :data-state="hudState"
    :data-hover="isHovering ? 'true' : 'false'"
    :data-dragging="isDragging ? 'true' : 'false'"
    @mouseenter="isHovering = true"
    @mouseleave="isHovering = false"
  >
    <div ref="hudEl" class="hud" @dblclick="onDblClick" @contextmenu.prevent>
      <HudCpu :value="system.cpu" />

      <div class="hud-sep" aria-hidden="true"></div>

      <HudMemory :used="system.memUsed" :total="system.memTotal" />

      <div class="hud-sep" aria-hidden="true"></div>

      <HudNetwork :up="system.netUp" :down="system.netDown" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import HudCpu from './HudCpu.vue'
import HudMemory from './HudMemory.vue'
import HudNetwork from './HudNetwork.vue'
import { useDrag } from '../composables/useDrag'
import type { SystemInfo } from '../shared/types'

const system = reactive<SystemInfo>({
  cpu: 0,
  memUsed: 0,
  memTotal: 1,
  netUp: 0,
  netDown: 0,
})

const isHovering = ref(false)

const hudState = computed(() => {
  if (system.cpu >= 95) return 'critical'
  if (system.cpu >= 80) return 'warning'
  return 'idle'
})

function onDblClick() {
  if (isDragging.value) return
  window.hudApi?.close?.()
}

const hudEl = ref<HTMLElement | null>(null)
const { isDragging } = useDrag(hudEl, { noDragSelector: '[data-nodrag]' })

let offSystemInfo: (() => void) | undefined
let httpTimer: number | undefined
let mockTimer: number | undefined

const DEV_SYSTEMINFO_ENDPOINT = '/__hud/systemInfo'

function applySystemInfo(info: SystemInfo) {
  system.cpu = info.cpu
  system.memUsed = info.memUsed
  system.memTotal = info.memTotal
  system.netUp = info.netUp
  system.netDown = info.netDown
}

function normalizeSystemInfo(raw: unknown): SystemInfo | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const cpu = Number(r.cpu)
  const memUsed = Number(r.memUsed)
  const memTotal = Number(r.memTotal)
  const netUp = Number(r.netUp)
  const netDown = Number(r.netDown)

  if (![cpu, memUsed, memTotal, netUp, netDown].every(Number.isFinite)) return null

  return { cpu, memUsed, memTotal, netUp, netDown }
}

async function fetchDevSystemInfo() {
  try {
    const res = await fetch(DEV_SYSTEMINFO_ENDPOINT, { cache: 'no-store' })
    if (!res.ok) return null
    const raw = (await res.json()) as unknown
    return normalizeSystemInfo(raw)
  } catch {
    return null
  }
}

function startMockSystemInfo() {
  let t = 0
  const memTotal = 32 * 1024 ** 3
  system.memTotal = memTotal
  mockTimer = window.setInterval(() => {
    t += 0.06
    const cpuBase = 18 + 22 * (0.5 + 0.5 * Math.sin(t * 0.8))
    const cpuBurst = 42 * Math.max(0, Math.sin(t * 0.35))
    system.cpu = Math.min(100, cpuBase + cpuBurst)

    system.memUsed = (12 + 6 * (0.5 + 0.5 * Math.sin(t * 0.22))) * 1024 ** 3
    const flow = Math.max(0, Math.sin(t * 1.2))
    system.netDown = flow ** 2 * 4.2 * 1024 ** 2
    system.netUp = Math.max(0, Math.sin(t * 1.2 + 1.5)) ** 2 * 1.3 * 1024 ** 2
  }, 500)
}

onMounted(() => {
  if (window.hudApi?.onSystemInfo) {
    offSystemInfo = window.hudApi.onSystemInfo((info) => applySystemInfo(info))
    return
  }

  void (async () => {
    const first = await fetchDevSystemInfo()
    if (!first) {
      startMockSystemInfo()
      return
    }

    applySystemInfo(first)
    httpTimer = window.setInterval(async () => {
      const next = await fetchDevSystemInfo()
      if (!next) return
      applySystemInfo(next)
    }, 500)
  })()
})

onBeforeUnmount(() => {
  offSystemInfo?.()
  if (httpTimer) window.clearInterval(httpTimer)
  if (mockTimer) window.clearInterval(mockTimer)
})
</script>
