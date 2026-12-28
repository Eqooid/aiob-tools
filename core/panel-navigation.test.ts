import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { intentLifetime, openPanel, validIntent, watchPanel } from './panel-navigation'

type Changes = Record<string, { newValue?: unknown }>
const api = vi.hoisted(() => {
  const listeners = new Set<(changes: Changes) => void>()
  const session = {
    get: vi.fn(), set: vi.fn(), remove: vi.fn(),
    onChanged: { addListener: listeners.add.bind(listeners), removeListener: listeners.delete.bind(listeners) },
  }
  const open = vi.fn()
  const getCurrent = vi.fn()
  return { listeners, open, getCurrent, session, browser: {
    windows: { getCurrent }, sidePanel: { open }, storage: { session },
  } }
})
vi.mock('wxt/browser', () => ({ browser: api.browser }))

const { session, listeners, open, getCurrent } = api
const now = 1_800_000_000_000
const original = { toolId: 'page-inspector', windowId: 101, createdAt: now - 1, requestId: crypto.randomUUID() }
const newer = { ...original, toolId: 'link-extractor', createdAt: now, requestId: crypto.randomUUID() }
const other = { ...original, windowId: 202, requestId: crypto.randomUUID() }
const key = (value: typeof original) => 'sidePanelIntent:' + value.windowId + ':' + value.requestId
const emit = (value: typeof original) => listeners.forEach(listener => listener({ [key(value)]: { newValue: value } }))
const render = vi.fn()
const settle = async () => { await Promise.resolve(); await Promise.resolve() }

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers()
  vi.setSystemTime(now)
  getCurrent.mockResolvedValue({ id: 101 })
  session.get.mockResolvedValue({})
  session.set.mockResolvedValue(undefined)
  session.remove.mockResolvedValue(undefined)
  open.mockResolvedValue(undefined)
})

afterEach(() => {
  listeners.clear()
  vi.useRealTimers()
})

it('accepts registered tools only within the ten-second lifetime', () => {
  expect(validIntent({ ...original, toolId: 'image-extractor' }, 101, now)).toBe(true)
  expect(validIntent(original, 101, now)).toBe(true)
  expect(validIntent(newer, 101, now)).toBe(true)
  expect(validIntent(newer, 101, now + intentLifetime - 1)).toBe(true)
  expect(validIntent(newer, 101, now + intentLifetime)).toBe(false)
})

it.each([
  { toolId: '' }, { toolId: 'missing' }, { toolId: 'json-formatter' }, { toolId: ['link-extractor'] },
  { windowId: -1 }, { windowId: 202 }, { windowId: '101' }, { requestId: '' }, { requestId: 4 },
  { createdAt: NaN }, { createdAt: 'yesterday' }, { createdAt: now + 1 }, { createdAt: now - 20_000 },
  { extra: 'unexpected' },
])('rejects invalid routing metadata %j', patch => {
  expect(validIntent({ ...original, ...patch }, 101, now)).toBe(false)
})

it('ignores legacy timestamps, missing fields and malformed objects', () => {
  for (const value of [null, now, ['link-extractor'], {}, { toolId: original.toolId }, true]) {
    expect(validIntent(value, 101, now)).toBe(false)
  }
})

it('preserves an existing workspace when opening fails', async () => {
  const watcher = watchPanel(render)
  await settle()
  emit(newer)
  const pending = Promise.withResolvers<void>()
  open.mockReturnValueOnce(pending.promise)
  const result = openPanel(101, original.toolId)
  await settle()
  session.set.mock.calls.forEach((_, index) => emit(written(index)))
  pending.reject(Error())
  expect(await result).toBe('Could not open Side Panel.')
  expect(render.mock.calls).toEqual([[newer.toolId]])
  expect(session.set).not.toHaveBeenCalled()
  watcher.stop()
})

it('preserves manual selection against a delayed same-timestamp intent', async () => {
  const watcher = watchPanel(render)
  await settle()
  watcher.manual()
  vi.setSystemTime(now + 1)
  emit(original)
  emit(newer)
  expect(render).not.toHaveBeenCalled()
  emit({ ...original, createdAt: now + 1, requestId: crypto.randomUUID() })
  expect(render).toHaveBeenCalledExactlyOnceWith(original.toolId)
  watcher.stop()
})

