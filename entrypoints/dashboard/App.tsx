import { ChevronRight, Star } from 'lucide-react'
import { Component, lazy, Suspense, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { ThemeSelector } from '@/components/shared/ThemeSelector'
import { Brand } from '@/components/Brand'
import { Button } from '@/components/ui/button'
import { catalogHash, catalogTools, dashboardTools, resolveTool } from '@/core/dashboard'
import { CommandPalette } from './CommandPalette'
import { FavoriteButton, FavoriteError } from '@/components/shared/FavoriteButton'
import { useFavorites } from '@/hooks/useFavorites'
import { adjacentFavorite } from './favoriteFocus'

const components = new Map(dashboardTools.map(tool => [tool.id, lazy(tool.loadComponent)]))

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

class ToolBoundary extends Component<{ children: ReactNode }> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  override render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="space-y-3 p-6">
        <p role="alert">Couldn’t load this tool.</p>
        <Button onClick={() => location.reload()}>Reload page</Button>
      </div>
    )
  }
}

function Catalog({ onlyFavorites }: { onlyFavorites: boolean }) {
  const favorites = useFavorites()
  const stars = useRef(new Map<string, HTMLButtonElement>())
  const browse = useRef<HTMLAnchorElement>(null)
  const [pending, setPending] = useState<{ id: string; confirmed: boolean }>()
  const tools = onlyFavorites
    ? catalogTools.filter(tool => favorites.ids?.includes(tool.id))
    : catalogTools

  // The storage notification and the local write promise can arrive in either order.
  // Wait for the committed DOM so the replacement control is ready before paint.
  useLayoutEffect(() => {
    if (!pending) return
    if (!onlyFavorites) {
      setPending(undefined)
      return
    }
    if (!favorites.ids || favorites.ids.includes(pending.id)) return
    if (!pending.confirmed) {
      // The removed star can no longer blur if focus moves before the write resolves.
      const cancel = () => setPending(undefined)
      document.addEventListener('focusin', cancel, { once: true })
      return () => document.removeEventListener('focusin', cancel)
    }
    setPending(undefined)
    if (document.activeElement !== document.body || location.hash !== '#favorites') return
    const id = adjacentFavorite(pending.id, favorites.ids)
    const target = id ? stars.current.get(id) : browse.current
    if (target?.isConnected) target.focus()
  }, [pending, onlyFavorites, favorites.ids])

  return (
    <nav
      className="mx-auto max-w-3xl px-4 py-6"
      aria-label="Dashboard tools"
      onBlur={() => setPending(undefined)}
    >
      <h1 className="mb-3 text-lg font-semibold">{onlyFavorites ? 'Favorites' : 'Tools'}</h1>
      <FavoriteError favorites={favorites} />
      {onlyFavorites && favorites.ids?.length === 0 && (
        <div className="space-y-1 border-t py-4">
          <h2 className="font-medium">No favorite tools yet</h2>
          <p className="text-muted-foreground">Select the star next to a tool to add it here.</p>
          <a ref={browse} href="#" className="inline-block py-1 text-primary underline focus-visible:outline-primary">Browse all tools</a>
        </div>
      )}
      {tools.flatMap((tool, index) => [
        !onlyFavorites && tools[index - 1]?.category !== tool.category && (
          <h2 key={tool.category} className="mt-4 border-b py-2 text-xs font-semibold text-muted-foreground capitalize">{tool.category} Tools</h2>
        ),
        <div key={tool.id} className={'flex items-center gap-2 border-b pr-1' + (onlyFavorites ? ' first-of-type:border-t' : '')}>
          <a
            href={catalogHash(tool.id)}
            className="flex min-w-0 flex-1 items-center gap-3 px-2 py-3 hover:bg-surface focus-visible:outline-2 focus-visible:outline-primary"
          >
            <tool.icon size={20} className="shrink-0 text-primary" aria-hidden="true" />
            <span className="min-w-0 flex-1 font-medium wrap-anywhere">
              {tool.name}
              <span className="block text-[13px] font-normal text-muted-foreground">{tool.description}</span>
            </span>
            <ChevronRight size={16} aria-hidden="true" />
          </a>
          <FavoriteButton
            tool={tool}
            favorites={favorites}
            pending={onlyFavorites && pending?.id === tool.id}
            ref={button => {
              if (button) stars.current.set(tool.id, button)
              else stars.current.delete(tool.id)
            }}
            onToggle={(button, update) => {
              if (!onlyFavorites || document.activeElement !== button) return
              const request = { id: tool.id, confirmed: false }
              setPending(request)
              void update.then(result => {
                setPending(current => {
                  if (current !== request) return current
                  return result === 'removed' ? { ...request, confirmed: true } : undefined
                })
              })
            }}
          />
        </div>,
      ])}
    </nav>
  )
}

export default function App() {
  const hash = useSyncExternalStore(subscribe, () => location.hash)
  const onlyFavorites = hash === '#favorites'
  const tool = resolveTool(hash)
  const shortcut = catalogTools.find(item => item.interfaces.includes('sidepanel') && hash === catalogHash(item.id))
  const Tool = tool && components.get(tool.id)

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex flex-wrap items-center gap-2 border-b bg-surface px-4 py-2 sm:px-6">
        <Brand />
        <nav aria-label="Dashboard" className="ml-1 flex items-center gap-3 border-l pl-3 text-muted-foreground">
          <a
            href="#"
            aria-current={!hash ? 'page' : undefined}
            className="hover:underline focus-visible:outline-primary aria-[current=page]:font-medium aria-[current=page]:text-foreground"
          >
            All tools
          </a>
          <a
            href="#favorites"
            aria-label="Favorites"
            title="Favorites"
            aria-current={onlyFavorites ? 'page' : undefined}
            className="flex items-center gap-1.5 py-1 hover:underline focus-visible:outline-primary aria-[current=page]:font-medium aria-[current=page]:text-foreground"
          >
            <Star size={16} fill={onlyFavorites ? 'currentColor' : 'none'} aria-hidden="true" />
            <span className="hidden min-[420px]:inline">Favorites</span>
          </a>
        </nav>
        {tool && (
          <>
            <ChevronRight size={16} className="hidden text-muted-foreground sm:block" aria-hidden="true" />
            <h1 className="text-base font-semibold wrap-anywhere max-sm:order-last max-sm:w-full">{tool.name}</h1>
          </>
        )}
        <CommandPalette />
        <ThemeSelector />
      </header>
      {!hash || onlyFavorites ? (
        <main><Catalog onlyFavorites={onlyFavorites} /></main>
      ) : shortcut ? (
        <main className="space-y-2 p-6">
          <h1 className="text-base font-semibold">{shortcut.name}</h1>
          <p>On the webpage you want to inspect, click the Aiob Tools toolbar icon and choose <strong>Open Side Panel</strong>, then <strong>{shortcut.name}</strong>.</p>
          <a href="#" className="text-primary underline">Back to tools</a>
        </main>
      ) : Tool ? (
        <main className="flex flex-1 flex-col">
          <ToolBoundary key={tool.id}>
            <Suspense fallback={<p role="status" className="p-6">Loading tool…</p>}>
              <Tool />
            </Suspense>
          </ToolBoundary>
        </main>
      ) : (
        <main className="space-y-3 p-6">
          <h1 className="text-base font-semibold">Tool unavailable</h1>
          <a href="#" className="text-primary underline">Return to tools</a>
        </main>
      )}
    </div>
  )
}
