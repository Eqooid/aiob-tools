import { Star } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { ToolDefinition } from '@/core/registry/types'
import type { Favorites } from '@/hooks/useFavorites'

export function FavoriteButton({ tool, favorites, onToggle }: {
  tool: ToolDefinition
  favorites: Favorites
  onToggle?: () => void
}) {
  const active = favorites.ids?.includes(tool.id) ?? false
  const label = active ? 'Remove ' + tool.name + ' from favorites' : 'Add ' + tool.name + ' to favorites'

  return (
    <Button
      variant="secondary"
      className="size-8 shrink-0 border-transparent bg-transparent px-0 text-muted-foreground hover:bg-background aria-pressed:text-primary"
      aria-label={label}
      aria-pressed={active}
      title={label}
      disabled={!favorites.ids}
      onClick={() => {
        onToggle?.()
        void favorites.toggle(tool.id)
      }}
    >
      <Star size={16} fill={active ? 'currentColor' : 'none'} aria-hidden="true" />
    </Button>
  )
}

export function FavoriteError({ favorites }: { favorites: Favorites }) {
  if (!favorites.error) return null
  return (
    <p role="alert" className="text-[13px] text-error">
      {favorites.error}{' '}
      {!favorites.ids && (
        <button className="cursor-pointer underline focus-visible:outline-primary" onClick={favorites.retry}>
          Retry
        </button>
      )}
    </p>
  )
}
