<template>
  <section class="hud-module hud-cpu" :data-level="level" :style="styleVars">
    <div class="hud-row">
      <div class="hud-label">CPU</div>
      <div class="hud-cpu-readout">
        <span class="hud-cpu-num hud-mono">{{ displayPercent }}</span>
        <span class="hud-unit">%</span>
      </div>
    </div>

    <div class="hud-cpu-bar" aria-hidden="true">
      <div class="hud-cpu-fill"></div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, watch } from 'vue'
import { useHudTween } from '../composables/useHudTween'

const props = defineProps<{ value: number }>()

const { value: animated, to } = useHudTween(0, { duration: 420, precision: 0, easing: 'outExpo' })
watch(
  () => props.value,
  (v) => to(v),
  { immediate: true }
)

const pct = computed(() => {
  const n = Number.isFinite(animated.value) ? animated.value : 0
  return Math.min(100, Math.max(0, n))
})

const ratio = computed(() => pct.value / 100)

const level = computed(() => {
  if (pct.value >= 95) return 'critical'
  if (pct.value >= 80) return 'warning'
  return 'normal'
})

const displayPercent = computed(() => Math.round(pct.value).toString())

const styleVars = computed(() => {
  const glow = 0.72 + ratio.value * 0.78
  return {
    '--p': ratio.value.toFixed(4),
    '--glow': glow.toFixed(4),
  } as Record<string, string>
})
</script>

