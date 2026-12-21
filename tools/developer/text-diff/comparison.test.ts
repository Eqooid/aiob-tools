import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createComparison } from './comparison'
import { empty, type Request, type Response } from './text'

const documents = { original: 'a', modified: 'b' }
const result = { summary: { changes: 1, additions: 1, deletions: 1 }, rows: [], groups: [], unifiedLength: 0 }
const workers: TestWorker[] = []
class TestWorker {
  request!: Request
  terminate = vi.fn()
  onmessage!: (event: { data: Response }) => void
  onerror!: (event: { preventDefault: () => void }) => void
  onmessageerror!: () => void
  postMessage(request: Request) {
    workers.push(this)
    this.request = request
  }
}

beforeEach(() => {
  workers.length = 0
  vi.useFakeTimers()
  vi.stubGlobal('Worker', TestWorker)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('rejects oversized and empty comparisons before creating a worker', () => {
  const done = vi.fn()
  const session = createComparison()
  session.run(empty, done)
  expect(done).not.toHaveBeenCalled()
  session.run({ original: '\n'.repeat(20001), modified: '' }, done)
  expect(done).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('Original'))
  expect(workers).toHaveLength(0)
})

it('ignores duplicates, stale messages and late failures after invalidation', () => {
  const done = vi.fn()
  const session = createComparison()
  session.run(documents, done)
  session.run(documents, done)
  expect(workers).toHaveLength(1)
  const first = workers[0]!
  session.cancel()
  expect(first.terminate).toHaveBeenCalledOnce()
  session.run({ original: 'new', modified: 'text' }, done)
  const second = workers[1]!
  first.onmessage({ data: { id: first.request.id, result } })
  first.onmessageerror()
  second.onmessage({ data: { id: first.request.id, result } })
  expect(done).not.toHaveBeenCalled()
  second.onmessage({ data: { id: second.request.id, result } })
  vi.runAllTimers()
  expect(done).toHaveBeenCalledExactlyOnceWith(result)
  expect(second.terminate).toHaveBeenCalledOnce()
})

it.each(['timeout', 'undefined', 'execution', 'message'])('cleans up and recovers after %s', reason => {
  const session = createComparison()
  const done = vi.fn()
  session.run(documents, done)
  const first = workers[0]!
  if (reason === 'timeout') vi.advanceTimersByTime(3000)
  if (reason === 'undefined') first.onmessage({ data: { id: first.request.id } })
  if (reason === 'execution') first.onerror({ preventDefault: vi.fn() })
  if (reason === 'message') first.onmessageerror()
  expect(done).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/too complex|Could not compare/))
  expect(first.terminate).toHaveBeenCalledOnce()
  expect(documents).toEqual({ original: 'a', modified: 'b' })
  session.run(documents, done)
  const next = workers[1]!
  next.onmessage({ data: { id: next.request.id, result } })
  expect(done).toHaveBeenLastCalledWith(result)
})

it('handles worker startup failure without disclosing exception details', () => {
  vi.stubGlobal('Worker', class { constructor() { throw Error('PRIVATE') } })
  const done = vi.fn()
  createComparison().run(documents, done)
  expect(done).toHaveBeenCalledExactlyOnceWith('Could not compare these texts. Try again.')
})

it('posts comparison options and rejects a cancelled response after settings change', () => {
  const session = createComparison()
  const done = vi.fn()
  const options = { ignoreWhitespace: true, ignoreCase: false, ignoreEmptyLines: true }
  session.run({ ...documents, options }, done)
  const first = workers[0]!
  expect(structuredClone(first.request)).toEqual({ id: first.request.id, ...documents, options })
  session.cancel()
  session.run({ ...documents, options: { ...options, ignoreCase: true } }, done)
  first.onmessage({ data: { id: first.request.id, result } })
  expect(done).not.toHaveBeenCalled()
  expect(workers[1]?.request.options?.ignoreCase).toBe(true)
  session.cancel()
})
