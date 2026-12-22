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

// Synthetic populated windows. The dashboard and the active tab in the other
// window survive the operation. IDs 4 and 5 are the only eligible targets.
function fixture() {
  const keep = { ...target, windowId: 3, id: 2, index: 1, audible: false, pinned: true }
  const first = { ...keep, id: 4, index: 2, pinned: false, title: 'Issue #123' }
  const second = { ...first, id: 5, windowId: 5, index: 1, title: 'Other' }
  const active = { ...second, id: 6, index: 0, active: true, url: 'https://other.test/' }
  const current = { ...home, tabs: [host, keep, first] }
  const remote = { ...win, tabs: [active, second] }
  const list = [current, remote]
  windows.getAll.mockImplementation(async () => structuredClone(list))
  function remove(id: number) {
    for (const w of list) {
      const index = w.tabs.findIndex(t => t.id === id)
      if (index < 0) continue
      w.tabs.splice(index, 1)
      tabs.onRemoved.emit(id, { windowId: w.id })
    }
  }
  tabs.remove.mockImplementation(async (id: number) => remove(id))
  return { list, current, remote, keep, first, second, active, remove }
}

const duplicates = () => snapshot().duplicates![0]!
const selection = () => [...snapshot().selected!]
async function reviewBoth() {
  const data = fixture()
  await start()
  manager.choose(duplicates(), 'select')
  manager.reviewSelection()
  expect(snapshot().confirmation).toEqual({ count: 2, windows: 2 })
  return data
}

it('selects explicitly, excludes keep and protected tabs and clears for search and view changes', async () => {
  fixture()
  await start()
  expect(selection()).toEqual([])
  manager.reviewSelection()
  expect(snapshot().confirmation).toBeUndefined()
  manager.choose(duplicates(), 'select', 2)
  manager.choose(duplicates(), 'select', 999)
  expect(selection()).toEqual([])
  manager.choose(duplicates(), 'select', 4)
  expect(selection()).toEqual([4])
  manager.choose(duplicates(), 'deselect', 4)
  expect(selection()).toEqual([])
  manager.choose(duplicates(), 'select')
  expect(selection()).toEqual([4, 5])
  manager.choose(duplicates(), 'deselect')
  expect(selection()).toEqual([])
  manager.choose(duplicates(), 'select')
  manager.searchDuplicates('#123')
  expect(selection()).toEqual([])
  manager.choose(duplicates(), 'select')
  manager.searchDuplicates('')
  expect(selection()).toEqual([])
  expect(windows.getAll).toHaveBeenCalledTimes(1)
  expect(tabs.remove).not.toHaveBeenCalled()
})

it('preserves compatible keep and selection, never selecting new or previously kept members', async () => {
  const { current, first, second, remove } = fixture()
  await start()
  const old = duplicates()
  manager.choose(old, 'select')
  manager.choose(old, 'keep', 4)
  expect(selection()).toEqual([5])
  current.tabs.push({ ...first, id: 7 })
  await manager.refresh()
  expect(duplicates()).toMatchObject({ id: old.id, keep: 4 })
  manager.choose(old, 'select')
  expect(selection()).toEqual([5])
  manager.choose(duplicates(), 'keep', 7)
  expect(selection()).toEqual([5])
  remove(7)
  await flush()
  expect(duplicates().keep).toBe(2)
  expect(selection()).toEqual([])
  manager.choose(duplicates(), 'select')
  second.url += '#changed'
  await manager.refresh()
  expect(selection()).toEqual([4])
  first.url = second.url
  await manager.refresh()
  expect(duplicates().id).not.toBe(old.id)
  expect(selection()).toEqual([])
  remove(4)
  await flush()
  expect(snapshot().duplicates).toEqual([])
})

it('drops a filtered selection when a title update hides the group', async () => {
  const { first } = fixture()
  await start()
  manager.searchDuplicates('#123')
  manager.choose(duplicates(), 'select')
  first.title = 'New title'
  await manager.refresh()
  expect(selection()).toEqual([])
  manager.choose(duplicates(), 'select')
  expect(selection()).toEqual([])
})

it('does not reuse a cancelled confirmation even for the same counts and tab IDs', async () => {
  await reviewBoth()
  const old = snapshot().confirmation
  manager.cancelBatch()
  manager.reviewSelection()
  await manager.closeSelected(old)
  expect(tabs.remove).not.toHaveBeenCalled()
})

it('keeps a valid dialog across unrelated refreshes and cancels on a keep tab navigation', async () => {
  const { keep } = await reviewBoth()
  const original = snapshot().confirmation
  windows.onFocusChanged.emit(3)
  await flush()
  expect(snapshot().confirmation).toBe(original)
  keep.url += '#changed'
  await manager.refresh()
  expect(snapshot().confirmation).toBeUndefined()
  await manager.closeSelected(original)
  expect(tabs.remove).not.toHaveBeenCalled()
})

it('closes only confirmed targets sequentially despite own removals, unrelated events and repeat submission', async () => {
  const { remove } = await reviewBoth()
  tabs.remove.mockImplementation(async (id: number) => {
    remove(id)
    tabs.onUpdated.emit(99, { url: 'https://other.test/' })
    windows.onFocusChanged.emit(5)
    await manager.act(row(), 'pin')
  })
  const confirmation = snapshot().confirmation
  await Promise.all([manager.closeSelected(confirmation), manager.closeSelected(confirmation)])
  expect(tabs.remove.mock.calls).toEqual([[4], [5]])
  expect(tabs.update).not.toHaveBeenCalled()
  expect(snapshot().message).toBe('2 duplicate tabs closed.')
  expect(snapshot().duplicates).toEqual([])
  expect(selection()).toEqual([])
})

