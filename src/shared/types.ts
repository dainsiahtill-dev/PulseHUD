export interface SystemInfo {
  cpu: number
  memUsed: number
  memTotal: number
  netUp: number
  netDown: number
}

export interface DragPoint {
  x: number
  y: number
}

export interface HudApi {
  onSystemInfo: (callback: (info: SystemInfo) => void) => () => void
  dragStart: (point: DragPoint) => void
  dragMove: (point: DragPoint) => void
  dragEnd: () => void
  close: () => void
}

