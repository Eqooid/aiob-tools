import { storage } from 'wxt/utils/storage'
import { dashboardTools } from './dashboard'
import type { ToolDefinition } from './registry/types'

const key = 'local:favoriteToolIds'

export function favoriteIds(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return dashboardTools.filter(tool => value.includes(tool.id)).map(tool => tool.id)
}

export function orderPopupTools(tools: readonly ToolDefinition[], ids: readonly string[], query: string) {
  if (query.trim() || !ids.length) return tools
  return [
    ...tools.filter(tool => ids.includes(tool.id)),
    ...tools.filter(tool => !ids.includes(tool.id)),
  ]
}

export function watchFavorites(onChange: (ids: string[]) => void, onError: () => void) {
  // Subscribe first. A change or unmount supersedes the pending initial read.
  let initial = true
  const unwatch = storage.watch<unknown>(key, value => {
    initial = false
    onChange(favoriteIds(value))
  })
  storage.getItem<unknown>(key).then(
    value => { if (initial) onChange(favoriteIds(value)) },
    () => { if (initial) onError() },
  )
  return () => {
    initial = false
    unwatch()
  }
}

export async function toggleFavorite(id: string) {
  if (!dashboardTools.some(tool => tool.id === id)) return
  // Serialize read-modify-write across extension pages, including rapid clicks.
  return navigator.locks.request(key, async () => {
    const ids = favoriteIds(await storage.getItem<unknown>(key))
    const removing = ids.includes(id)
    const next = removing ? ids.filter(item => item !== id) : favoriteIds([...ids, id])
    await storage.setItem(key, next)
    return removing ? 'removed' : 'added'
  })
}
