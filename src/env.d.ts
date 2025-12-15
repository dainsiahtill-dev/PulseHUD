/// <reference types="vite/client" />

type HudApi = import('./shared/types').HudApi

interface Window {
  hudApi?: HudApi
}
