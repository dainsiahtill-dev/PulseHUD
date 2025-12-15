import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import type { DragPoint } from '../shared/types'

export interface UseDragOptions {
  noDragSelector?: string
}

export function useDrag(target: Ref<HTMLElement | null>, options: UseDragOptions = {}) {
  const isDragging = ref(false)

  let pointerId: number | null = null
  let raf = 0
  let pendingPoint: DragPoint | null = null

  function shouldIgnoreDrag(eventTarget: EventTarget | null) {
    if (!options.noDragSelector) return false
    if (!(eventTarget instanceof Element)) return false
    return Boolean(eventTarget.closest(options.noDragSelector))
  }

  function flushMove() {
    raf = 0
    if (!isDragging.value || !pendingPoint) return
    window.hudApi?.dragMove(pendingPoint)
  }

  function onPointerMove(event: PointerEvent) {
    if (!isDragging.value) return
    if (pointerId === null || event.pointerId !== pointerId) return
    pendingPoint = { x: event.screenX, y: event.screenY }
    if (!raf) raf = requestAnimationFrame(flushMove)
  }

  function endDrag() {
    if (!isDragging.value) return
    isDragging.value = false
    pointerId = null
    pendingPoint = null
    window.hudApi?.dragEnd()
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', endDrag)
    window.removeEventListener('pointercancel', endDrag)
    if (raf) cancelAnimationFrame(raf)
    raf = 0
  }

  function onPointerDown(event: PointerEvent) {
    if (event.button !== 0) return
    if (!target.value) return
    if (shouldIgnoreDrag(event.target)) return

    event.preventDefault()
    pointerId = event.pointerId
    isDragging.value = true
    target.value.setPointerCapture(pointerId)

    window.hudApi?.dragStart({ x: event.screenX, y: event.screenY })
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerup', endDrag, { passive: true })
    window.addEventListener('pointercancel', endDrag, { passive: true })
  }

  onMounted(() => {
    target.value?.addEventListener('pointerdown', onPointerDown)
  })

  onBeforeUnmount(() => {
    target.value?.removeEventListener('pointerdown', onPointerDown)
    endDrag()
  })

  return { isDragging }
}

