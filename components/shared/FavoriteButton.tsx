import { Star } from 'lucide-react'
import type { Ref } from 'react'
import { Button } from '@/components/ui/button'
import type { ToolDefinition } from '@/core/registry/types'
import type { Favorites } from '@/hooks/useFavorites'

export function FavoriteButton({ tool, favorites, onToggle, ref, pending }: {
  tool: ToolDefinition
  favorites: Favorites
  ref?: Ref<HTMLButtonElement>
  pending?: boolean
  onToggle?: (button: HTMLButtonElement, update: ReturnType<Favorites['toggle']>) => void
}) {
  const active = favorites.ids?.includes(tool.id) ?? false
  const label = active ? 'Remove ' + tool.name + ' from favorites' : 'Add ' + tool.name + ' to favorites'

  return (
    <Button
      ref={ref}
      variant="secondary"
      className="size-8 shrink-0 border-transparent bg-transparent px-0 text-muted-foreground hover:bg-background aria-pressed:text-primary"
      aria-label={label}
      aria-pressed={active}
      aria-disabled={pending || undefined}
      title={label}
      disabled={!favorites.ids}
      onClick={event => {
        if (pending) return
        const update = favorites.toggle(tool.id)
        onToggle?.(event.currentTarget, update)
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
