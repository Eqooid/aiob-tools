import { execute } from './engine'
import { unavailable, type Draft, type Response } from './regex'

self.onmessage = ({ data }: MessageEvent<Draft>) => {
  const start = performance.now()
  try {
    const outcome = execute(data)
    self.postMessage({ outcome, duration: performance.now() - start } satisfies Response)
  } catch {
    self.postMessage({ outcome: { error: unavailable }, duration: 0 } satisfies Response)
  }
}
