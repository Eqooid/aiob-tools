import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { schedule } from './execution'
import { initial, limits, timeout, unavailable } from './regex'

const draft = { ...initial, pattern: 'a', text: 'abc', replacement: 'unused' }
const response = { outcome: { matches: [] }, duration: 1 }
const workers: FakeWorker[] = []

class FakeWorker {
  constructor() { workers.push(this) }
  terminate = vi.fn()
  postMessage = vi.fn()
  onmessage!: (event: { data: typeof response }) => void
  onerror!: (event: { preventDefault(): void }) => void
  onmessageerror!: () => void
}

describe('dedicated worker lifecycle', () => {
  const done = vi.fn()
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('Worker', FakeWorker)
    done.mockClear()
    workers.length = 0
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  function start() {
    const cancel = schedule(draft, done)
    vi.advanceTimersByTime(limits.debounce)
    return cancel
  }

  it('keeps an empty pattern idle and rejects oversized drafts before dispatch', () => {
    schedule(initial, done)
    vi.runAllTimers()
    expect(done).not.toHaveBeenCalled()
    schedule({ ...draft, text: 'x'.repeat(limits.text + 1) }, done)
    vi.runAllTimers()
    expect(done).toHaveBeenCalledWith(expect.objectContaining({ outcome: expect.objectContaining({ field: 'text' }) }))
    expect(workers).toHaveLength(0)
  })

  it('debounces edits, omits inactive replacement text and terminates on success', () => {
    const cancel = schedule(draft, done)
    vi.advanceTimersByTime(limits.debounce - 1)
    expect(workers).toHaveLength(0)
    cancel()
    start()
    expect(workers).toHaveLength(1)
    expect(workers[0]!.postMessage).toHaveBeenCalledWith({ ...draft, replacement: '' })
    workers[0]!.onmessage({ data: response })
    workers[0]!.onmessageerror()
    expect(workers[0]!.terminate).toHaveBeenCalledOnce()
    expect(done).toHaveBeenCalledExactlyOnceWith(response)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('ignores late messages after supersession or navigation cleanup', () => {
    const cancel = start()
    cancel()
    const leave = start()
    workers[0]!.onmessage({ data: response })
    leave()
    workers[1]!.onmessage({ data: response })
    vi.runAllTimers()
    for (const worker of workers) expect(worker.terminate).toHaveBeenCalledOnce()
    expect(done).not.toHaveBeenCalled()
  })

  it('terminates at the deadline without retrying and accepts a new request', () => {
    start()
    vi.advanceTimersByTime(limits.timeout - 1)
    expect(done).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(workers[0]!.terminate).toHaveBeenCalledOnce()
    expect(done).toHaveBeenCalledExactlyOnceWith({ outcome: { error: timeout, timedOut: true }, duration: 0 })
    vi.runAllTimers()
    expect(workers).toHaveLength(1)
    start()
    workers[1]!.onmessage({ data: response })
    workers[0]!.onmessageerror()
    expect(done).toHaveBeenCalledTimes(2)
    expect(done).toHaveBeenLastCalledWith(response)
  })

  it.each(['constructor', 'dispatch', 'runtime', 'message'])('fails safely on %s failure', kind => {
    if (kind === 'constructor') vi.stubGlobal('Worker', class { constructor() { throw Error() } })
    if (kind === 'dispatch') vi.stubGlobal('Worker', class extends FakeWorker {
      constructor() { super(); this.postMessage.mockImplementation(() => { throw Error() }) }
    })
    start()
    if (kind === 'runtime') workers[0]!.onerror({ preventDefault: vi.fn() })
    if (kind === 'message') workers[0]!.onmessageerror()
    expect(done).toHaveBeenCalledExactlyOnceWith({ outcome: { error: unavailable }, duration: 0 })
    expect(vi.getTimerCount()).toBe(0)
    if (workers.length) expect(workers[0]!.terminate).toHaveBeenCalledOnce()
  })
})
