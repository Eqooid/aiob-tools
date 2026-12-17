import { ChevronRight, Search, X } from 'lucide-react'
import { useImperativeHandle, useLayoutEffect, useRef, useState, type KeyboardEvent, type Ref } from 'react'
import type { ToolQuickAction } from '@/core/registry/types'
import { nameParts, searchDashboard, searchKey, selectedTool, shouldClearPopupSearch } from '@/core/search'
import { Button } from '@/components/ui/button'
import { orderPopupTools } from '@/core/favorites'
import type { Favorites } from '@/hooks/useFavorites'
import { FavoriteButton } from './FavoriteButton'

export type ToolSearchHandle = {
  handleEscape: (event: KeyboardEvent) => void
}

type Props = {
  favorites?: Favorites
  ref?: Ref<ToolSearchHandle>
  onOpen: (id: string) => void
  onQuickAction?: (action: ToolQuickAction) => void
  onQueryChange?: () => void
  onClose?: () => void
}

const focus = 'cursor-pointer rounded-md focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary'

export function ToolSearch({ ref, favorites, onOpen, onQuickAction, onQueryChange, onClose }: Props) {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<string>()
  const matches = searchDashboard(query)
  const results = favorites?.ids ? orderPopupTools(matches, favorites.ids, query) : matches
  const active = selectedTool(results, selected)
  const input = useRef<HTMLInputElement>(null)
  const activeRow = useRef<HTMLLIElement>(null)

  useLayoutEffect(() => {
    activeRow.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active, query])

  function change(value: string) {
    setQuery(value)
    setSelected(undefined)
    onQueryChange?.()
  }

  function clear() {
    change('')
    input.current?.focus()
  }

  useImperativeHandle(ref, () => ({
    handleEscape(event) {
      if (!shouldClearPopupSearch(event.nativeEvent, query)) return
      event.preventDefault()
      clear()
    },
  }))

  function navigate(event: KeyboardEvent<HTMLInputElement>) {
    if (event.defaultPrevented) return
    const action = searchKey(event.nativeEvent)
    // Popup Escape bubbles to the container shared with Open Dashboard.
    if (!action || (action === 'escape' && !onClose)) return
    event.preventDefault()
    if (action === 'escape') {
      onClose?.()
    } else if (action === 'next' || action === 'previous') {
      setSelected(id => selectedTool(results, id, action === 'next' ? 1 : -1)?.id)
    } else if (action === 'open' && active) {
      onOpen(active.id)
    }
  }

  return (
    <>
      <div className="flex items-center gap-2">
        <div className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md border border-control-border bg-surface px-2 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary">
          <Search size={16} aria-hidden="true" className="text-muted-foreground" />
          <input
            ref={input}
            autoFocus
            type="search"
            aria-label="Search tools"
            placeholder="Search tools"
            className="h-full min-w-0 flex-1 outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            value={query}
            onChange={event => change(event.target.value)}
            onKeyDown={navigate}
          />
          {query && (
            <button className={focus + ' -mr-1 p-1.5 hover:bg-background'} aria-label="Clear search" onClick={clear}>
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
        {onClose && (
          <button className={focus + ' p-2 text-xs text-muted-foreground hover:bg-background'} aria-label="Close" onClick={onClose}>
            Esc
          </button>
        )}
      </div>
      <p className="sr-only" role="status" aria-atomic="true">
        {active ? active.name + ', ' + (results.indexOf(active) + 1) + ' of ' + results.length : 'No tools found'}
      </p>
      <ul
        aria-label="Tools"
        className="-mx-2 max-h-80 min-h-0 space-y-1 overflow-y-auto overscroll-contain"
        onKeyDown={event => {
          if (event.repeat && event.key === 'Enter') event.preventDefault()
        }}
      >
        {results.map(tool => {
          const current = active === tool
          const quick = tool.quickAction
          return (
            <li key={tool.id} ref={current ? activeRow : undefined} className="flex items-center gap-1">
              <button
                className={focus + ' flex min-w-0 flex-1 items-center gap-3 p-2 text-left ' +
                  (current ? 'bg-primary/10 shadow-[inset_3px_0_var(--primary)]' : 'hover:bg-background')}
                aria-label={tool.name}
                aria-current={current}
                tabIndex={current ? 0 : -1}
                onClick={() => onOpen(tool.id)}
              >
                <tool.icon size={20} aria-hidden="true" className="shrink-0 text-primary" />
                <span className="min-w-0 flex-1 font-medium wrap-anywhere">
                  {nameParts(tool.name, query).map((part, i) => i % 2
                    ? <mark key={i} className="bg-transparent text-inherit underline decoration-primary decoration-2 underline-offset-2">{part}</mark>
                    : part)}
                  <span className="line-clamp-2 text-xs font-normal text-muted-foreground">{tool.description}</span>
                </span>
                {onClose && <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />}
              </button>
              {favorites && (
                <FavoriteButton
                  tool={tool}
                  favorites={favorites}
                  onToggle={() => setSelected(active?.id)}
                />
              )}
              {onQuickAction && quick && (
                <Button
                  variant="secondary"
                  className="mr-2 size-8 shrink-0 px-0"
                  aria-label={quick.label}
                  title={quick.label}
                  onClick={() => onQuickAction(quick)}
                >
                  <quick.icon size={16} aria-hidden="true" />
                </Button>
              )}
            </li>
          )
        })}
        {!active && <li className="px-2 py-3 text-muted-foreground">No tools found.</li>}
      </ul>
    </>
  )
}
