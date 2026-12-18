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

export function observeActiveTab(render: (page: PageState) => void) {
  let windowId: number | undefined
  let tabId: number | undefined
  let revision = 0
  let copyRevision = 0
  let stopped = false
  let page: PageState = { kind: 'loading' }

  function show(next: PageState) {
    page = next
    render(next)
  }

  async function refresh() {
    if (stopped) return
    const request = ++revision
    show({ kind: 'loading' })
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
    if ('url' in change || 'title' in change || 'status' in change) void refresh()
  }

  function removed(id: number, info: { windowId: number }) {
    if (info.windowId !== windowId || (tabId !== undefined && id !== tabId)) return
    tabId = undefined
    void refresh()
  }

  async function copyUrl() {
    if (stopped || page.kind !== 'ready') return
    const target = page
    const request = revision
    const copy = ++copyRevision
    const stale = () => request !== revision || copy !== copyRevision
    let latest: PageState
    try {
      const [tab] = await browser.tabs.query({ active: true, windowId: target.windowId })
      if (stale()) return
      latest = currentPage(tab)
    } catch {
      if (!stale()) show({ kind: 'error' })
      return
    }
    if (latest.kind !== 'ready' || latest.tabId !== target.tabId ||
        latest.windowId !== target.windowId || latest.url !== target.url) {
      return refresh()
    }
    try {
      await navigator.clipboard.writeText(target.url)
      if (!stale()) show({ ...target, copied: true })
    } catch {
      if (!stale()) show({ ...target, copied: false })
    }
  }

  browser.tabs.onActivated.addListener(activated)
  browser.tabs.onUpdated.addListener(updated)
  browser.tabs.onRemoved.addListener(removed)
  void refresh()

  return {
    refresh,
    copyUrl,
    stop() {
      stopped = true
      revision++
      browser.tabs.onActivated.removeListener(activated)
      browser.tabs.onUpdated.removeListener(updated)
      browser.tabs.onRemoved.removeListener(removed)
    },
  }
}
