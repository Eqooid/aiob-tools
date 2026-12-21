import { inputError, type DiffResult, type Draft, type Request, type Response } from './text'

const tooComplex = 'This comparison is too complex. Try smaller sections.'
const failed = 'Could not compare these texts. Try again.'

export function createComparison() {
  let revision = 0
  let worker: Worker | undefined
  let timer: ReturnType<typeof setTimeout> | undefined

  function cancel() {
    revision++
    clearTimeout(timer)
    worker?.terminate()
    worker = undefined
  }

  function run(documents: Draft, done: (outcome: DiffResult | string) => void) {
    if (worker || (!documents.original && !documents.modified)) return
    const error = inputError(documents)
    if (error) return done(error)

    const id = ++revision
    function finish(outcome: DiffResult | string) {
      if (id !== revision) return
      cancel()
      done(outcome)
    }

    try {
      worker = new Worker(new URL('./compare.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }: MessageEvent<Response>) => {
        if (data.id === id) finish(data.result ?? tooComplex)
      }
      worker.onerror = event => {
        event.preventDefault()
        finish(failed)
      }
      worker.onmessageerror = () => finish(failed)
      timer = setTimeout(() => finish(tooComplex), 3000)
      worker.postMessage({ id, options: documents.options, original: documents.original, modified: documents.modified } satisfies Request)
    } catch {
      finish(failed)
    }
  }

  return { run, cancel }
}
