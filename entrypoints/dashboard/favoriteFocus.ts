import { catalogTools } from '../../core/dashboard'

// Keep the deleted row's place in registry order even if other rows also changed.
export function adjacentFavorite(removedId: string, remaining: readonly string[]) {
  const index = catalogTools.findIndex(tool => tool.id === removedId)
  if (index < 0 || remaining.includes(removedId)) return undefined
  const available = (tool: { id: string }) => remaining.includes(tool.id)
  return catalogTools.slice(index + 1).find(available)?.id ??
    catalogTools.slice(0, index).reverse().find(available)?.id
}
