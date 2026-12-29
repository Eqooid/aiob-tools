import { loadPreview, previewLimits, previewUrl } from './image-preview'

export type Preview = 'pending' | 'loading' | 'failed' | 'unsupported' | { src: string }
type Listener = (state: Preview) => void
type Job = {
  listeners: Set<Listener>
  state: Preview
  controller?: AbortController
}

export function previewQueue() {
  const jobs = new Map<string, Job>()
  const failed = new Set<string>()
  let running = 0
  let stopped = false

  function publish(job: Job, state: Preview) {
    if (typeof job.state === 'object') URL.revokeObjectURL(job.state.src)
    job.state = state
    job.listeners.forEach(update => update(state))
  }

  async function run(url: string, job: Job) {
    running++
    const controller = job.controller = new AbortController()
    try {
      publish(job, 'loading')
      const blob = await loadPreview(url, controller.signal)
      if (jobs.get(url) === job) publish(job, { src: URL.createObjectURL(blob) })
    } catch {
      if (jobs.get(url) === job) {
        failed.add(url)
        publish(job, 'failed')
      }
    } finally {
      running--
      pump()
    }
  }

  function pump() {
    for (const [url, job] of jobs) {
      if (running >= previewLimits.concurrent || stopped) break
      if (job.state === 'pending') void run(url, job)
    }
  }

  function release(url: string, job: Job) {
    jobs.delete(url)
    job.controller?.abort()
    if (typeof job.state === 'object') URL.revokeObjectURL(job.state.src)
  }

  function subscribe(value: string, update: Listener) {
    if (stopped) return
    const url = previewUrl(value)
    if (!url) return update('unsupported')
    if (failed.has(url)) return update('failed')
    const job = jobs.get(url) ?? { listeners: new Set<Listener>(), state: 'pending' }
    jobs.set(url, job)
    job.listeners.add(update)
    update(job.state)
    // Coalesce visibility changes and Strict Mode cleanup before dispatch.
    queueMicrotask(pump)
    return () => {
      job.listeners.delete(update)
      if (!job.listeners.size && jobs.get(url) === job) release(url, job)
    }
  }

  function renderFailed(value: string, src: string) {
    const url = previewUrl(value)
    const job = url && jobs.get(url)
    if (url && job && typeof job.state === 'object' && job.state.src === src) {
      failed.add(url)
      publish(job, 'failed')
    }
  }

  function stop() {
    stopped = true
    for (const [url, job] of jobs) release(url, job)
    failed.clear()
  }

  return { subscribe, renderFailed, stop }
}

export type PreviewQueue = ReturnType<typeof previewQueue>