it('opens synchronously and commits metadata only after success for a new panel', async () => {
  const pending = Promise.withResolvers<void>()
  open.mockReturnValue(pending.promise)
  const result = openPanel(101, newer.toolId)
  expect(open).toHaveBeenCalledExactlyOnceWith({ windowId: 101 })
  expect(session.set).not.toHaveBeenCalled()
  pending.resolve()
  expect(await result).toBeUndefined()
  expect(session.set).toHaveBeenCalledOnce()
  expect(open.mock.invocationCallOrder[0]!).toBeLessThan(session.set.mock.invocationCallOrder[0]!)
  const [name, data] = Object.entries(session.set.mock.calls[0]![0])[0]!
  expect(validIntent(data, 101, now)).toBe(true)
  expect(name).toBe(key(data as typeof newer))
  session.get.mockResolvedValueOnce({ [name]: data })
  const watcher = watchPanel(render)
  await settle()
  emit(data as typeof newer)
  expect(render).toHaveBeenCalledExactlyOnceWith(newer.toolId)
  watcher.stop()
})

it('opens generically without sending a selection and blocks unavailable targets', async () => {
  await openPanel(101)
  for (const id of [null, -1, undefined, 1.5]) expect(await openPanel(id)).toContain('unavailable')
  expect(await openPanel(101, 'regex-tester')).toContain('unavailable')
  expect(open).toHaveBeenCalledOnce()
  expect(session.set).not.toHaveBeenCalled()
})

it('leaves a newer pending write intact when opening fails and allows retry', async () => {
  const watcher = watchPanel(render)
  await settle()
  const pending = Promise.withResolvers<void>()
  const write = Promise.withResolvers<void>()
  session.set.mockReturnValueOnce(write.promise)
  open.mockReturnValueOnce(pending.promise)
  const failed = openPanel(101, original.toolId)
  const success = openPanel(101, newer.toolId)
  await settle()
  expect(session.set).toHaveBeenCalledOnce()
  pending.reject(Error())
  expect(await failed).toBe('Could not open Side Panel.')
  expect(session.remove).not.toHaveBeenCalled()
  expect(render).not.toHaveBeenCalled()
  write.resolve()
  await success
  emit(written(0))
  await openPanel(101, original.toolId)
  emit(written(1))
  expect(render.mock.calls).toEqual([[newer.toolId], [original.toolId]])
  watcher.stop()
})

function written(index: number) {
  return Object.values(session.set.mock.calls[index]![0])[0] as typeof original
}

it('orders successful requests by creation even when the older opening finishes last', async () => {
  const watcher = watchPanel(render)
  await settle()
  const a = Promise.withResolvers<void>()
  const b = Promise.withResolvers<void>()
  open.mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise)
  const first = openPanel(101, original.toolId)
  vi.setSystemTime(now + 1)
  const second = openPanel(101, newer.toolId)
  b.resolve()
  await second
  emit(written(0))
  vi.setSystemTime(now + 2)
  a.resolve()
  await first
  emit(written(1))
  expect(written(0).createdAt).toBe(now + 1)
  expect(written(1).createdAt).toBe(now)
  expect(render).toHaveBeenCalledExactlyOnceWith(newer.toolId)
  watcher.stop()
})

it.each(['opening', 'delivery'])('honors manual selection during pending %s', async phase => {
  const watcher = watchPanel(render)
  await settle()
  const pending = Promise.withResolvers<void>()
  const operation = phase === 'opening' ? open : session.set
  operation.mockReturnValueOnce(pending.promise)
  const result = openPanel(101, newer.toolId)
  await settle()
  expect(operation).toHaveBeenCalledOnce()
  vi.setSystemTime(now + 1)
  watcher.manual()
  vi.setSystemTime(now + 2)
  pending.resolve()
  await result
  emit(written(0))
  expect(render).not.toHaveBeenCalled()
  watcher.stop()
})

it('does not publish an expired request after a slow open', async () => {
  const pending = Promise.withResolvers<void>()
  open.mockReturnValueOnce(pending.promise)
  const result = openPanel(101, newer.toolId)
  vi.setSystemTime(now + intentLifetime)
  pending.resolve()
  expect(await result).toContain('Choose the tool')
  expect(session.set).not.toHaveBeenCalled()
})

it('retains manual selection when storage writes fail', async () => {
  session.set.mockRejectedValueOnce(Error())
  expect(await openPanel(101, original.toolId)).toContain('Choose the tool')
  expect(open).toHaveBeenCalledOnce()
})

it('handles missing APIs without escalating privileges', async () => {
  try {
    Object.assign(api.browser, { sidePanel: undefined })
    expect(await openPanel(101, original.toolId)).toContain('unavailable')
    Object.assign(api.browser, { sidePanel: { open }, storage: undefined })
    expect(await openPanel(101, original.toolId)).toContain('Choose the tool')
    const watcher = watchPanel(render)
    await settle()
    watcher.stop()
    expect(listeners.size).toBe(0)
  } finally {
    Object.assign(api.browser, { sidePanel: { open }, storage: { session } })
  }
})

