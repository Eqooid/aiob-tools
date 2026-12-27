import { toolRegistry } from './registry/registry'
import type { ToolDefinition } from './registry/types'

export const panelTools = toolRegistry.getToolsByInterface('sidepanel')

export function defaultPanelTool(tools = panelTools) {
  return tools.find(tool => tool.id === 'page-inspector') ?? tools[0]
}

export function panelTool(id: string) {
  return panelTools.find(tool => tool.id === id)
}

export function panelGroups(query: string, registry = toolRegistry) {
  const term = query.trim().toLowerCase()
  const matches = new Set(registry.searchTools(term))
  const groups = new Map<string, ToolDefinition[]>()
  // Establish category order before filtering so it stays stable as the user types.
  for (const tool of registry.getToolsByInterface('sidepanel')) {
    const label = tool.category + ' Tools'
    const group = groups.get(label) ?? []
    groups.set(label, group)
    if (matches.has(tool) || label.toLowerCase().includes(term)) group.push(tool)
  }
  return [...groups].filter(([, tools]) => tools.length)
}
