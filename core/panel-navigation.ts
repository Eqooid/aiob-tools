import { browser } from 'wxt/browser'
import { panelTool } from './sidepanel'

export const intentLifetime = 10_000
type Intent = { toolId: string; windowId: number; createdAt: number; requestId: string }
const prefix = (windowId: number) => 'sidePanelIntent:' + windowId + ':'
const validWindow = (id: unknown): id is number => typeof id === 'number' && Number.isSafeInteger(id) && id >= 0

export function validIntent(value: unknown, windowId: number, now: number): value is Intent {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 4) return false
  const data = value as Record<string, unknown>
  return validWindow(windowId) && data.windowId === windowId &&
    typeof data.toolId === 'string' && !!panelTool(data.toolId) &&
    typeof data.requestId === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(data.requestId) &&
    typeof data.createdAt === 'number' && Number.isSafeInteger(data.createdAt) &&
    data.createdAt > now - intentLifetime && data.createdAt <= now
}

async function discard(key: string) {
  try {
    await browser.storage.session.remove(key)
  } catch {
    // Expiration still bounds delivery when session storage becomes unavailable.
  }
}

async function send(windowId: number, toolId: string) {
  try {
    const intent: Intent = { toolId, windowId, createdAt: Date.now(), requestId: crypto.randomUUID() }
    // Each write owns its key. Removing it cannot race a newer write to the same window.
    const key = prefix(windowId) + intent.requestId
    await browser.storage.session.set({ [key]: intent })
    return key
  } catch {
    return undefined
  }
}

export async function openPanel(windowId: number | null | undefined, toolId?: string) {
  if (!validWindow(windowId) || !browser.sidePanel?.open) return 'Side Panel is unavailable in this window.'
  if (toolId !== undefined && !panelTool(toolId)) return 'Side Panel tool unavailable.'
  let delivery: Promise<string | undefined> | undefined
  try {
    // Start both calls during activation, before the popup can disappear.
    const opening = browser.sidePanel.open({ windowId })
    if (toolId) delivery = send(windowId, toolId)
    await opening
  } catch {
    const key = await delivery
    if (key) await discard(key)
    return 'Could not open Side Panel.'
  }
  if (delivery && !await delivery) return 'Choose the tool in the Side Panel.'
}

export function watchPanel(navigate: (id: string) => void) {
  let stopped = false
  let unsubscribe: (() => void) | undefined
  let latest = -1
  const seen = new Set<string>()

  async function start() {
    const { id } = await browser.windows.getCurrent()
    if (stopped || !validWindow(id)) return
    const windowId = id
    const storage = browser.storage.session
    const namespace = prefix(id)
    let changedDuringRead: Set<string> | undefined = new Set()

    function receive(entries: [string, unknown][], initial: boolean) {
      if (stopped) return
      const now = Date.now()
      const previous = latest
      let next: Intent | undefined
      for (const [key, value] of entries) {
        if (!key.startsWith(namespace)) continue
        // A newer notification, including removal after a failed open, supersedes this key's snapshot.
        if (initial && changedDuringRead?.has(key)) continue
        if (!initial) changedDuringRead?.add(key)
        if (value === undefined) continue
        void discard(key)
        if (!validIntent(value, windowId, now) || key !== namespace + value.requestId ||
          value.createdAt < latest || (initial && value.createdAt <= previous)) continue
        if (value.createdAt > latest) seen.clear()
        if (seen.has(value.requestId)) continue
        seen.add(value.requestId)
        latest = value.createdAt
        next = value
      }
      if (next) navigate(next.toolId)
    }

    function changed(changes: Record<string, { newValue?: unknown }>) {
      receive(Object.entries(changes).map(([key, change]) => [key, change.newValue]), false)
    }
    storage.onChanged.addListener(changed)
    unsubscribe = () => storage.onChanged.removeListener(changed)
    try {
      receive(Object.entries(await storage.get(null)), true)
    } finally {
      changedDuringRead = undefined
    }
  }

  void start().catch(() => {}) // Manual selection stays available if the browser denies access.
  return {
    manual() { latest = Date.now() },
    stop() {
      stopped = true
      unsubscribe?.()
    },
  }
}
