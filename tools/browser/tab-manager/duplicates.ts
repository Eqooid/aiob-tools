import type { Browser } from 'wxt/browser'
import { normal, validId, type Group, type Tab } from './tab-manager'

type Member = { tab: Tab; label: string; protection: string }
export type Duplicate = { id: number; members: Member[]; keep: number; manual: boolean }
export type Selection = ReadonlySet<number>

function eligible(tab: Browser.tabs.Tab) {
  const raw = tab.url
  const committed = tab.status === 'complete' || (tab.discarded === true && tab.status === 'unloaded')
  if (!raw || raw.length > 8192 || !/^https?:\/\/[^/\s]/i.test(raw) || /[\s\\]/.test(raw) ||
    tab.pendingUrl || !committed || !validId(tab.index) ||
    typeof tab.pinned !== 'boolean' || typeof tab.active !== 'boolean' || typeof tab.audible !== 'boolean') return false
  try {
    const url = new URL(raw)
    return !url.username && !url.password
  } catch {
    return false
  }
}

// Private browser snapshot. Count valid window occupants even when their URL is excluded.
export function indexWindows(windows: Browser.windows.Window[]) {
  const tabs = new Map<number, Browser.tabs.Tab>()
  const sizes = new Map<number, number>()
  for (const win of windows) {
    if (!normal(win) || !validId(win.id)) continue
    if (sizes.has(win.id)) return
    let size = 0
    for (const tab of win.tabs ?? []) {
      if (!validId(tab.id) || tab.windowId !== win.id || tab.incognito !== false) continue
      if (tabs.has(tab.id)) return
      tabs.set(tab.id, tab)
      size++
    }
    sizes.set(win.id, size)
  }
  return { tabs, sizes }
}

export type Index = NonNullable<ReturnType<typeof indexWindows>>

function priority(tab: Tab, current: boolean) {
  return tab.pinned ? 0 : tab.active ? 1 : tab.audible ? 2 : current ? 3 : 4
}

export function detect(index: Index, windows: Group[], previous: Duplicate[], urls: Map<number, string>,
  nextId: () => number, invalid: ReadonlyMap<number, number>) {
  const old = new Map(previous.map(group => [urls.get(group.id), group]))
  const buckets = new Map<string, { members: Member[]; best: number; keep: number }>()
  for (const win of windows) {
    for (const tab of win.tabs) {
      const raw = index.tabs.get(tab.id)
      if (tab.self || !raw?.url || !eligible(raw)) continue
      let bucket = buckets.get(raw.url)
      if (!bucket) {
        bucket = { members: [], best: Infinity, keep: tab.id }
        buckets.set(raw.url, bucket)
      }
      const rank = priority(tab, win.current)
      if (rank < bucket.best) {
        bucket.best = rank
        bucket.keep = tab.id
      }
      const protection = [tab.pinned && 'Pinned', tab.active && 'Active', tab.audible && 'Audible',
        win.tabs.length === 1 && 'Last tab'].filter(Boolean).join(' · ')
      bucket.members.push({ tab, label: win.label, protection })
    }
  }

  urls.clear()
  const result: Duplicate[] = []
  for (const [url, { members, keep }] of buckets) {
    if (members.length < 2) continue
    const prior = old.get(url)
    const ids = new Set(prior?.members.map(m => m.tab.id))
    const id = prior && members.some(m => ids.has(m.tab.id)) ? prior.id : nextId()
    const manual = prior?.manual && !invalid.has(prior.keep) && members.some(m => m.tab.id === prior.keep)
      ? prior.keep : undefined
    urls.set(id, url)
    result.push({ id, members, keep: manual ?? keep, manual: manual !== undefined })
  }
  return result
}

export function matches(groups: Duplicate[], query: string) {
  const term = query.trim().toLowerCase()
  return term ? groups.filter(g => g.members.some(m => m.tab.search.includes(term))) : groups
}

export function closable(group: Duplicate, member: Member) {
  return !member.protection && member.tab.id !== group.keep
}

export function stats(groups: Duplicate[], selected: Selection) {
  let total = 0
  let available = 0
  let checked = 0
  for (const group of groups) {
    total += group.members.length
    for (const member of group.members) {
      if (!closable(group, member)) continue
      available++
      if (selected.has(member.tab.id)) checked++
    }
  }
  return { groups: groups.length, total, extra: total - groups.length, available, checked }
}

export function reconcile(previous: Duplicate[], visible: Duplicate[], selected: Selection, invalid: ReadonlyMap<number, number>) {
  const before = new Map(previous.map(g => [g.id, g]))
  const result = new Set<number>()
  for (const group of visible) {
    const prior = before.get(group.id)
    if (!prior || prior.keep !== group.keep || invalid.has(group.keep)) continue
    const windows = new Map(prior.members.map(m => [m.tab.id, m.tab.windowId]))
    for (const m of group.members) {
      const { id, windowId } = m.tab
      if (selected.has(id) && !invalid.has(id) && windows.get(id) === windowId && closable(group, m)) result.add(id)
    }
  }
  return result
}

type Expected = Pick<Tab, 'id' | 'windowId' | 'pinned' | 'active' | 'audible'> & { url: string }
export type Plan = { targets: Expected[]; retained: Expected[]; dashboard: number; windowId: number }

export function planClose(groups: Duplicate[], urls: Map<number, string>, selected: Selection, dashboard: Tab) {
  const targets: Expected[] = []
  const retained: Expected[] = []
  for (const group of groups) {
    const chosen = group.members.filter(m => selected.has(m.tab.id))
    if (!chosen.length) continue
    const url = urls.get(group.id)
    const keep = group.members.find(m => m.tab.id === group.keep)
    if (!url || !keep || chosen.some(m => !closable(group, m))) return
    const capture = ({ id, windowId, pinned, active, audible }: Tab) => ({ id, windowId, pinned, active, audible, url })
    retained.push(capture(keep.tab))
    for (const member of chosen) targets.push(capture(member.tab))
  }
  if (!targets.length || targets.length !== selected.size) return
  return { targets, retained, dashboard: dashboard.id, windowId: dashboard.windowId }
}

// Validate the entire remaining batch against one populated read, including window survivors.
export function safe(plan: Plan, offset: number, index: Index, host?: Browser.tabs.Tab) {
  const dashboard = index.tabs.get(plan.dashboard)
  if (host?.id !== plan.dashboard || host.incognito !== false || host.windowId !== plan.windowId ||
    host.pendingUrl || host.status === 'loading' || dashboard?.windowId !== plan.windowId ||
    dashboard.pendingUrl || dashboard.status === 'loading') return false
  const remaining = new Map(index.sizes)
  const seen = new Set([plan.dashboard])
  const kept = new Set<string>()
  function unchanged(expected: Expected) {
    const tab = index.tabs.get(expected.id)
    if (!tab || seen.has(expected.id)) return false
    seen.add(expected.id)
    return tab.windowId === expected.windowId && eligible(tab) && tab.url === expected.url &&
      tab.active === expected.active && tab.pinned === expected.pinned && tab.audible === expected.audible
  }
  for (const member of plan.retained) {
    if (!unchanged(member)) return false
    kept.add(member.url)
  }
  for (let i = offset; i < plan.targets.length; i++) {
    const target = plan.targets[i]!
    if (!unchanged(target) || !kept.has(target.url) || target.active || target.audible || target.pinned) return false
    const count = remaining.get(target.windowId)
    if (!count || count <= 1) return false
    remaining.set(target.windowId, count - 1)
  }
  return true
}
