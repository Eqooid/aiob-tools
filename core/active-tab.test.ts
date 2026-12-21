import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { currentPage, observeActiveTab, type PageState } from './active-tab'

const api = vi.hoisted(() => {
  function event() {
    const listeners = new Set<(...args: unknown[]) => void>()
    return {
      addListener: listeners.add.bind(listeners),
      removeListener: listeners.delete.bind(listeners),
      emit: (...args: unknown[]) => listeners.forEach(fn => fn(...args)),
      count: () => listeners.size,
    }
  }
  return {
    windows: { getCurrent: vi.fn() },
    permissions: { onAdded: event(), onRemoved: event() },
    tabs: { query: vi.fn(), onActivated: event(), onUpdated: event(), onRemoved: event(),
      onReplaced: event(), onDetached: event() },
  }
})

vi.mock('wxt/browser', () => ({ browser: api }))

const first = { id: 1, windowId: 7, active: true, url: 'https://one.test/', title: 'One', status: 'complete' }
const second = { ...first, id: 2, url: 'http://two.test/', title: 'Two' }

it.each([
  ['http://one.test:8080/a?q=abc#section', 'one.test', 'HTTP'],
  ['https://two.test/', 'two.test', 'HTTPS'],
  ['https://bücher.test/', 'xn--bcher-kva.test', 'HTTPS'],
  ['https://one.test/' + 'x'.repeat(8000), 'one.test', 'HTTPS'],
])('normalizes authorized page metadata %#', (url, hostname, protocol) => {
  expect(currentPage({ ...first, url })).toEqual({
    kind: 'ready', tabId: 1, windowId: 7, url: new URL(url).href, title: 'One', hostname, protocol, status: 'Complete',
  })
})

it.each([undefined, '', '  '])('allows missing title %j and status', title => {
  expect(currentPage({ ...first, title, status: undefined })).toMatchObject({
    kind: 'ready', title: undefined, status: undefined, url: first.url,
  })
})

it.each([
  undefined, { ...first, id: undefined }, { ...first, windowId: undefined },
  { ...first, id: -1 }, { ...first, windowId: 1.5 },
])('rejects missing tabs or invalid identities %#', tab => {
  expect(currentPage(tab)).toEqual({ kind: 'unavailable' })
})

it.each([
  'invalid', 'file:///private', 'data:text/plain,private', 'javascript:void(0)', 'about:blank',
  'chrome://extensions', 'edge://settings', 'chrome-extension://id/dashboard.html',
  'https://user:pass@one.test/', 'http://user@one.test/',
])('does not expose unsupported or credential-bearing page data %#', url => {
  expect(currentPage({ ...first, url })).toEqual({ kind: 'unavailable' })
})

it('keeps a missing URL distinct from a known unsupported page', () => {
  expect(currentPage({ ...first, url: undefined })).toEqual({ kind: 'access' })
  expect(currentPage({ id: 1, windowId: 7 })).toEqual({ kind: 'access' })
})

it('withholds previous metadata during navigation', () => {
  expect(currentPage({ ...first, pendingUrl: second.url })).toEqual({ kind: 'loading' })
  expect(currentPage({ ...first, status: 'loading' })).toEqual({ kind: 'loading' })
})

const { query, onActivated, onRemoved, onUpdated } = api.tabs
const writeText = vi.fn()
let page: PageState
let observer: ReturnType<typeof observeActiveTab>
const start = () => observeActiveTab(next => { page = next })
const settle = () => new Promise<void>(resolve => queueMicrotask(resolve))

beforeEach(async () => {
  vi.resetAllMocks()
  api.windows.getCurrent.mockResolvedValue({ id: 7 })
  query.mockResolvedValue([first])
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  observer = start()
  await settle()
})

afterEach(() => {
  observer.stop()
  vi.unstubAllGlobals()
})

it('rechecks the current window on tab access changes and releases permission listeners', async () => {
  query.mockResolvedValue([{ ...first, url: undefined }])
  api.permissions.onRemoved.emit({ permissions: ['tabs'] })
  await settle()
  expect(page.kind).toBe('access')
  query.mockResolvedValue([first])
  api.permissions.onAdded.emit({ permissions: ['tabs'] })
  await settle()
  expect(page).toEqual(currentPage(first))
  api.permissions.onRemoved.emit({ permissions: ['other'] })
  expect(query).toHaveBeenCalledTimes(3)
  observer.stop()
  expect(api.permissions.onRemoved.count()).toBe(0)
  expect(api.permissions.onAdded.count()).toBe(0)
})

