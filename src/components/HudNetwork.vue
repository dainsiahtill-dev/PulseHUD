<template>
  <section class="hud-module hud-net" :class="{ 'is-idle': isIdle }" :style="styleVars">
    <div class="hud-row hud-net-row">
      <div class="hud-label">NET</div>
      <div class="hud-net-meta">
        <div class="hud-net-line up" :data-active="upActive ? 'true' : 'false'">
          <span class="hud-arrow up" aria-hidden="true">&uarr;</span>
          <span class="hud-mono">{{ upText }}</span>
        </div>
        <div class="hud-net-line down" :data-active="downActive ? 'true' : 'false'">
          <span class="hud-arrow down" aria-hidden="true">&darr;</span>
          <span class="hud-mono">{{ downText }}</span>
        </div>
      </div>
    </div>

    <div class="hud-net-viz" aria-hidden="true">
      <div class="hud-net-stream up"></div>
      <div class="hud-net-stream down"></div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, watch } from 'vue'
import { useHudTween } from '../composables/useHudTween'

const props = defineProps<{ up: number; down: number }>()

const { value: upAnimated, to: toUp } = useHudTween(0, { duration: 420, precision: 0, easing: 'outExpo' })
const { value: downAnimated, to: toDown } = useHudTween(0, { duration: 420, precision: 0, easing: 'outExpo' })

watch(
  () => props.up,
  (v) => toUp(v),
  { immediate: true }
)

watch(
  () => props.down,
  (v) => toDown(v),
  { immediate: true }
)

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function formatRate(bytesPerSec: number) {
  const b = Math.max(0, bytesPerSec)
  if (b < 1024) return `${Math.round(b)} B/s`
  if (b < 1024 ** 2) return `${(b / 1024).toFixed(1)} KB/s`
  if (b < 1024 ** 3) return `${(b / 1024 ** 2).toFixed(1)} MB/s`
  return `${(b / 1024 ** 3).toFixed(1)} GB/s`
}

const sum = computed(() => upAnimated.value + downAnimated.value)
const isIdle = computed(() => sum.value < 1024)
const upActive = computed(() => upAnimated.value >= 24 * 1024)
const downActive = computed(() => downAnimated.value >= 24 * 1024)

const upText = computed(() => formatRate(upAnimated.value))
const downText = computed(() => formatRate(downAnimated.value))

const upStrength = computed(() => clamp(Math.log10(upAnimated.value + 1) / 6, 0, 1))
const downStrength = computed(() => clamp(Math.log10(downAnimated.value + 1) / 6, 0, 1))

const styleVars = computed(() => {
  const upAlpha = 0.12 + upStrength.value * 0.78
  const downAlpha = 0.12 + downStrength.value * 0.78

  const upDur = 2.4 - upStrength.value * 1.7
  const downDur = 2.4 - downStrength.value * 1.7

  return {
    '--up-alpha': (isIdle.value ? upAlpha * 0.25 : upAlpha).toFixed(4),
    '--down-alpha': (isIdle.value ? downAlpha * 0.25 : downAlpha).toFixed(4),
    '--up-dur': `${upDur.toFixed(2)}s`,
    '--down-dur': `${downDur.toFixed(2)}s`,
  } as Record<string, string>
})
</script>