it.each(['cancel', 'stop', 'revoke', 'missing grant', 'missing host', 'host moved', 'host navigating', 'replaced', 'reload',
  'activation', 'mute but audible', 'window removed', 'moved', 'pending', 'loading', 'different URL', 'missing target',
  'pinned', 'active', 'audible', 'unknown audible', 'private', 'private window', 'popup', 'keep missing',
  'keep navigated', 'keep loading', 'duplicate ID', 'duplicate window', 'missing window', 'last tab', 'failed read',
])('aborts the entire duplicate batch before removal on %s', async reason => {
  const { list, remote, current, second, keep } = await reviewBoth()
  switch (reason) {
    case 'cancel': manager.cancelBatch(); break
    case 'stop': manager.stop(); break
    case 'revoke': permissions.onRemoved.emit(permission); break
    case 'missing grant': permissions.contains.mockResolvedValue(false); break
    case 'missing host': tabs.getCurrent.mockResolvedValue(undefined); break
    case 'host navigating': tabs.getCurrent.mockResolvedValue({ ...host, pendingUrl: target.url }); break
    case 'host moved': tabs.getCurrent.mockResolvedValue({ ...host, windowId: 9 }); break
    case 'replaced': tabs.onReplaced.emit(21, 5); break
    case 'reload': tabs.onUpdated.emit(5, { status: 'loading' }); break
    case 'activation': tabs.onActivated.emit({ tabId: 5 }); break
    case 'mute but audible': tabs.onUpdated.emit(5, { audible: true, mutedInfo: { muted: true } }); break
    case 'window removed': windows.onRemoved.emit(5); break
    case 'moved': second.windowId = 3; current.tabs.push(second); remote.tabs.pop(); break
    case 'pending': Object.assign(second, { pendingUrl: second.url }); break
    case 'loading': second.status = 'loading'; break
    case 'different URL': second.url += '#changed'; break
    case 'missing target': remote.tabs.pop(); break
    case 'pinned': second.pinned = true; break
    case 'active': second.active = true; break
    case 'audible': second.audible = true; break
    case 'unknown audible': Reflect.deleteProperty(second, 'audible'); break
    case 'private': second.incognito = true; break
    case 'private window': remote.incognito = true; break
    case 'popup': remote.type = 'popup'; break
    case 'keep missing': current.tabs.splice(1, 1); break
    case 'keep navigated': keep.url += '#new'; break
    case 'keep loading': keep.status = 'loading'; break
    case 'duplicate ID': remote.tabs.push(second); break
    case 'duplicate window': list.push(remote); break
    case 'missing window': list.pop(); break
    case 'last tab': remote.tabs.shift(); break
    case 'failed read': windows.getAll.mockRejectedValueOnce(Error('PRIVATE')); break
  }
  await manager.closeSelected(snapshot().confirmation)
  expect(tabs.remove).not.toHaveBeenCalled()
  if (reason !== 'stop') expect(snapshot().confirmation).toBeUndefined()
})

it('rejects two individually safe targets that would collectively empty a window', async () => {
  const { first, remote, current } = fixture()
  current.tabs.pop()
  first.windowId = 5
  remote.tabs[0] = first
  await start()
  manager.choose(duplicates(), 'select')
  manager.reviewSelection()
  expect(snapshot().confirmation).toEqual({ count: 2, windows: 1 })
  await manager.closeSelected(snapshot().confirmation)
  expect(tabs.remove).not.toHaveBeenCalled()
  expect(snapshot().message).toMatch(/changed/)
})

it.each(['navigation', 'keep removed', 'external close', 'window loss', 'revoke', 'stop', 'pinned', 'active', 'audible',
  'rejection', 'unload cancelled', 'late permission loss'])('stops remaining duplicate work after %s', async reason => {
  const { second, remove } = await reviewBoth()
  tabs.remove.mockImplementationOnce(async (id: number) => {
    if (reason === 'rejection') throw Error('PRIVATE')
    if (reason === 'unload cancelled') return
    remove(id)
    switch (reason) {
      case 'navigation': second.url += '#new'; break
      case 'keep removed': remove(2); break
      case 'external close': remove(5); break
      case 'window loss': windows.onRemoved.emit(5); break
      case 'revoke': permissions.onRemoved.emit(permission); break
      case 'stop': manager.stop(); break
      case 'pinned': second.pinned = true; break
      case 'active': second.active = true; break
      case 'audible': second.audible = true; break
      case 'late permission loss': permissions.contains.mockResolvedValue(false); break
    }
  })
  await manager.closeSelected(snapshot().confirmation)
  expect(tabs.remove.mock.calls).toEqual([[4]])
  if (reason === 'revoke' || reason === 'late permission loss') {
    expect(snapshot()).toEqual({ access: 'revoked', busy: [], groups: [] })
  } else if (reason === 'rejection' || reason === 'unload cancelled') {
    expect(snapshot().message).toMatch(/Could not close|still open/)
  } else if (reason !== 'stop') {
    expect(snapshot().message).toMatch(/1 duplicate tab closed.*1 unattempted/)
    if (reason === 'external close') expect(snapshot().message).toMatch(/elsewhere/)
  }
})

it.each(['reload', 'stop', 'revoke'])('invalidates delayed duplicate preflight on %s', async reason => {
  const { list } = await reviewBoth()
  const pending = Promise.withResolvers<unknown>()
  windows.getAll.mockReturnValueOnce(pending.promise)
  const closing = manager.closeSelected(snapshot().confirmation)
  await tick()
  if (reason === 'reload') tabs.onUpdated.emit(2, { status: 'loading' })
  if (reason === 'stop') manager.stop()
  if (reason === 'revoke') permissions.onRemoved.emit(permission)
  pending.resolve(list)
  await closing
  expect(tabs.remove).not.toHaveBeenCalled()
})
