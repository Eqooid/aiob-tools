import { toolRegistry } from './registry/registry'

export const dashboardTools = toolRegistry.getToolsByInterface('dashboard')

// Panel shortcuts are discoverable without becoming dashboard workspaces.
export const catalogTools = toolRegistry.getAllTools().filter(tool =>
  tool.interfaces.includes('dashboard') || (tool.panelShortcut && tool.interfaces.includes('sidepanel')))

export function catalogHash(id: string) {
  return catalogTools.find(tool => tool.id === id && !tool.interfaces.includes('dashboard'))
    ? '#panel/' + id : toolHash(id)
}

export function toolHash(id: string) {
  if (!dashboardTools.some(tool => tool.id === id)) throw new Error('Unknown dashboard tool')
  return '#tool/' + encodeURIComponent(id)
}

export function resolveTool(hash: string) {
  if (!hash.startsWith('#tool/')) return undefined
  try {
    const id = decodeURIComponent(hash.slice('#tool/'.length))
    return dashboardTools.find(tool => tool.id === id)
  } catch {
    return undefined
  }
}