it('binds to one window and ignores unrelated events', async () => {
  expect(query).toHaveBeenCalledExactlyOnceWith({ active: true, windowId: 7 })
  expect(page).toEqual(currentPage(first))
  onActivated.emit({ tabId: 2, windowId: 8 })
  onUpdated.emit(2, { status: 'complete' }, { ...second, active: false })
  onUpdated.emit(2, { title: 'Other' }, { ...second, windowId: 8 })
  onUpdated.emit(1, { audible: true }, first)
  onRemoved.emit(1, { windowId: 8 })
  onRemoved.emit(2, { windowId: 7 })
  expect(query).toHaveBeenCalledTimes(1)
  query.mockResolvedValue([{ ...second, windowId: 8 }])
  await observer.refresh()
  expect(page).toEqual({ kind: 'unavailable' })
})

it('clears the page immediately on activation and rechecks navigation and access', async () => {
  query.mockResolvedValue([second])
  onActivated.emit({ tabId: 2, windowId: 7 })
  expect(page).toEqual({ kind: 'loading' })
  await settle()
  expect(page).toEqual(currentPage(second))
  query.mockResolvedValue([{ ...second, title: 'Changed' }])
  onUpdated.emit(2, { title: 'Changed' }, second)
  await settle()
  expect(page).toMatchObject({ title: 'Changed' })
  query.mockResolvedValue([{ id: 2, windowId: 7 }])
  onUpdated.emit(2, { status: 'complete' }, second)
  await settle()
  expect(page).toEqual({ kind: 'access' })
  query.mockResolvedValue([first])
  await observer.refresh()
  expect(page).toEqual(currentPage(first))
})

it('discards delayed results after closing the tab and recovers on activation', async () => {
  const old = Promise.withResolvers<unknown>()
  query.mockReturnValueOnce(old.promise).mockResolvedValue([])
  const pending = observer.refresh()
  onRemoved.emit(1, { windowId: 7 })
  await settle()
  expect(page).toEqual({ kind: 'unavailable' })
  query.mockResolvedValue([second])
  onActivated.emit({ tabId: 2, windowId: 7 })
  await settle()
  old.resolve([first])
  await pending
  expect(page).toEqual(currentPage(second))
})

it('keeps the latest refresh even if the previous request fails late', async () => {
  const old = Promise.withResolvers<unknown>()
  query.mockReturnValueOnce(old.promise).mockResolvedValue([second])
  const pending = observer.refresh()
  await observer.refresh()
  old.reject(new Error())
  await pending
  expect(page).toEqual(currentPage(second))
})

it('recovers after window and tab API errors without exposing exceptions', async () => {
  observer.stop()
  api.windows.getCurrent.mockRejectedValueOnce(new Error('private'))
  observer = start()
  await settle()
  expect(page).toEqual({ kind: 'error' })
  query.mockRejectedValueOnce(new Error('private'))
  await observer.refresh()
  expect(page).toEqual({ kind: 'error' })
  await observer.refresh()
  expect(page).toEqual(currentPage(first))
})

it('cleans up on remount and ignores pending work after disposal', async () => {
  const pending = observer.refresh()
  observer.stop()
  await pending
  expect(page).toEqual({ kind: 'loading' })
  observer = start()
  for (const event of [onActivated, onUpdated, onRemoved, api.tabs.onReplaced, api.tabs.onDetached]) expect(event.count()).toBe(1)
  observer.stop()
  for (const event of [onActivated, onUpdated, onRemoved, api.tabs.onReplaced, api.tabs.onDetached]) expect(event.count()).toBe(0)
})

it('copies only on request and reports clipboard failure', async () => {
  expect(writeText).not.toHaveBeenCalled()
  await observer.copyUrl()
  expect(writeText).toHaveBeenCalledExactlyOnceWith(first.url)
  expect(page).toMatchObject({ copied: true })
  writeText.mockRejectedValueOnce(new Error())
  await observer.copyUrl()
  expect(page).toMatchObject({ copied: false })
})

it('rejects stale copies even before the activation event arrives', async () => {
  query.mockResolvedValue([{ id: 2, windowId: 7 }])
  await observer.copyUrl()
  await observer.copyUrl()
  expect(writeText).not.toHaveBeenCalled()
  expect(page).toEqual({ kind: 'access' })
})

it('ignores clipboard completion on another tab', async () => {
  const result = Promise.withResolvers<void>()
  writeText.mockReturnValue(result.promise)
  const copy = observer.copyUrl()
  await settle()
  expect(writeText).toHaveBeenCalledOnce()
  query.mockResolvedValue([second])
  onActivated.emit({ tabId: 2, windowId: 7 })
  result.resolve()
  await copy
  expect(page).toEqual(currentPage(second))
})
