import { onBeforeUnmount, ref } from 'vue'

export type HudEasing = 'linear' | 'outCubic' | 'outExpo' | 'inOutSine'

export interface HudTweenOptions {
  duration?: number
  precision?: number
  easing?: HudEasing
}

function ease(name: HudEasing, t: number) {
  const tt = Math.min(1, Math.max(0, t))
  switch (name) {
    case 'inOutSine':
      return -(Math.cos(Math.PI * tt) - 1) / 2
    case 'outExpo':
      return tt === 1 ? 1 : 1 - Math.pow(2, -10 * tt)
    case 'outCubic':
      return 1 - Math.pow(1 - tt, 3)
    case 'linear':
    default:
      return tt
  }
}

function roundTo(value: number, precision: number) {
  if (precision <= 0) return Math.round(value)
  const m = 10 ** precision
  return Math.round(value * m) / m
}

export function useHudTween(initial = 0, baseOptions: HudTweenOptions = {}) {
  const value = ref(initial)

  let raf = 0
  let start = 0
  let from = initial
  let to = initial

  const options: Required<HudTweenOptions> = {
    duration: baseOptions.duration ?? 420,
    precision: baseOptions.precision ?? 0,
    easing: baseOptions.easing ?? 'outCubic',
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
  }

  function set(next: number, override?: Partial<HudTweenOptions>) {
    stop()
    const precision = override?.precision ?? options.precision
    value.value = roundTo(Number.isFinite(next) ? next : 0, precision)
  }

  function tweenTo(next: number, override?: Partial<HudTweenOptions>) {
    const duration = override?.duration ?? options.duration
    const precision = override?.precision ?? options.precision
    const easing = override?.easing ?? options.easing

    const target = Number.isFinite(next) ? next : 0
    if (duration <= 0) {
      set(target, { precision })
      return
    }

    stop()
    start = performance.now()
    from = value.value
    to = target

    const tick = (now: number) => {
      const t = (now - start) / duration
      const p = ease(easing, t)
      const v = from + (to - from) * p
      value.value = roundTo(v, precision)
      if (t < 1) raf = requestAnimationFrame(tick)
      else raf = 0
    }

    raf = requestAnimationFrame(tick)
  }

  onBeforeUnmount(stop)

  return { value, to: tweenTo, set, stop }
}

