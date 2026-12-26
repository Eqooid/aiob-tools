import { catalogTools } from './dashboard'
import { toolRegistry } from './registry/registry'
import type { ToolDefinition } from './registry/types'

export function searchCatalog(query: string) {
  return toolRegistry.searchTools(query).filter(tool => catalogTools.includes(tool))
}

export function searchDashboard(query: string, registry = toolRegistry) {
  return registry.searchTools(query).filter(tool => tool.interfaces.includes('dashboard'))
}

export function selectedTool(results: readonly ToolDefinition[], id?: string, step: -1 | 0 | 1 = 0) {
  if (!results.length) return undefined
  const index = Math.max(0, results.findIndex(tool => tool.id === id))
  return results[(index + step + results.length) % results.length]
}

// Odd segments are literal matches. Keep the original spelling for display.
export function nameParts(name: string, query: string) {
  const term = query.trim().toLowerCase()
  const lower = name.toLowerCase()
  if (!term || lower.length !== name.length) return [name]

  const parts: string[] = []
  let start = 0
  for (let i = lower.indexOf(term); i !== -1; i = lower.indexOf(term, start)) {
    parts.push(name.slice(start, i), name.slice(i, i + term.length))
    start = i + term.length
  }
  parts.push(name.slice(start))
  return parts
}

type Key = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'isComposing' | 'repeat'>

export function paletteShortcut(event: Key) {
  return !event.isComposing && !event.altKey && !event.shiftKey &&
    event.ctrlKey !== event.metaKey && event.key.toLowerCase() === 'k'
}

export function searchKey(event: Key) {
  if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
  switch (event.key) {
    case 'ArrowDown': return 'next'
    case 'ArrowUp': return 'previous'
    case 'Enter': return event.repeat ? 'ignore' : 'open'
    case 'Escape': return 'escape'
  }
}

export function shouldClearPopupSearch(event: Key & { defaultPrevented: boolean }, query: string) {
  return !event.defaultPrevented && query.length > 0 && searchKey(event) === 'escape'
}
