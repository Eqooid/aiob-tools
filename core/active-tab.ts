import { browser } from 'wxt/browser'

type TabInfo = {
  id?: number
  windowId?: number
  title?: string
  url?: string
  pendingUrl?: string
  status?: string
}

export type PageState =
  | { kind: 'loading' | 'access' | 'unavailable' | 'error' }
  | {
      kind: 'ready'
      tabId: number
      windowId: number
      title?: string
      url: string
      hostname: string
      protocol: string
      status?: string
      copied?: boolean
    }

function validId(id?: number): id is number {
  return id !== undefined && Number.isSafeInteger(id) && id >= 0
}

export function currentPage(tab?: TabInfo): PageState {
  if (!tab || !validId(tab.id) || !validId(tab.windowId)) return { kind: 'unavailable' }
  // During navigation the committed URL can still describe the previous document.
  if (tab.pendingUrl || tab.status === 'loading') return { kind: 'loading' }
  if (!tab.url) return { kind: 'access' }

  let url: URL
  try {
    url = new URL(tab.url)
  } catch {
    return { kind: 'unavailable' }
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    return { kind: 'unavailable' }
  }

  return {
    kind: 'ready',
    tabId: tab.id,
    windowId: tab.windowId,
    title: tab.title?.trim() || undefined,
    url: url.href,
    hostname: url.hostname,
    protocol: url.protocol === 'https:' ? 'HTTPS' : 'HTTP',
    status: tab.status === 'complete' ? 'Complete' : undefined,
  }
}

export type ReadyPage = Extract<PageState, { kind: 'ready' }>

function samePage(a: ReadyPage, b: PageState) {
  return b.kind === 'ready' && a.tabId === b.tabId && a.windowId === b.windowId && a.url === b.url
}

export function observeActiveTab(render: (page: PageState, navigation: number) => void) {
  let windowId: number | undefined
  let tabId: number | undefined
  let revision = 0
  let navigation = 0
  let copyRevision = 0
  let stopped = false
  let page: PageState = { kind: 'loading' }

  function show(next: PageState) {
    if (page.kind === 'ready' && !samePage(page, next)) navigation++
    page = next
    render(next, navigation)
  }

  async function refresh(preservePage = false) {
    if (stopped) return
    const request = ++revision
    if (!preservePage) show({ kind: 'loading' })
    try {
      if (windowId === undefined) {
        const win = await browser.windows.getCurrent()
        if (request !== revision) return
        if (!validId(win.id)) return show({ kind: 'unavailable' })
        windowId = win.id
      }
      const [tab] = await browser.tabs.query({ active: true, windowId })
      if (request !== revision) return
      const active = tab?.windowId === windowId ? tab : undefined
      tabId = active?.id
      show(currentPage(active))
    } catch {
      if (request === revision) show({ kind: 'error' })
    }
  }

  function activated(info: { windowId: number; tabId: number }) {
    if (info.windowId !== windowId) return
    tabId = info.tabId
    void refresh()
  }

  function updated(id: number, change: TabInfo, tab: { windowId: number; active: boolean }) {
    if (tab.windowId !== windowId || !tab.active) return
    tabId = id
    if ('url' in change || change.status === 'loading' || change.pendingUrl) void refresh()
    else if ('title' in change || 'status' in change) void refresh(true)
  }

  function removed(id: number, info: { windowId: number }) {
    if (info.windowId !== windowId || (tabId !== undefined && id !== tabId)) return
    tabId = undefined
    void refresh()
  }

  function detached(id: number, info: { oldWindowId: number }) {
    removed(id, { windowId: info.oldWindowId })
  }

  function replaced(_added: number, removedId: number) {
    if (removedId === tabId) void refresh()
  }

  function isCurrent(target: ReadyPage, epoch: number) {
    return !stopped && navigation === epoch && samePage(target, page)
  }

  async function verify(target: ReadyPage, epoch: number) {
    if (!isCurrent(target, epoch)) return false
    try {
      const [tab] = await browser.tabs.query({ active: true, windowId: target.windowId })
      if (!isCurrent(target, epoch)) return false
      if (samePage(target, currentPage(tab))) return true
      await refresh()
    } catch {
      if (isCurrent(target, epoch)) show({ kind: 'error' })
    }
    return false
  }

  async function copyUrl() {
    if (stopped || page.kind !== 'ready') return
    const target = page
    const request = revision
    const copy = ++copyRevision
    const stale = () => request !== revision || copy !== copyRevision
    if (!await verify(target, navigation) || stale()) return
    try {
      await navigator.clipboard.writeText(target.url)
      if (!stale()) show({ ...target, copied: true })
    } catch {
      if (!stale()) show({ ...target, copied: false })
    }
  }

  // Metadata access can change independently of a temporary activeTab grant.
  function accessChanged(change: { permissions?: string[] }) {
    if (change.permissions?.includes('tabs')) void refresh()
  }

  browser.permissions?.onAdded.addListener(accessChanged)
  browser.permissions?.onRemoved.addListener(accessChanged)
  browser.tabs.onActivated.addListener(activated)
  browser.tabs.onUpdated.addListener(updated)
  browser.tabs.onRemoved.addListener(removed)
  browser.tabs.onReplaced.addListener(replaced)
  browser.tabs.onDetached.addListener(detached)
  void refresh()

  return {
    refresh,
    isCurrent,
    verify,
    copyUrl,
    stop() {
      stopped = true
      revision++
      browser.permissions?.onAdded.removeListener(accessChanged)
      browser.permissions?.onRemoved.removeListener(accessChanged)
      browser.tabs.onActivated.removeListener(activated)
      browser.tabs.onUpdated.removeListener(updated)
      browser.tabs.onRemoved.removeListener(removed)
      browser.tabs.onReplaced.removeListener(replaced)
      browser.tabs.onDetached.removeListener(detached)
    },
  }
}
