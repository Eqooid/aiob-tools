import { browser } from 'wxt/browser'
import { closeBlock, groups, normal, validId, type Group, type Tab } from './tab-manager'

type Access = 'checking' | 'required' | 'requesting' | 'granted' | 'denied' | 'revoked' | 'error' | 'unavailable' | 'private'
export type Action = 'switch' | 'pin' | 'mute' | 'close'
export type State = {
  access: Access
  groups: Group[]
  identified?: boolean
  loading?: boolean
  message?: string
  error?: string
  pending?: Tab
  busy: number[]
}
export const initial: State = { access: 'checking', groups: [], busy: [] }
const permission = { permissions: ['tabs' as const] }
const changed = 'This tab changed. Review it before trying again.'
const missing = 'This tab is no longer available.'
const failures = {
  switch: 'Could not activate this tab.',
  pin: 'Could not change the pinned state.',
  mute: 'Could not change the mute setting.',
  close: 'Could not close this tab. Check whether it is still open.',
}

export function observeTabs(render: (state: State) => void) {
  const { tabs, windows, permissions } = browser
  let state = initial
  let stopped = false
  let epoch = 0
  let query = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let unsubscribe: (() => void) | undefined
  let pendingUrl: string | undefined
  let closing: Tab | undefined
  const labels = new Map<number, number>()
  // Navigation events invalidate targets even on a reload with the same URL.
  const revisions = new Map<number, number>()
  let revision = 0
  const interrupted = new Set<number>()

  function show(change: Partial<State>) {
    if (stopped) return
    state = { ...state, ...change }
    render(state)
  }

  function reset(access: Access) {
    epoch++
    query++
    clearTimeout(timer)
    timer = undefined
    unsubscribe?.()
    unsubscribe = undefined
    labels.clear()
    revisions.clear()
    interrupted.clear()
    pendingUrl = undefined
    closing = undefined
    state = { ...initial, access }
    if (!stopped) render(state)
  }

  const active = (session: number) => !stopped && session === epoch && state.access === 'granted'

  async function allowed(session: number) {
    if (!active(session)) return false
    try {
      const granted = await permissions.contains(permission)
      if (active(session) && !granted) reset('revoked')
      return active(session)
    } catch {
      if (active(session)) reset('error')
      return false
    }
  }

  async function refresh(manual = true) {
    if (!active(epoch) || (manual && state.loading)) return
    clearTimeout(timer)
    timer = undefined
    const session = epoch
    const request = ++query
    const start = revision
    if (manual) show({ loading: true, message: undefined })
    if (!await allowed(session) || request !== query) return
    try {
      const host = await tabs.getCurrent()
      if (request !== query || !active(session)) return
      if (host?.incognito) return reset('private')
      const list = await windows.getAll({ populate: true, windowTypes: ['normal'] })
      if (request !== query || !active(session)) return
      const snapshot = groups(list, host?.id, labels)
      const identified = snapshot.some(group => group.current)
      for (const [id, value] of revisions) if (value <= start) revisions.delete(id)
      if (state.pending) {
        const target = state.pending
        const group = snapshot.find(win => win.id === target.windowId)
        const tab = group?.tabs.find(t => t.id === target.id)
        const raw = list.find(win => win.id === target.windowId)?.tabs?.find(t => t.id === target.id)
        if (!tab || !group) cancel(missing)
        else if (raw?.url !== pendingUrl || tab.pinned !== target.pinned) cancel(changed)
        else {
          const block = closeBlock(tab, group.tabs.length, identified)
          if (block) cancel(block)
        }
      }
      show({ groups: snapshot, identified, error: undefined, loading: false })
    } catch {
      if (request === query && active(session)) show({ loading: false, error: 'Could not refresh tabs. Try again.' })
    }
  }

  function schedule() {
    if (timer === undefined && active(epoch)) timer = setTimeout(() => void refresh(false), 80)
  }

  function cancel(message?: string) {
    pendingUrl = undefined
    show({ pending: undefined, message })
  }

  function invalidate(id: number, reason = changed) {
    if (state.busy.includes(id)) interrupted.add(id)
    revisions.set(id, ++revision)
    if (state.pending?.id === id) cancel(reason)
    schedule()
  }

  function observe() {
    const updated = (id: number, change: { url?: string; status?: string; pendingUrl?: string }) => {
      if ('url' in change || change.pendingUrl || change.status === 'loading') invalidate(id)
      else schedule()
    }
    // Another tab leaving can make the target the last tab during validation.
    function leaving(windowId?: number) {
      if (closing && closing.windowId === windowId) interrupted.add(closing.id)
    }
    const removed = (id: number, info: { windowId: number }) => {
      leaving(info?.windowId)
      invalidate(id, missing)
    }
    const detached = (id: number, info: { oldWindowId: number }) => {
      leaving(info?.oldWindowId)
      invalidate(id)
    }
    const moved = (id: number) => invalidate(id)
    const replaced = (added: number, old: number) => { invalidate(old); invalidate(added) }
    const windowRemoved = (id: number) => {
      leaving(id)
      if (state.pending?.windowId === id) cancel('This window is no longer available.')
      schedule()
    }
    tabs.onUpdated.addListener(updated)
    tabs.onRemoved.addListener(removed)
    tabs.onReplaced.addListener(replaced)
    tabs.onAttached.addListener(moved)
    tabs.onDetached.addListener(detached)
    windows.onRemoved.addListener(windowRemoved)
    const changes = [tabs.onCreated, tabs.onMoved, tabs.onActivated, windows.onCreated, windows.onFocusChanged]
    for (const event of changes) event.addListener(schedule)
    return () => {
      tabs.onUpdated.removeListener(updated)
      tabs.onRemoved.removeListener(removed)
      tabs.onReplaced.removeListener(replaced)
      tabs.onAttached.removeListener(moved)
      tabs.onDetached.removeListener(detached)
      windows.onRemoved.removeListener(windowRemoved)
      for (const event of changes) event.removeListener(schedule)
    }
  }

  async function check(absent: Access = 'required') {
    const session = epoch
    try {
      const granted = await permissions.contains(permission)
      if (session !== epoch || stopped) return
      if (!granted) return reset(absent)
      if (state.access === 'granted') return
      show({ access: 'granted', loading: true })
      unsubscribe = observe()
      await refresh(false)
    } catch {
      if (epoch === session) reset('error')
    }
  }

  async function request() {
    if (stopped || !['required', 'denied', 'revoked'].includes(state.access)) return
    const session = epoch
    show({ access: 'requesting' })
    try {
      await permissions.request(permission)
      if (session === epoch && state.access === 'requesting') await check('denied')
    } catch {
      if (session === epoch && state.access === 'requesting') reset('error')
    }
  }

  async function revoke() {
    if (!active(epoch)) return
    reset('checking')
    const session = epoch
    try {
      await permissions.remove(permission)
    } catch { /* Recheck the actual grant even when removal fails. */ }
    if (session !== epoch) return
    await check('revoked')
    if (active(session)) show({ message: 'Could not revoke tab access. Try again.' })
  }

  async function perform(tab: Tab, action: Action, confirmedUrl?: string) {
    const { id, windowId } = tab
    const session = epoch
    if (!active(session) || state.busy.includes(id) || state.pending || closing) return
    const group = state.groups.find(win => win.id === windowId)
    if (!group?.tabs.some(t => t.id === id) || revisions.has(id)) {
      show({ message: changed })
      schedule()
      return
    }
    if (action === 'switch' && tab.self) return
    if (action === 'close') {
      const block = closeBlock(tab, group.tabs.length, !!state.identified)
      if (block) return show({ message: block })
      if (confirmedUrl !== undefined) closing = tab
    }
    show({ busy: [...state.busy, id], message: undefined })
    let failure = 'This window is no longer available.'
    try {
      if (!await allowed(session)) return
      const host = await tabs.getCurrent()
      if (!active(session)) return
      if (host?.incognito) return reset('private')
      // Read the populated window last so there is no further await before removal.
      const win = await windows.get(windowId, { populate: true })
      if (!active(session)) return
      const current = win.tabs?.find(t => t.id === id)
      if (!normal(win) || win.id !== windowId) return show({ message: failure })
      if (!current) return show({ message: missing })
      if (current.incognito !== false || current.windowId !== windowId || interrupted.has(id)) {
        return show({ message: changed })
      }
      failure = failures[action]
      if (action === 'close') {
        if (!validId(host?.id) || host.id === id || host.incognito !== false ||
          !state.groups.some(g => g.tabs.some(t => t.self && t.id === host.id)) ||
          !current.url || current.url.length > 8192 ||
          current.pendingUrl || current.status !== 'complete' || current.pinned !== tab.pinned ||
          (confirmedUrl !== undefined && current.url !== confirmedUrl)) return show({ message: changed })
        if (!win.tabs?.some(t => validId(t.id) && t.id !== id && t.windowId === windowId && t.incognito === false)) {
          return show({ message: 'The last tab in a window cannot be closed here.' })
        }
        if (confirmedUrl === undefined) {
          if (state.pending) return
          pendingUrl = current.url
          show({ pending: tab })
          return
        }
        await tabs.remove(id)
      } else if (action === 'switch') {
        if (!current.active) await tabs.update(id, { active: true })
        if (!win.focused && active(session)) {
          failure = 'Tab activated, but its window could not be focused.'
          if (!await allowed(session)) return
          if (interrupted.has(id)) {
            const activated = await tabs.get(id)
            if (!active(session)) return
            if (!activated.active || activated.windowId !== windowId || activated.incognito) return show({ message: failure })
          }
          const focused = await windows.update(windowId, { focused: true })
          if (active(session) && !focused?.focused) show({ message: failure })
        }
      } else if (action === 'pin') {
        if (current.pinned === tab.pinned) await tabs.update(id, { pinned: !current.pinned })
      } else if (!!current.mutedInfo?.muted === tab.muted) {
        await tabs.update(id, { muted: !tab.muted })
      }
    } catch {
      if (active(session)) show({ message: failure })
    } finally {
      if (active(session)) {
        if (closing?.id === id) closing = undefined
        interrupted.delete(id)
        show({ busy: state.busy.filter(value => value !== id) })
        schedule()
      }
    }
  }

  function confirm() {
    const target = state.pending
    const url = pendingUrl
    if (!target || !url) return
    cancel()
    return perform(target, 'close', url)
  }

  function added(change: { permissions?: string[] }) {
    if (change.permissions?.includes('tabs')) void check()
  }
  function removed(change: { permissions?: string[] }) {
    if (change.permissions?.includes('tabs')) reset('revoked')
  }

  if (browser.extension?.inIncognitoContext) reset('private')
  else if (!permissions || !tabs || !windows) reset('unavailable')
  else {
    permissions.onAdded.addListener(added)
    permissions.onRemoved.addListener(removed)
    void check()
  }

  return {
    request, revoke, check, refresh, confirm, cancel,
    act: (tab: Tab, action: Action) => perform(tab, action),
    stop() {
      stopped = true
      reset('checking')
      permissions?.onAdded.removeListener(added)
      permissions?.onRemoved.removeListener(removed)
    },
  }
}

export type Manager = ReturnType<typeof observeTabs>
