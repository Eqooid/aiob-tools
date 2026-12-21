import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { observeTabs, type Manager, type State } from './browser-tabs'
import { filter } from './tab-manager'

const api = vi.hoisted(() => {
  function event() {
    const listeners = new Set<(...args: unknown[]) => void>()
    return {
      addListener: listeners.add.bind(listeners), removeListener: listeners.delete.bind(listeners),
      count: () => listeners.size, emit: (...args: unknown[]) => listeners.forEach(fn => fn(...args)),
    }
  }
  return {
    extension: { inIncognitoContext: false },
    permissions: { contains: vi.fn(), request: vi.fn(), remove: vi.fn(), onAdded: event(), onRemoved: event() },
    windows: { getAll: vi.fn(), get: vi.fn(), update: vi.fn(), onCreated: event(), onRemoved: event(), onFocusChanged: event() },
    tabs: { getCurrent: vi.fn(), update: vi.fn(), remove: vi.fn(), onCreated: event(), onActivated: event(),
      onUpdated: event(), onReplaced: event(), onRemoved: event(), onAttached: event(), onDetached: event(), onMoved: event() },
  }
})
vi.mock('wxt/browser', () => ({ browser: api }))

const { permissions, tabs, windows } = api
const permission = { permissions: ['tabs'] }
const host = { id: 1, windowId: 3, index: 0, incognito: false, active: true, url: 'chrome-extension://id/dashboard.html' }
const target = { ...host, id: 2, windowId: 5, active: false, status: 'complete', pinned: false, title: 'Project', url: 'https://example.test/?id=PRIVATE' }
const other = { ...target, id: 3, title: 'Other', index: 1 }
const win = { id: 5, incognito: false, type: 'normal', focused: false, tabs: [target, other] }
const home = { ...win, id: 3, focused: true, tabs: [host] }
const events = [tabs.onActivated, tabs.onCreated, tabs.onUpdated, tabs.onRemoved, tabs.onMoved, tabs.onAttached,
  tabs.onDetached, tabs.onReplaced, windows.onCreated, windows.onRemoved, windows.onFocusChanged]
const render = vi.fn<(state: State) => void>()
const snapshot = () => render.mock.calls.at(-1)![0]
const row = () => snapshot().groups[1]!.tabs[0]!
let manager: Manager
const tick = () => vi.advanceTimersByTimeAsync(0)
const flush = () => vi.advanceTimersByTimeAsync(80)
const begin = () => manager.act(row(), 'close')
async function start(granted = true) {
  permissions.contains.mockResolvedValue(granted)
  manager = observeTabs(render)
  await tick()
}
beforeEach(() => {
  vi.useFakeTimers()
  vi.resetAllMocks()
  api.extension.inIncognitoContext = false
  tabs.getCurrent.mockResolvedValue(host)
  windows.getAll.mockResolvedValue([win, home])
  windows.get.mockResolvedValue(win)
  windows.update.mockResolvedValue({ focused: true })
})
afterEach(() => {
  manager.stop()
  expect([...events, permissions.onAdded, permissions.onRemoved].every(e => e.count() === 0)).toBe(true)
  expect(JSON.stringify(render.mock.calls)).not.toContain('PRIVATE')
  vi.useRealTimers()
})

it('does not read windows or request until explicitly allowed, deduplicates and retries a denial', async () => {
  await start(false)
  expect(snapshot().access).toBe('required')
  expect(permissions.request).not.toHaveBeenCalled()
  await manager.refresh()
  expect(tabs.getCurrent).not.toHaveBeenCalled()
  expect(windows.getAll).not.toHaveBeenCalled()
  await Promise.all([manager.request(), manager.request()])
  expect(permissions.request).toHaveBeenCalledExactlyOnceWith(permission)
  expect(snapshot().access).toBe('denied')
  permissions.contains.mockResolvedValue(true)
  permissions.request.mockResolvedValue(true)
  await manager.request()
  expect(snapshot().access).toBe('granted')
  expect(windows.getAll).toHaveBeenCalledExactlyOnceWith({ populate: true, windowTypes: ['normal'] })
})

