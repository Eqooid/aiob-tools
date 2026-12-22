import { browser, type Browser } from 'wxt/browser'
import { indexWindows, safe, type Index, type Plan } from './duplicates'

export const review = 'Tabs have changed. Review your selection.'
export type Change = { id?: number; leaving?: number; removed?: boolean; closedWindow?: number }

export function prepare(plan: Plan) {
  const watched = new Set([plan.dashboard, ...plan.targets.map(t => t.id), ...plan.retained.map(t => t.id)])
  const windows = new Set(plan.targets.map(t => t.windowId))
  const affected = new Set([...windows, plan.windowId, ...plan.retained.map(t => t.windowId)])
  const requested = new Set<number>()
  let changed = false
  let external = false

  function event({ id, leaving, removed, closedWindow }: Change) {
    if (removed && id !== undefined && requested.has(id)) return
    if ((id !== undefined && watched.has(id)) || (leaving !== undefined && windows.has(leaving)) ||
      (closedWindow !== undefined && affected.has(closedWindow))) {
      changed = true
      if (removed && plan.targets.some(t => t.id === id)) external = true
    }
  }

  async function execute(allowed: () => Promise<boolean>, active: () => boolean) {
    let closed = 0
    let failure = ''
    // Each read also checks the result of the previous request. Never retry a removal.
    try {
      while (true) {
        if (!await allowed() || !active()) return
        const host = await browser.tabs.getCurrent()
        if (!active()) return
        const list = await browser.windows.getAll({ populate: true, windowTypes: ['normal'] })
        if (!active()) return
        const index = indexWindows(list)
        if (!index) { failure = review; break }
        if (requested.size > closed) {
          const last = plan.targets[closed]!
          if (!index.sizes.get(last.windowId)) {
            failure = 'Could not verify the close. Check your windows.'
            break
          }
          if (list.some(win => win.tabs?.some(tab => tab.id === last.id))) {
            failure = 'A tab is still open. Check it before trying again.'
            break
          }
          closed++
        }
        if (closed === plan.targets.length) break
        if (changed || !safe(plan, closed, index, host)) {
          failure = external ? 'A tab was closed elsewhere. Review your selection.' : review
          break
        }
        const { id } = plan.targets[closed]!
        requested.add(id)
        try {
          await browser.tabs.remove(id)
        } catch {
          failure = 'Could not close the selected tab. Check your tabs.'
          break
        }
      }
    } catch {
      failure = requested.size > closed ? 'Could not verify the close. Check your tabs.' : 'Could not verify the selected tabs.'
    }
    const success = closed ? closed + ' duplicate tab' + (closed === 1 ? '' : 's') + ' closed.' : ''
    const left = plan.targets.length - requested.size
    const skipped = left && requested.size ? left + ' unattempted.' : ''
    return [success, failure, skipped].filter(Boolean).join(' ')
  }

  return {
    event, execute, count: plan.targets.length, windows: windows.size,
    valid: (index: Index, host?: Browser.tabs.Tab) => !changed && safe(plan, 0, index, host),
    get changed() { return changed },
  }
}