it('consumes the newest pending request and ignores invalid, expired, legacy and foreign entries', async () => {
  const expired = { ...original, createdAt: now - intentLifetime, requestId: crypto.randomUUID() }
  session.get.mockResolvedValue({
    [key(newer)]: newer, [key(original)]: original, [key(other)]: other, [key(expired)]: expired,
    'sidePanelIntent:101:wrong-id': newer, 'openLinks:101': now,
  })
  const watcher = watchPanel(render)
  await settle()
  expect(render).toHaveBeenCalledExactlyOnceWith(newer.toolId)
  expect(session.remove).toHaveBeenCalledWith(key(expired))
  expect(session.remove).not.toHaveBeenCalledWith(key(other))
  expect(session.remove).not.toHaveBeenCalledWith('openLinks:101')
  watcher.stop()
})

it('prevents delayed initial reads, duplicate notifications and invalid data from reverting a newer tool', async () => {
  const read = Promise.withResolvers<unknown>()
  session.get.mockReturnValue(read.promise)
  const watcher = watchPanel(render)
  await settle()
  emit(newer)
  emit(newer)
  emit(original)
  emit({ ...newer, requestId: crypto.randomUUID(), toolId: 'unknown' })
  read.resolve({ [key(original)]: original })
  await settle()
  expect(render).toHaveBeenCalledExactlyOnceWith(newer.toolId)
  watcher.stop()
})

it('does not replay a canceled popup request from an in-flight storage read', async () => {
  const read = Promise.withResolvers<unknown>()
  session.get.mockReturnValue(read.promise)
  const watcher = watchPanel(render)
  await settle()
  listeners.forEach(listener => listener({ [key(newer)]: {} }))
  read.resolve({ [key(newer)]: newer })
  await settle()
  expect(render).not.toHaveBeenCalled()
  emit(original)
  expect(render).toHaveBeenCalledExactlyOnceWith(original.toolId)
  watcher.stop()
})

it('honors manual selection during asynchronous initialization', async () => {
  session.get.mockResolvedValue({ [key(newer)]: newer })
  const watcher = watchPanel(render)
  watcher.manual()
  await settle()
  expect(render).not.toHaveBeenCalled()
  watcher.stop()
})

it('keeps listening after read failure and processes different requests within one millisecond once each', async () => {
  session.get.mockRejectedValue(Error())
  session.remove.mockRejectedValue(Error())
  const watcher = watchPanel(render)
  await settle()
  const first = { ...original, createdAt: now }
  emit(first)
  emit(newer)
  emit(first)
  expect(render.mock.calls).toEqual([[first.toolId], [newer.toolId]])
  watcher.stop()
})

it('isolates simultaneous windows and detaches only the stopped listener', async () => {
  const second = vi.fn()
  getCurrent.mockResolvedValueOnce({ id: 101 }).mockResolvedValueOnce({ id: 202 })
  const a = watchPanel(render)
  const b = watchPanel(second)
  await settle()
  expect(listeners.size).toBe(2)
  emit(newer)
  expect(second).not.toHaveBeenCalled()
  expect(session.remove).toHaveBeenCalledExactlyOnceWith(key(newer))
  a.stop()
  emit(other)
  expect(second).toHaveBeenCalledExactlyOnceWith(other.toolId)
  expect(render).toHaveBeenCalledExactlyOnceWith(newer.toolId)
  b.stop()
  expect(listeners.size).toBe(0)
})

it('keeps manual selection and opening failure local to one window', async () => {
  const second = vi.fn()
  getCurrent.mockResolvedValueOnce({ id: 101 }).mockResolvedValueOnce({ id: 202 })
  const a = watchPanel(render)
  const b = watchPanel(second)
  await settle()
  a.manual()
  open.mockRejectedValueOnce(Error())
  expect(await openPanel(101, original.toolId)).toBe('Could not open Side Panel.')
  await openPanel(202, newer.toolId)
  emit(written(0))
  expect(second).toHaveBeenCalledExactlyOnceWith(newer.toolId)
  expect(session.remove).toHaveBeenCalledExactlyOnceWith(key(written(0)))
  expect(render).not.toHaveBeenCalled()
  vi.setSystemTime(now + 1)
  await openPanel(101, original.toolId)
  emit(written(1))
  expect(render).toHaveBeenCalledExactlyOnceWith(original.toolId)
  expect(second).toHaveBeenCalledOnce()
  a.stop()
  b.stop()
})

it('survives Strict Mode cleanup before window lookup and during storage reads', async () => {
  watchPanel(render).stop()
  const read = Promise.withResolvers<unknown>()
  session.get.mockReturnValue(read.promise)
  const watcher = watchPanel(render)
  await settle()
  expect(listeners.size).toBe(1)
  const [late] = listeners
  watcher.stop()
  late!({ [key(newer)]: { newValue: newer } })
  read.resolve({ [key(original)]: original })
  await settle()
  expect(render).not.toHaveBeenCalled()
  expect(session.remove).not.toHaveBeenCalled()
  expect(listeners.size).toBe(0)
})
