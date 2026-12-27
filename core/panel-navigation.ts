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

export async function openPanel(windowId: number | null | undefined, toolId?: string) {
  if (!validWindow(windowId) || !browser.sidePanel?.open) return 'Side Panel is unavailable in this window.'
  if (toolId !== undefined && !panelTool(toolId)) return 'Side Panel tool unavailable.'
  const createdAt = Date.now()
  try {
    // Invoke open during the gesture. A running panel can act on a write immediately.
    await browser.sidePanel.open({ windowId })
  } catch {
    return 'Could not open Side Panel.'
  }
  if (!toolId) return
  try {
    const intent: Intent = { toolId, windowId, createdAt, requestId: crypto.randomUUID() }
    if (!validIntent(intent, windowId, Date.now())) return 'Choose the tool in the Side Panel.'
    await browser.storage.session.set({ [prefix(windowId) + intent.requestId]: intent })
  } catch {
    return 'Choose the tool in the Side Panel.'
  }
}

export function watchPanel(navigate: (id: string) => void) {
  let stopped = false
  let unsubscribe: (() => void) | undefined
  let latest = -1
  let lastManual = -1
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
        // A notification, including removal, supersedes this key's snapshot.
        if (initial && changedDuringRead?.has(key)) continue
        if (!initial) changedDuringRead?.add(key)
        if (value === undefined) continue
        void discard(key)
        if (!validIntent(value, windowId, now) || key !== namespace + value.requestId ||
          value.createdAt <= lastManual || value.createdAt < latest || (initial && value.createdAt <= previous)) continue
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
    // Manual selection wins ties. Distinct popup requests can still share a timestamp.
    manual() { lastManual = Date.now() },
    stop() {
      stopped = true
      unsubscribe?.()
    },
  }
}
