import { Ellipsis, Globe, LoaderCircle, Moon, Pin, PinOff, Volume2, VolumeX, X } from 'lucide-react'
import { memo, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { paletteShortcut } from '@/core/search'
import { Button } from '@/components/ui/button'
import type { Manager } from './browser-tabs'
import type { Tab } from './tab-manager'

const focus = 'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary'

type Props = { tab: Tab; manager: Manager; busy: boolean; block?: string }

function Actions({ tab, manager, busy, block }: Props) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  function dismiss() {
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }

  useLayoutEffect(() => {
    if (!open) return
    const panel = menu.current!
    const anchor = trigger.current!.getBoundingClientRect()
    panel.style.right = Math.max(8, innerWidth - anchor.right) + 'px'
    panel.style.top = Math.max(8, anchor.bottom + panel.offsetHeight + 6 <= innerHeight
      ? anchor.bottom + 4 : anchor.top - panel.offsetHeight - 4) + 'px'
    panel.querySelector('button')?.focus({ preventScroll: true })
  }, [open, block, tab.index])

  useEffect(() => {
    if (!open) return
    function outside(event: PointerEvent) {
      if (!trigger.current?.parentElement?.contains(event.target as Node)) setOpen(false)
    }
    function move(event: Event) {
      if (!menu.current?.contains(event.target as Node)) dismiss()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('scroll', move, true)
    window.addEventListener('resize', dismiss)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('scroll', move, true)
      window.removeEventListener('resize', dismiss)
    }
  }, [open])

  function keys(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) return
    if (paletteShortcut(event.nativeEvent)) return dismiss()
    const items = Array.from(menu.current!.querySelectorAll('button'))
    const index = items.indexOf(event.target as HTMLButtonElement)
    let next: number
    switch (event.key) {
      case 'ArrowDown': next = (index + 1) % items.length; break
      case 'ArrowUp': next = (index + items.length - 1) % items.length; break
      case 'Home': next = 0; break
      case 'End': next = items.length - 1; break
      case 'Escape': event.preventDefault(); dismiss(); return
      case 'Tab': dismiss(); return
      default: return
    }
    event.preventDefault()
    items[next]?.focus()
  }

  return (
    <div onBlur={event => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
    }}>
      <Button ref={trigger} variant="secondary" aria-label={'Actions for ' + tab.name}
        className="size-8 border-transparent bg-transparent px-0 text-muted-foreground hover:text-foreground"
        aria-haspopup="menu" aria-expanded={open} aria-disabled={busy}
        onClick={() => !busy && setOpen(!open)}
        onKeyDown={event => { if (!busy && event.key === 'ArrowDown') { event.preventDefault(); setOpen(true) } }}>
        <Ellipsis size={18} aria-hidden="true" />
      </Button>
      {open && (
        <div ref={menu} role="menu" aria-label="Tab actions" onKeyDown={keys}
          className="fixed z-20 max-h-[calc(100dvh-1rem)] w-56 overflow-auto rounded-md border bg-surface p-1 text-[13px] shadow-md">
          {([
            ['pin', tab.pinned ? 'Unpin tab' : 'Pin tab', tab.pinned ? PinOff : Pin],
            ['mute', tab.muted ? 'Unmute tab' : 'Mute tab', tab.muted ? Volume2 : VolumeX],
            ['close', 'Close tab', X],
          ] as const).map(([action, label, Icon]) => {
            const destructive = action === 'close'
            const disabled = destructive && !!block
            return (
              <button key={action} role="menuitem" tabIndex={-1} aria-disabled={disabled}
                className={'flex w-full items-center gap-2 rounded-sm px-2 py-2 text-left hover:bg-background aria-disabled:text-muted-foreground ' +
                  focus + (destructive ? ' mt-1 border-t text-error' : '')}
                onClick={() => {
                  if (disabled || busy) return
                  dismiss()
                  void manager.act(tab, action)
                }}>
                <Icon size={15} className="shrink-0" aria-hidden="true" />
                <span>{label}{disabled && <span className="block text-xs">{block}</span>}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export const TabRow = memo(function TabRow(props: Props) {
  const { tab, busy, manager } = props
  const status = [
    [tab.pinned, Pin, 'Pinned'], [tab.audible, Volume2, 'Audible'], [tab.muted, VolumeX, 'Muted'],
    [tab.discarded, Moon, 'Discarded'], [tab.loading, LoaderCircle, 'Loading'],
  ] as const
  return (
    <li className="flex items-center gap-1 border-b bg-surface pr-2 hover:bg-background" aria-busy={busy}>
      <button data-tab={tab.id} className={'flex min-h-11 min-w-0 flex-1 items-center gap-3 px-3 py-1 text-left ' + focus}
        aria-disabled={busy || tab.self} onClick={() => !busy && !tab.self && void manager.act(tab, 'switch')}>
        <Globe size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />
        <span className="grid min-w-0 flex-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-4">
          <bdi className="truncate font-medium" title={tab.name}>{tab.name}</bdi>
          <span className="truncate text-xs text-muted-foreground lg:self-center lg:text-[13px]">{tab.host}</span>
        </span>
        <span className="flex max-w-[40%] flex-wrap items-center justify-end gap-2 text-xs text-muted-foreground lg:w-48">
          {tab.self && <span>This dashboard</span>}
          {tab.active && <span className="font-medium text-primary">Active</span>}
          {status.map(([visible, Icon, label]) => visible && (
            <span key={label} title={label}><Icon aria-hidden="true" size={15} /><span className="sr-only">{label}</span></span>
          ))}
        </span>
      </button>
      <Actions {...props} />
    </li>
  )
}, (a, b) => a.busy === b.busy && a.manager === b.manager && a.block === b.block &&
  (a.tab === b.tab || (Object.keys(a.tab) as (keyof Tab)[]).every(key => a.tab[key] === b.tab[key])))
