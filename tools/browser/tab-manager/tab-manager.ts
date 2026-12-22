import type { Browser } from 'wxt/browser'

export function validId(id?: number): id is number {
  return id !== undefined && Number.isSafeInteger(id) && id >= 0
}

export function address(raw?: string) {
  if (raw && raw.length <= 8192) {
    try {
      const url = new URL(raw)
      switch (url.protocol) {
        case 'https:':
        case 'http:':
          return { host: url.host, path: url.origin + url.pathname }
        case 'file:': return { host: 'Local file' }
        case 'chrome-extension:': return { host: 'Extension page' }
        case 'chrome:':
        case 'edge:':
        case 'about:':
          return { host: url.hostname === 'newtab' || url.pathname === 'newtab' ? 'New tab' : 'Browser page' }
      }
    } catch { /* Use the same fallback for malformed and unsupported addresses. */ }
  }
  return { host: 'URL unavailable' }
}

function title(raw: string | undefined, fallback: string) {
  if (!raw || raw.length > 4096) return fallback
  const clean = raw.replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim()
  // Browsers sometimes use the entire URL or a local path as a temporary title.
  if (!clean || /:\/\/|(?:data|blob|file|javascript|about):|[\\/]{2}|[a-z]:\\|^\//i.test(clean)) return fallback
  for (const word of clean.split(/\s+/)) {
    const colon = word.indexOf(':', 1)
    if (colon !== -1 && word.lastIndexOf('@') > colon + 1) return fallback
    // Allow standalone issue numbers and closing punctuation, but not attached URL fragments.
    const marker = word.search(/[?#]/)
    if (marker === -1) continue
    if (/^\(?#\d+[),.:;!?]*$/.test(word)) continue
    if (!/^[?!#…"'”’)]*$/.test(word.slice(marker))) return fallback
  }
  return Array.from(clean).slice(0, 256).join('')
}

export function normal(win: Browser.windows.Window) {
  return win.type === 'normal' && win.incognito === false && validId(win.id)
}

export function groups(windows: Browser.windows.Window[], dashboard: number | undefined, labels: Map<number, number>) {
  const result = []
  for (const win of windows) {
    if (!normal(win) || !validId(win.id)) continue
    const id = win.id
    const tabs = (win.tabs ?? []).flatMap(tab => {
      if (!validId(tab.id) || tab.windowId !== id || tab.incognito !== false) return []
      const { host, path } = address(tab.url)
      const self = tab.id === dashboard
      const hideTitle = !!tab.url && (host === 'Local file' || host === 'URL unavailable')
      const name = self ? 'Aiob Tools Dashboard' : hideTitle ? host : title(tab.title, host)
      return [{
        id: tab.id, windowId: id, index: tab.index, name, host, self,
        search: (name + '\n' + (path ?? host)).toLowerCase(),
        active: tab.active, pinned: tab.pinned, muted: !!tab.mutedInfo?.muted,
        audible: !!tab.audible, discarded: tab.discarded, loading: tab.status === 'loading' || !!tab.pendingUrl,
      }]
    }).sort((a, b) => a.index - b.index)
    if (!tabs.length) continue
    const current = tabs.some(t => t.self)
    result.push({ id, current, focused: win.focused, tabs, label: current ? 'Current Window' : '' })
  }
  const ids = new Set(result.map(win => win.id))
  for (const id of labels.keys()) if (!ids.has(id)) labels.delete(id)
  let next = 2
  const used = new Set(labels.values())
  for (const win of result) {
    if (win.current) continue
    if (!labels.has(win.id)) {
      while (used.has(next)) next++
      labels.set(win.id, next++)
    }
    win.label = 'Window ' + labels.get(win.id)
  }
  return result.sort((a, b) => Number(b.current) - Number(a.current))
}

export type Group = ReturnType<typeof groups>[number]
export type Tab = Group['tabs'][number]

export function filter(groups: Group[], query: string) {
  const term = query.trim().toLowerCase()
  if (!term) return groups
  return groups.flatMap(group => {
    const tabs = group.tabs.filter(tab => tab.search.includes(term))
    return tabs.length ? [{ ...group, tabs }] : []
  })
}

export function closeBlock(tab: Tab, count: number, identified: boolean) {
  if (!identified) return 'Dashboard identity unavailable. Refresh to retry.'
  if (tab.self) return 'This dashboard cannot close itself.'
  if (count <= 1) return 'The last tab in a window cannot be closed here.'
  if (tab.loading) return 'Wait for this tab to finish loading.'
}
