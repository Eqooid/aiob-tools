import { limits, timeout, unavailable, validate, type Draft, type Response } from './regex'

// Each request owns a single-use worker. The closed flag also rejects queued messages after cleanup.
export function schedule(draft: Draft, done: (response: Response) => void) {
  let worker: Worker | undefined
  let closed = false
  let timer: ReturnType<typeof setTimeout> | undefined

  function cancel() {
    closed = true
    clearTimeout(timer)
    worker?.terminate()
    worker = undefined
  }

  function finish(response: Response) {
    if (closed) return
    cancel()
    done(response)
  }

  const fail = () => finish({ outcome: { error: unavailable }, duration: 0 })
  const problem = validate(draft)
  if (problem) finish({ outcome: problem, duration: 0 })
  else if (draft.pattern) {
    timer = setTimeout(() => {
      try {
        worker = new Worker(new URL('./regex.worker.ts', import.meta.url), { type: 'module' })
        worker.onmessage = ({ data }: MessageEvent<Response>) => finish(data)
        worker.onerror = event => { event.preventDefault(); fail() }
        worker.onmessageerror = fail
        timer = setTimeout(() => finish({ outcome: { error: timeout, timedOut: true }, duration: 0 }), limits.timeout)
        worker.postMessage(draft.mode === 'Match' ? { ...draft, replacement: '' } : draft)
      } catch {
        fail()
      }
    }, limits.debounce)
  }
  return cancel
}
