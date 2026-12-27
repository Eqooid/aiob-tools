import { Check, ChevronDown, Search } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Button } from '@/components/ui/button'
import { searchKey, selectedTool } from '@/core/search'
import { panelGroups } from '@/core/sidepanel'
import type { ToolDefinition } from '@/core/registry/types'

type Props = {
  active: ToolDefinition
  onSelect: (id: string) => void
}

function Options({ active, onSelect, close }: Props & { close: () => void }) {
  const id = useId()
  const [query, setQuery] = useState('')
  const [highlight, setHighlight] = useState<string | undefined>(active.id)
  const groups = panelGroups(query)
  const tools = groups.flatMap(([, items]) => items)
  const current = selectedTool(tools, highlight)
  const option = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const element = menu.current!
    function fit() {
      const { top, width } = element.getBoundingClientRect()
      // Account for a wrapped trigger and CSS zoom as well as viewport resizing.
      const available = (window.innerHeight - top - 8) * element.offsetWidth / width
      element.style.maxHeight = 'min(22rem, ' + Math.max(0, available) + 'px)'
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])

  useLayoutEffect(() => {
    option.current?.scrollIntoView({ block: 'nearest' })
  }, [current, query])

  function navigate(event: KeyboardEvent<HTMLInputElement>) {
    if (event.defaultPrevented || event.nativeEvent.isComposing) return
    if (event.key === 'Tab' && event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault()
      close()
      return
    }
    const action = searchKey(event.nativeEvent)
    if (!action) return
    event.preventDefault()
    if (action === 'escape') close()
    else if (action === 'open' && current) onSelect(current.id)
    else if (action === 'next' || action === 'previous') {
      setHighlight(previous => selectedTool(tools, previous, action === 'next' ? 1 : -1)?.id)
    }
  }

  return (
    <div ref={menu} className="absolute inset-x-0 top-full z-20 mt-1 flex flex-col rounded-md border bg-surface p-1 shadow-md">
      <div className="m-1 flex h-8 shrink-0 items-center gap-2 rounded border border-control-border px-2 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary">
        <Search size={15} aria-hidden="true" className="shrink-0 text-muted-foreground" />
        <input autoFocus autoComplete="off" spellCheck={false} role="combobox" aria-label="Search tools"
          aria-autocomplete="list" aria-expanded="true" aria-controls={id}
          aria-activedescendant={current ? id + '-' + current.id : undefined}
          className="h-full min-w-0 flex-1 outline-none placeholder:text-muted-foreground"
          placeholder="Search tools" value={query} onKeyDown={navigate}
          onChange={event => { setQuery(event.target.value); setHighlight(undefined) }} />
      </div>
      <div id={id} role="listbox" tabIndex={-1} aria-label="Side Panel tools" className="min-h-0 overflow-y-auto overscroll-contain"
        onMouseDown={event => event.preventDefault()}>
        {groups.map(([label, items]) => (
          <div role="group" key={label} aria-label={label}>
            <div aria-hidden="true" className="px-2 pt-2 pb-1 text-xs font-medium wrap-anywhere text-muted-foreground capitalize">{label}</div>
            {items.map(tool => (
              <div role="option" id={id + '-' + tool.id} key={tool.id} aria-selected={active === tool}
                ref={tool === current ? option : undefined}
                onClick={() => onSelect(tool.id)}
                className={'flex min-h-8 cursor-pointer items-center gap-2 rounded px-2 py-1 ' +
                  (tool === current ? 'bg-primary/10 outline-1 -outline-offset-1 outline-primary' : 'hover:bg-background')}>
                <tool.icon size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 wrap-anywhere">{tool.name}</span>
                {active === tool && <Check size={16} aria-hidden="true" className="shrink-0 text-primary" />}
              </div>
            ))}
          </div>
        ))}
      </div>
      {!tools.length && <p role="status" className="p-2 text-muted-foreground">No tools found</p>}
    </div>
  )
}

export function ToolSelector({ active, onSelect, open, setOpen }: Props & {
  open: boolean; setOpen: (value: boolean) => void
}) {
  const trigger = useRef<HTMLButtonElement>(null)
  const container = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    function outside(event: PointerEvent) {
      if (!container.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open, setOpen])

  function close() {
    setOpen(false)
    trigger.current?.focus()
  }

  return (
    <div ref={container} className="relative mx-4 mt-3 text-[13px]" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
    }}>
      <Button ref={trigger} variant="secondary" className="h-auto min-h-9 w-full border-control-border px-2.5 py-1 text-left text-[13px]"
        aria-expanded={open} aria-label={'Select tool, ' + active.name} onClick={() => setOpen(!open)}>
        <active.icon size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 wrap-anywhere">{active.name}</span>
        <ChevronDown size={15} aria-hidden="true" className="shrink-0 text-muted-foreground" />
      </Button>
      {open && <Options active={active} close={close} onSelect={id => { close(); onSelect(id) }} />}
    </div>
  )
}