it('recovers from rejected permission requests and external grants', async () => {
  await start(false)
  permissions.request.mockRejectedValue(Error('PRIVATE'))
  await manager.request()
  expect(snapshot().access).toBe('error')
  await manager.check()
  expect(snapshot().access).toBe('required')
  permissions.contains.mockResolvedValue(true)
  permissions.onAdded.emit(permission)
  await tick()
  expect(snapshot().access).toBe('granted')
  expect(events.every(e => e.count() === 1)).toBe(true)
})

it('rechecks failed removal and clears data immediately when revoked', async () => {
  await start()
  permissions.remove.mockRejectedValueOnce(Error('PRIVATE'))
  await manager.revoke()
  expect(snapshot().message).toMatch(/revoke/)
  const previous = row()
  await begin()
  permissions.contains.mockResolvedValue(false)
  await manager.revoke()
  expect(permissions.remove).toHaveBeenCalledWith(permission)
  expect(snapshot()).toEqual({ access: 'revoked', busy: [], groups: [] })
  await manager.act(previous, 'pin')
  await manager.confirm()
  expect(tabs.update).not.toHaveBeenCalled()
  expect(tabs.remove).not.toHaveBeenCalled()
  expect(events.every(e => !e.count())).toBe(true)
})

it.each(['extension', 'dashboard'])('rejects a private %s before window discovery', async mode => {
  api.extension.inIncognitoContext = mode === 'extension'
  tabs.getCurrent.mockResolvedValue({ ...host, incognito: true })
  await start()
  expect(snapshot().access).toBe('private')
  expect(windows.getAll).not.toHaveBeenCalled()
})

it('coalesces all browser event types, allows later bursts and never polls or queries for searches', async () => {
  await start()
  for (const term of ['test', 'project', '/path', '']) filter(snapshot().groups, term)
  for (let i = 0; i < 30; i++) for (const event of events) event.emit(44, { title: 'Update' })
  expect(windows.getAll).toHaveBeenCalledTimes(1)
  await flush()
  expect(windows.getAll).toHaveBeenCalledTimes(2)
  tabs.onUpdated.emit(2, { title: 'New' })
  await flush()
  await vi.advanceTimersByTimeAsync(10000)
  expect(windows.getAll).toHaveBeenCalledTimes(3)
})

it('ignores stale reads overtaken by a browser event and recovers failed manual reads', async () => {
  await start()
  const slow = Promise.withResolvers<unknown>()
  windows.getAll.mockReturnValueOnce(slow.promise)
  const refresh = manager.refresh()
  await tick()
  tabs.onMoved.emit(2)
  windows.getAll.mockResolvedValue([home, { ...win, tabs: [other] }])
  await flush()
  slow.resolve([home, win])
  await refresh
  expect(row().id).toBe(3)
  windows.getAll.mockRejectedValueOnce(Error('PRIVATE'))
  await manager.refresh()
  expect(snapshot().error).toMatch(/refresh/)
  await manager.refresh()
  expect(snapshot().error).toBeUndefined()
})

it.each(['stop', 'revoke'])('never repopulates a late result after %s', async operation => {
  await start()
  const slow = Promise.withResolvers<unknown>()
  windows.getAll.mockReturnValueOnce(slow.promise)
  const refresh = manager.refresh()
  await tick()
  tabs.onCreated.emit(target)
  if (operation === 'stop') manager.stop()
  else permissions.onRemoved.emit(permission)
  const count = render.mock.calls.length
  slow.resolve([home, win])
  await refresh
  await flush()
  expect(render).toHaveBeenCalledTimes(count)
  expect(events.every(e => !e.count())).toBe(true)
})

it('isolates repeated mounts and multiple managers', async () => {
  permissions.contains.mockResolvedValue(true)
  observeTabs(render).stop()
  await start()
  const second = observeTabs(vi.fn())
  await tick()
  expect(events.every(e => e.count() === 2)).toBe(true)
  second.stop()
  expect(events.every(e => e.count() === 1)).toBe(true)
  expect(windows.getAll).toHaveBeenCalledTimes(2)
})

it.each(['switch', 'pin', 'mute'] as const)('revalidates and deduplicates %s operations', async action => {
  await start()
  await Promise.all([manager.act(row(), action), manager.act(row(), action)])
  const key = action === 'switch' ? 'active' : action === 'pin' ? 'pinned' : 'muted'
  expect(tabs.update).toHaveBeenCalledExactlyOnceWith(2, { [key]: true })
  if (action === 'switch') expect(windows.update).toHaveBeenCalledExactlyOnceWith(5, { focused: true })
  else expect(windows.update).not.toHaveBeenCalled()
  await flush()
  expect(windows.getAll).toHaveBeenCalledTimes(2)
})

