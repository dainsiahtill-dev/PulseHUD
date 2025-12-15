<template>
  <section class="hud-module hud-mem" :style="styleVars">
    <div class="hud-row">
      <div class="hud-label">MEM</div>
      <div class="hud-mem-meta">
        <span class="hud-mono">{{ usedGiB }}</span>
        <span class="hud-muted">/</span>
        <span class="hud-mono">{{ totalGiB }}</span>
        <span class="hud-dim">GB</span>
      </div>
    </div>

    <div class="hud-mem-bar" aria-hidden="true">
      <div class="hud-mem-fill"></div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, watch } from 'vue'
import { useHudTween } from '../composables/useHudTween'

const props = defineProps<{ used: number; total: number }>()

const { value: usedAnimated, to: toUsed } = useHudTween(0, { duration: 620, precision: 0, easing: 'outCubic' })
watch(
  () => props.used,
  (v) => toUsed(v),
  { immediate: true }
)

const safeTotal = computed(() => Math.max(1, Number(props.total) || 1))
const ratio = computed(() => Math.min(1, Math.max(0, usedAnimated.value / safeTotal.value)))

function toGiB(bytes: number) {
  return bytes / 1024 ** 3
}

const usedGiB = computed(() => toGiB(usedAnimated.value).toFixed(1))
const totalGiB = computed(() => toGiB(safeTotal.value).toFixed(1))

const styleVars = computed(() => {
  return {
    '--p': ratio.value.toFixed(4),
  } as Record<string, string>
})
</script>

