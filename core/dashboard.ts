import { toolRegistry } from './registry/registry'

export const dashboardTools = toolRegistry.getToolsByInterface('dashboard')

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
