import { useSyncExternalStore } from 'react'
import { startTheme } from '@/core/theme'

// Each document owns one controller, independent of React StrictMode remounts.
const theme = startTheme(document.documentElement)
window.addEventListener('pagehide', event => {
  if (!event.persisted) theme.stop()
})

// Give local storage the first paint opportunity without blocking on a stalled read.
export const themeReady = Promise.race([
  theme.ready,
  new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
])

export function useTheme() {
  const state = useSyncExternalStore(theme.subscribe, theme.getSnapshot)
  return { ...state, select: theme.select }
}