it('unpins and unmutes from fresh state without reversing a stale request', async () => {
  const busy = { ...win, tabs: [{ ...target, audible: true, pinned: true, mutedInfo: { muted: true } }, other] }
  windows.getAll.mockResolvedValue([home, busy])
  windows.get.mockResolvedValue(busy)
  await start()
  await manager.act(row(), 'pin')
  await manager.act(row(), 'mute')
  expect(tabs.update.mock.calls).toEqual([[2, { pinned: false }], [2, { muted: false }]])
  windows.get.mockResolvedValue(win)
  await manager.act(row(), 'pin')
  await manager.act(row(), 'mute')
  expect(tabs.update).toHaveBeenCalledTimes(2)
})

it('focuses an already active tab and reports partial focus failure separately', async () => {
  await start()
  windows.get.mockResolvedValue({ ...win, tabs: [{ ...target, active: true }] })
  windows.update.mockRejectedValue(Error('PRIVATE'))
  await manager.act(row(), 'switch')
  expect(tabs.update).not.toHaveBeenCalled()
  expect(snapshot().message).toMatch(/focused/)
})

it('activates within the current window without refocusing or activating the dashboard', async () => {
  const current = { ...home, tabs: [host, { ...target, windowId: 3 }] }
  windows.getAll.mockResolvedValue([current])
  windows.get.mockResolvedValue(current)
  await start()
  for (const tab of snapshot().groups[0]!.tabs) await manager.act(tab, 'switch')
  expect(tabs.update).toHaveBeenCalledExactlyOnceWith(2, { active: true })
  expect(windows.update).not.toHaveBeenCalled()
})

it.each(['switch', 'pin', 'mute', 'close'] as const)('rejects private, missing, moved or unauthorized targets for %s', async action => {
  await start()
  for (const change of [{ incognito: true }, { type: 'popup' }, { tabs: [] }, { tabs: [{ ...target, windowId: 6 }] },
    { tabs: [{ ...target, incognito: true }] }]) {
    windows.get.mockResolvedValueOnce({ ...win, ...change })
    await manager.act(row(), action)
    expect(snapshot().pending).toBeUndefined()
  }
  windows.get.mockRejectedValueOnce(Error('PRIVATE'))
  await manager.act(row(), action)
  expect(snapshot().message).toMatch(/window/)
  permissions.contains.mockResolvedValue(false)
  await manager.act(row(), action)
  expect(snapshot().access).toBe('revoked')
  expect(tabs.update).not.toHaveBeenCalled()
  expect(tabs.remove).not.toHaveBeenCalled()
  expect(windows.update).not.toHaveBeenCalled()
})

it.each(['switch', 'pin', 'mute'] as const)('handles %s rejection and revocation while validating', async action => {
  await start()
  tabs.update.mockRejectedValueOnce(Error('PRIVATE'))
  await manager.act(row(), action)
  expect(snapshot().message).toMatch(/Could not/)
  const deferred = Promise.withResolvers<unknown>()
  windows.get.mockReturnValueOnce(deferred.promise)
  const pending = manager.act(row(), action)
  await tick()
  permissions.onRemoved.emit(permission)
  deferred.resolve(win)
  await pending
  expect(tabs.update).toHaveBeenCalledTimes(1)
  expect(snapshot().groups).toEqual([])
})

it('requires confirmation, preserves pinned context, cancels and submits only once by ID', async () => {
  const pinned = { ...win, tabs: [{ ...target, pinned: true }, other] }
  windows.get.mockResolvedValue(pinned)
  windows.getAll.mockResolvedValue([home, pinned])
  await start()
  await begin()
  expect(snapshot().pending?.pinned).toBe(true)
  manager.cancel()
  await manager.confirm()
  expect(tabs.remove).not.toHaveBeenCalled()
  const match = filter(snapshot().groups, 'Project')[0]!.tabs[0]!
  await manager.act(match, 'close')
  await manager.refresh()
  await Promise.all([manager.confirm(), manager.confirm()])
  expect(tabs.remove).toHaveBeenCalledExactlyOnceWith(2)
  windows.getAll.mockResolvedValue([home, { ...win, tabs: [other] }])
  await flush()
  expect(row().id).toBe(3)
})

it('protects the dashboard, unidentified host and last tab before opening a dialog', async () => {
  await start()
  await manager.act(snapshot().groups[0]!.tabs[0]!, 'close')
  expect(snapshot().message).toMatch(/dashboard/)
  windows.getAll.mockResolvedValue([home, { ...win, tabs: [target] }])
  await manager.refresh()
  await begin()
  expect(snapshot().message).toMatch(/last tab/)
  tabs.getCurrent.mockResolvedValue(undefined)
  windows.getAll.mockResolvedValue([home, win])
  await manager.refresh()
  await begin()
  expect(snapshot().message).toMatch(/identity/)
  expect(windows.get).not.toHaveBeenCalled()
  expect(tabs.remove).not.toHaveBeenCalled()
})

it.each([
  'query', 'fragment', 'url', 'pending', 'loading', 'reload', 'back', 'replace', 'move', 'removed',
  'private', 'popup', 'missing host', 'self', 'last', 'window closed', 'revoke', 'lost access', 'unmount', 'pin change',
])('rejects close after %s during confirmation', async change => {
  await start()
  await begin()
  expect(snapshot().pending?.id).toBe(2)
  const update = (patch: Partial<typeof target> & { pendingUrl?: string }) =>
    windows.get.mockResolvedValue({ ...win, tabs: [{ ...target, ...patch }, other] })
  switch (change) {
    case 'query': update({ url: 'https://example.test/?id=2' }); break
    case 'fragment': update({ url: target.url + '#x' }); break
    case 'url': update({ url: 'https://other.test/' }); break
    case 'pending': update({ pendingUrl: target.url }); break
    case 'loading': update({ status: 'loading' }); break
    case 'reload': tabs.onUpdated.emit(2, { status: 'loading' }); break
    case 'back': tabs.onUpdated.emit(2, { url: 'other' }); tabs.onUpdated.emit(2, { url: target.url }); break
    case 'replace': tabs.onReplaced.emit(4, 2); break
    case 'move': tabs.onDetached.emit(2); tabs.onAttached.emit(2); break
    case 'removed': tabs.onRemoved.emit(2); break
    case 'private': windows.get.mockResolvedValue({ ...win, incognito: true }); break
    case 'popup': windows.get.mockResolvedValue({ ...win, type: 'popup' }); break
    case 'missing host': tabs.getCurrent.mockResolvedValue(undefined); break
    case 'self': tabs.getCurrent.mockResolvedValue(target); break
    case 'last': windows.get.mockResolvedValue({ ...win, tabs: [target] }); break
    case 'window closed': windows.onRemoved.emit(5); break
    case 'revoke': permissions.onRemoved.emit(permission); break
    case 'lost access': permissions.contains.mockResolvedValue(false); break
    case 'unmount': manager.stop(); break
    case 'pin change': update({ pinned: true }); break
  }
  await manager.confirm()
  await flush()
  expect(tabs.remove).not.toHaveBeenCalled()
})

it.each(['reload', 'revocation', 'unmount', 'last tab', 'window loss', 'detach'])('blocks removal on %s while awaiting fresh window contents', async op => {
  await start()
  await begin()
  const deferred = Promise.withResolvers<unknown>()
  windows.get.mockReturnValueOnce(deferred.promise)
  const pending = manager.confirm()
  await tick()
  if (op === 'reload') tabs.onUpdated.emit(2, { status: 'loading' })
  if (op === 'last tab') tabs.onRemoved.emit(3, { windowId: 5 })
  if (op === 'window loss') windows.onRemoved.emit(5)
  if (op === 'detach') tabs.onDetached.emit(3, { oldWindowId: 5 })
  if (op === 'revocation') permissions.onRemoved.emit(permission)
  if (op === 'unmount') manager.stop()
  deferred.resolve(win)
  await pending
  expect(tabs.remove).not.toHaveBeenCalled()
})

it('reconciles after a rejected removal without retrying', async () => {
  await start()
  tabs.remove.mockRejectedValue(Error('PRIVATE'))
  await begin()
  await manager.confirm()
  await flush()
  expect(snapshot().message).toMatch(/Could not close/)
  expect(row().id).toBe(2)
  expect(windows.getAll).toHaveBeenCalledTimes(2)
  expect(tabs.remove).toHaveBeenCalledExactlyOnceWith(2)
})
